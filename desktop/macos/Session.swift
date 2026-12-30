import Foundation
import CoreFoundation
import Security

// No redirect may replay the password, TOTP code or bearer token at another URL.
private final class HTTPSDelegate: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
    let certificate: LocalCertificate?
    private let lock = NSLock()
    private var rejection: CertificateIssue?

    init(_ certificate: LocalCertificate?) {
        self.certificate = certificate
    }

    var reason: CertificateIssue? { lock.withLock { rejection } }

    func urlSession(_ session: URLSession, didReceive challenge: URLAuthenticationChallenge)
        async -> (URLSession.AuthChallengeDisposition, URLCredential?) {
        let space = challenge.protectionSpace
        guard let certificate, space.authenticationMethod == NSURLAuthenticationMethodServerTrust else {
            return (.performDefaultHandling, nil)
        }
        do {
            guard space.protocol == "https", certificate.matches(host: space.host, port: space.port),
                  let trust = space.serverTrust else { throw CertificateIssue.changed }
            _ = try LocalCertificate.evaluate(trust, server: certificate.server, expected: certificate)
            return (.useCredential, URLCredential(trust: trust))
        } catch {
            lock.withLock { rejection = (error as? CertificateIssue) ?? .invalid }
            return (.cancelAuthenticationChallenge, nil)
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest) async -> URLRequest? {
        nil
    }
}

private enum HTTPS {
    private static func makeClient(_ delegate: HTTPSDelegate) -> URLSession {
        let config = URLSessionConfiguration.ephemeral
        config.urlCredentialStorage = nil
        config.urlCache = nil
        config.httpCookieStorage = nil
        config.httpShouldSetCookies = false
        if delegate.certificate != nil { config.connectionProxyDictionary = [:] }
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.timeoutIntervalForResource = 20
        return URLSession(configuration: config, delegate: delegate, delegateQueue: nil)
    }

    private static let standard = makeClient(HTTPSDelegate(nil))

    static func send(_ request: URLRequest, _ certificate: LocalCertificate?) async throws -> (Int, Data) {
        guard let url = request.url, url.scheme == "https", let host = url.host else { throw CertificateIssue.invalid }
        if let certificate {
            guard certificate.matches(host: host, port: url.port ?? 443) else { throw CertificateIssue.changed }
            guard certificate.valid else { throw CertificateIssue.invalid }
        }
        // Never pool a connection across different trust decisions or with normal TLS.
        let pinned = certificate.map { HTTPSDelegate($0) }
        let client = pinned.map(makeClient) ?? standard
        defer { if pinned != nil { client.invalidateAndCancel() } }
        do {
            return try await load(request, client: client)
        } catch {
            if let reason = pinned?.reason { throw reason }
            throw error
        }
    }

    private static func load(_ request: URLRequest, client: URLSession) async throws -> (Int, Data) {
        let (bytes, response) = try await client.bytes(for: request)
        guard let http = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        let limit = 16 * 1024 * 1024
        guard http.expectedContentLength <= limit else { throw URLError(.dataLengthExceedsMaximum) }
        var data = Data()
        for try await byte in bytes {
            guard data.count < limit else { throw URLError(.dataLengthExceedsMaximum) }
            data.append(byte)
        }
        return (http.statusCode, data)
    }
}

// One session per local WebView. Challenge and bearer values never cross the bridge.
@MainActor
final class Session {
    typealias Fields = [String: Any]
    typealias Exchange = (URLRequest, LocalCertificate?) async throws -> (Int, Data)
    typealias Inspect = (URL) async throws -> LocalCertificate

    private enum LoginChoice {
        case discard, reuse, store(SavedLogin), preference(LoginIdentity)
    }

    private final class Connection {
        let server: URL
        let certificate: LocalCertificate?
        let challenge: String?
        let token: String?
        var choice: LoginChoice

        init(_ server: URL, certificate: LocalCertificate?, challenge: String? = nil, token: String? = nil,
             choice: LoginChoice = .discard) {
            self.server = server
            self.certificate = certificate
            self.challenge = challenge
            self.token = token
            self.choice = choice
        }
    }

    // Drop an unfinished login when the backend's five-minute challenge
    // expires. Retrying a code must not extend the lifetime of the password.
    private var expiry: Task<Void, Never>?
    private var current: Connection? {
        didSet {
            guard current?.challenge != oldValue?.challenge else { return }
            expiry?.cancel()
            expiry = nil
            if current?.challenge != nil {
                expiry = Task { [weak self] in
                    do { try await Task.sleep(nanoseconds: 300_000_000_000) } catch { return }
                    if !Task.isCancelled { self?.current = nil }
                }
            }
        }
    }
    private let exchange: Exchange
    private let inspect: Inspect
    private let credentials: CredentialStore
    private let keychainQueue = DispatchQueue(label: "ControlCenter.Keychain")
    private let profileFile: URL?
    private var inspection: Task<LocalCertificate, Error>?
    private var candidate: LocalCertificate?
    private var generation = 0

    init(exchange: @escaping Exchange = HTTPS.send, inspect: @escaping Inspect = LocalCertificate.inspect,
         credentials: CredentialStore = LoginKeychain(),
         profileDirectory: URL? = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)
            .first?.appendingPathComponent("io.github.alexmen97.mikrotik-control-center", isDirectory: true)) {
        self.exchange = exchange
        self.inspect = inspect
        self.credentials = credentials
        self.profileFile = profileDirectory?.appendingPathComponent("server.json", isDirectory: false)
    }

    // Security.framework may prompt for access. Serialize reads, updates and
    // removals off the main thread in the order requested by the WebView.
    private func keychain<T: Sendable>(_ action: @escaping @Sendable (CredentialStore) throws -> T) async throws -> T {
        try await withCheckedThrowingContinuation { continuation in
            keychainQueue.async { [credentials] in
                continuation.resume(with: Result { try action(credentials) })
            }
        }
    }

    private func forgetCertificate() {
        generation += 1
        inspection?.cancel()
        inspection = nil
        candidate = nil
    }

    private func reply(_ status: Int, _ data: Any = NSNull()) -> Fields {
        ["status": status, "data": data]
    }

    private func failure(_ error: String, _ status: Int = 0) -> Fields {
        ["status": status, "data": NSNull(), "error": error]
    }

    // Validate the authority before Foundation normalizes URLs, including dot segments.
    private func origin(_ input: Any?) -> URL? {
        guard let value = input as? String, value.lowercased().hasPrefix("https://"),
              value.rangeOfCharacter(from: .controlCharacters) == nil,
              !value.contains(where: { $0.isWhitespace }) else { return nil }
        let host = value.dropFirst(8).dropLast(value.hasSuffix("/") ? 1 : 0)
        guard !host.isEmpty, host.last != ":", !host.contains(where: { "/\\@#?%".contains($0) }),
              var parts = URLComponents(string: value.lowercased()),
              parts.scheme == "https", parts.user == nil, parts.password == nil,
              parts.query == nil, parts.fragment == nil, parts.host?.isEmpty == false,
              parts.path.isEmpty || parts.path == "/", (1...65535).contains(parts.port ?? 443)
        else { return nil }
        parts.path = ""
        if parts.port == 443 { parts.port = nil }
        return parts.url
    }

    // Persist only the destination and an optional public fingerprint. A saved
    // fingerprint never populates the live TLS candidate or authorizes a request.
    private func saveServer(_ connection: Connection) throws {
        guard let profileFile else { throw CocoaError(.fileWriteUnknown) }
        let directory = profileFile.deletingLastPathComponent()
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true,
                                                attributes: [.posixPermissions: 0o700])
        var saved = ["server": connection.server.absoluteString]
        saved["fingerprint"] = connection.certificate?.fingerprint
        let data = try JSONSerialization.data(withJSONObject: saved)
        guard data.count <= 4096 else { throw CocoaError(.fileWriteUnknown) }
        try data.write(to: profileFile, options: .atomic)
    }

    private func storedServer(forget: Bool) -> Fields {
        guard let profileFile else { return failure("storage") }
        let files = FileManager.default
        do {
            let attributes = try files.attributesOfItem(atPath: profileFile.path)
            guard attributes[.type] as? FileAttributeType == .typeRegular else { return failure("storage") }
            if forget {
                try files.removeItem(at: profileFile)
                return reply(200)
            }
            guard let size = attributes[.size] as? NSNumber, size.intValue <= 4096,
                  let saved = try JSONSerialization.jsonObject(with: Data(contentsOf: profileFile)) as? Fields,
                  saved.keys.allSatisfy({ $0 == "server" || $0 == "fingerprint" }),
                  let server = origin(saved["server"]) else { return failure("storage") }
            var profile = ["server": server.absoluteString]
            if let value = saved["fingerprint"], !(value is NSNull) {
                guard let hex = value as? String, hex.utf8.count == 64,
                      hex.utf8.allSatisfy({ (48...57).contains($0) || (65...70).contains($0) })
                else { return failure("storage") }
                profile["fingerprint"] = hex
            }
            return reply(200, profile)
        } catch let error as CocoaError where error.code == .fileNoSuchFile || error.code == .fileReadNoSuchFile {
            return reply(200)
        } catch {
            return failure("storage")
        }
    }

    private func loadServer() async -> Fields {
        let result = storedServer(forget: false)
        guard let profile = result["data"] as? [String: String] else { return result }
        do {
            guard let identity = try await keychain({ try $0.identity() }),
                  identity.matches(profile) else { return result }
            var data: Fields = profile
            data["username"] = identity.username
            data["hasCredentials"] = true
            if identity.autoLogin == true { data["autoLogin"] = true }
            return reply(200, data)
        } catch { return failure("storage") }
    }

    private func setAutoLogin(_ fields: Fields) async -> Fields {
        guard let enabled = boolean(fields["autoLogin"]), let name = fields["username"] as? String,
              !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              fields["password"] == nil, fields["server"] is String,
              fields["certificate"] == nil || fields["certificate"] is String
        else { return failure("credentials_unavailable") }
        let result = storedServer(forget: false)
        if result["error"] != nil { return result }
        guard let profile = result["data"] as? [String: String], let server = origin(fields["server"])
        else { return failure("credentials_unavailable") }
        let desired = LoginIdentity(server: server.absoluteString, fingerprint: fields["certificate"] as? String,
                                    username: name, autoLogin: enabled)
        guard desired.matches(profile) else { return failure("credentials_unavailable") }
        // A pending login must not overwrite a newer explicit preference.
        if current?.token == nil { current = nil }
        do {
            let updated = try await keychain { try $0.setAutoLogin(desired) }
            return updated ? reply(200) : failure("credentials_unavailable")
        } catch { return failure("storage") }
    }

    private func login(_ fields: Fields, server: URL) async -> Fields {
        guard let remember = boolean(fields["rememberCredentials"] ?? false),
              let reuse = boolean(fields["useSavedCredentials"] ?? false),
              let autoLogin = boolean(fields["autoLogin"] ?? false),
              let automatic = boolean(fields["automatic"] ?? false) else { return reply(400) }
        guard !automatic || (autoLogin && reuse && remember) else { return failure("credentials_unavailable") }
        guard !autoLogin || remember else { return failure("credentials_unavailable") }
        guard let name = fields["username"] as? String, !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        else { return reuse ? failure("credentials_unavailable") : reply(400) }
        let identity = LoginIdentity(server: server.absoluteString, fingerprint: candidate?.fingerprint,
                                     username: name, autoLogin: autoLogin)
        let connection: Connection
        let password: String
        if reuse {
            guard remember, fields["password"] == nil,
                  let profile = storedServer(forget: false)["data"] as? [String: String],
                  identity.matches(profile) else { return failure("credentials_unavailable") }
            connection = Connection(server, certificate: candidate, choice: .reuse)
            current = connection
            do {
                let saved = try await keychain { store -> SavedLogin? in
                    guard let account = try store.identity(), account.sameAccount(as: identity),
                          !automatic || account.autoLogin == true,
                          let entry = try store.read(interactive: !automatic), entry.identity == account else { return nil }
                    return entry
                }
                guard current === connection, let saved, !saved.password.isEmpty,
                      storedServer(forget: false)["data"] as? [String: String] == profile else {
                    if current === connection { current = nil }
                    return failure("credentials_unavailable")
                }
                if saved.identity != identity { connection.choice = .preference(identity) }
                password = saved.password
            } catch {
                if current === connection { current = nil }
                return failure("storage")
            }
        } else {
            guard let supplied = fields["password"] as? String, !supplied.isEmpty else { return reply(400) }
            password = supplied
            let choice: LoginChoice = remember ? .store(SavedLogin(identity: identity, password: supplied)) : .discard
            connection = Connection(server, certificate: candidate, choice: choice)
            current = connection
        }
        defer { if current === connection { current = nil } }
        return await send(connection, "/api/auth/login", body: ["username": name, "password": password])
    }

    private func path(_ resource: String, _ fields: Fields) -> String? {
        switch resource {
        case "devices": return "/api/devices"
        case "clients": return "/api/clients?active=true&limit=500"
        case "events": return "/api/events?limit=50&counts=0"
        case "backups": return "/api/backups?limit=50&offset=0"
        case "resources": return "/api/metrics/resources/latest"
        case "topology": return "/api/topology"
        case "traffic":
            guard let number = fields["deviceId"] as? NSNumber, CFGetTypeID(number) != CFBooleanGetTypeID(),
                  let id = Int32(exactly: number.doubleValue), id > 0,
                  let range = fields["range"] as? String, ["1h", "6h", "24h", "7d"].contains(range)
            else { return nil }
            let path = "/api/metrics/device/\(id)/interfaces?range=\(range)"
            guard let filter = fields["ifaces"] else { return path }
            guard let names = filter as? [String], (1...8).contains(names.count) else { return nil }
            // The server splits on commas and trims each name after decoding the query.
            for name in names {
                let scalars = name.unicodeScalars
                guard (1...128).contains(name.utf16.count), !scalars.contains(","),
                      !scalars.contains(where: { $0.properties.generalCategory == .control }),
                      let first = scalars.first, let last = scalars.last,
                      !first.properties.isWhitespace, !last.properties.isWhitespace,
                      first != "\u{FEFF}", last != "\u{FEFF}" else { return nil }
            }
            let unreserved = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")
            guard let value = names.joined(separator: ",").addingPercentEncoding(withAllowedCharacters: unreserved)
            else { return nil }
            return path + "&ifaces=" + value
        default: return nil
        }
    }

    func handle(_ fields: Fields) async -> Fields {
        switch fields["action"] as? String {
        case "loadServer": return await loadServer()
        case "setAutoLogin": return await setAutoLogin(fields)
        case "forgetCredentials", "forgetServer":
            if current?.token == nil { current = nil }
            let removeServer = fields["action"] as? String == "forgetServer"
            if removeServer { forgetCertificate() }
            let result = removeServer ? storedServer(forget: true) : reply(200)
            do { try await keychain { try $0.remove() } }
            catch { return failure("storage") }
            return result
        case "inspectCertificate":
            guard current?.token == nil, current?.challenge == nil else { return reply(400) }
            current = nil
            forgetCertificate()
            guard let server = origin(fields["server"]) else { return failure("invalid_server") }
            let started = generation
            let pending = Task { try await inspect(server) }
            inspection = pending
            defer { if generation == started { inspection = nil } }
            do {
                let result = try await pending.value
                guard generation == started, result.server == server, result.valid else {
                    return failure("invalid_certificate")
                }
                candidate = result
                return reply(200, ["server": server.absoluteString, "fingerprint": result.fingerprint, "expires": result.expires])
            } catch let issue as CertificateIssue {
                return failure(issue.rawValue)
            } catch {
                return failure("tls")
            }
        case "forgetCertificate":
            forgetCertificate()
            if current?.token == nil, current?.certificate != nil { current = nil }
            return reply(200)
        case "login":
            generation += 1
            inspection?.cancel()
            inspection = nil
            if current?.token == nil { current = nil }
            guard let server = origin(fields["server"]) else {
                forgetCertificate()
                return failure("invalid_server")
            }
            if let value = fields["certificate"] {
                guard let candidate, candidate.server == server, candidate.valid,
                      value as? String == candidate.fingerprint else {
                    forgetCertificate()
                    return failure("invalid_certificate")
                }
            } else {
                forgetCertificate()
            }
            return await login(fields, server: server)
        case "verify":
            guard let pending = current, let challenge = pending.challenge else { return reply(401) }
            guard let code = fields["code"] as? String, code.utf8.count == 6,
                  code.utf8.allSatisfy({ (48...57).contains($0) }) else { return reply(400) }
            let connection = Connection(pending.server, certificate: pending.certificate, challenge: challenge,
                                        choice: pending.choice)
            current = connection
            return await send(connection, "/api/auth/totp/verify", body: ["totp_token": challenge, "code": code])
        case "cancel":
            forgetCertificate()
            if current?.token == nil { current = nil }
            return reply(200)
        case "logout":
            forgetCertificate()
            let previous = current
            current = nil
            guard let previous, previous.token != nil else { return reply(200) }
            return await send(previous, "/api/auth/logout", logout: true)
        case "read":
            guard let connection = current, connection.token != nil else { return failure("unauthorized", 401) }
            guard let resource = fields["resource"] as? String,
                  let route = path(resource, fields) else { return reply(400) }
            return await send(connection, route, resource: resource)
        default: return reply(400)
        }
    }

    private func send(_ connection: Connection, _ path: String, body: [String: String]? = nil,
                      resource: String? = nil, logout: Bool = false) async -> Fields {
        guard let url = URL(string: path, relativeTo: connection.server)?.absoluteURL else {
            return failure("invalid_server")
        }
        var request = URLRequest(url: url, timeoutInterval: logout ? 5 : 20)
        request.httpMethod = resource == nil ? "POST" : "GET"
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("no-cache, no-store", forHTTPHeaderField: "Cache-Control")
        if let token = connection.token {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        do {
            if let body {
                request.setValue("application/json", forHTTPHeaderField: "Content-Type")
                request.httpBody = try JSONSerialization.data(withJSONObject: body)
            }
            let (status, bytes) = try await exchange(request, connection.certificate)
            // A logout, cancellation or later sign-in invalidates every outstanding reply.
            guard logout || current === connection else { return failure("invalid_response") }
            if (300..<400).contains(status) { return failure("redirect", status) }
            if status == 401, resource != nil {
                current = nil
                return failure("unauthorized", 401)
            }
            if status == 403,
               let data = try? JSONSerialization.jsonObject(with: bytes) as? Fields,
               data["code"] as? String == "password_change_required" {
                return reply(403, ["code": "password_change_required"])
            }
            guard (200..<300).contains(status) else { return reply(status) }
            let data = try JSONSerialization.jsonObject(with: bytes)
            if let resource {
                guard valid(resource, data), safe(data) else { return failure("invalid_response") }
                return reply(status, data)
            }
            guard let fields = data as? Fields else { return failure("invalid_response") }
            if logout { return reply(status) }
            return await acceptLogin(connection, fields)
        } catch let issue as CertificateIssue {
            if current === connection, issue == .changed || issue == .invalid {
                forgetCertificate()
                current = nil
            }
            return failure(connection.certificate != nil ? "certificate_changed" : issue.rawValue)
        } catch let error as URLError {
            switch error.code {
            case .timedOut: return failure("timeout")
            case .secureConnectionFailed, .serverCertificateHasBadDate, .serverCertificateUntrusted,
                 .serverCertificateHasUnknownRoot, .serverCertificateNotYetValid, .clientCertificateRejected,
                 .clientCertificateRequired, .appTransportSecurityRequiresSecureConnection:
                return failure(connection.certificate == nil ? "tls" : "certificate_changed")
            case .httpTooManyRedirects, .redirectToNonExistentLocation: return failure("redirect")
            case .dataLengthExceedsMaximum, .badServerResponse, .cannotParseResponse,
                 .cannotDecodeRawData, .cannotDecodeContentData: return failure("invalid_response")
            default: return failure("network")
            }
        } catch {
            return failure("invalid_response")
        }
    }

    private func token(_ value: Any?) -> String? {
        guard let value = value as? String, (1...8192).contains(value.utf8.count),
              value.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber || "-._~+/=".contains($0)) })
        else { return nil }
        return value
    }

    private func boolean(_ value: Any?) -> Bool? {
        guard let n = value as? NSNumber, CFGetTypeID(n) == CFBooleanGetTypeID() else { return nil }
        return n.boolValue
    }

    private func acceptLogin(_ connection: Connection, _ fields: Fields) async -> Fields {
        let requires = fields["requires_totp"]
        if boolean(requires) == true {
            guard connection.challenge == nil, let challenge = token(fields["totp_token"]) else {
                return failure("invalid_response")
            }
            current = Connection(connection.server, certificate: connection.certificate, challenge: challenge,
                                 choice: connection.choice)
            return reply(200, ["requires_totp": true])
        }
        guard requires == nil || boolean(requires) == false,
              let bearer = token(fields["token"]), let user = fields["user"] as? Fields,
              let name = user["username"] as? String, !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              let role = user["role"] as? String, ["admin", "operator", "viewer"].contains(role),
              let change = boolean(user["must_change_password"]) else { return failure("invalid_response") }
        forgetCertificate()
        let authenticated = Connection(connection.server, certificate: connection.certificate, token: bearer)
        current = authenticated
        let account: Fields = ["username": name, "role": role, "must_change_password": change]
        var result: Fields = ["user": account, "server": connection.server.absoluteString]
        if !change {
            do {
                try saveServer(connection)
                if case .store(let login) = connection.choice {
                    guard login.identity.username.utf8.elementsEqual(name.utf8) else { throw CocoaError(.fileWriteUnknown) }
                    try await keychain { try $0.save(login) }
                } else if case .preference(let desired) = connection.choice {
                    guard desired.username.utf8.elementsEqual(name.utf8),
                          try await keychain({ try $0.setAutoLogin(desired) })
                    else { throw CocoaError(.fileWriteUnknown) }
                }
            } catch { result["saveFailed"] = true }
            if case .discard = connection.choice {
                do { try await keychain { try $0.remove() } }
                catch { result["saveFailed"] = true }
            }
        }
        guard current === authenticated else { return failure("invalid_response") }
        return reply(200, result)
    }

    private func valid(_ resource: String, _ data: Any) -> Bool {
        let fields = data as? Fields
        switch resource {
        case "devices", "backups": return data is [Any]
        case "clients", "events": return fields?[resource] is [Any]
        case "resources": return fields?["devices"] is Fields
        case "topology": return fields?["devices"] is [Any] && fields?["links"] is [Any]
        case "traffic": return fields?["interfaces"] is [Any]
        default: return false
        }
    }

    // Reject misrouted authentication responses, including nested credentials.
    private func safe(_ value: Any, depth: Int = 0) -> Bool {
        guard depth <= 48 else { return false }
        if let rows = value as? [Any] {
            return rows.allSatisfy { safe($0, depth: depth + 1) }
        }
        if let fields = value as? Fields {
            return fields.allSatisfy {
                !["token", "totp_token", "password"].contains($0.key) && safe($0.value, depth: depth + 1)
            }
        }
        return true
    }
}
