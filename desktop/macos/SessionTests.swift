import Foundation
import Security

// Accessed by the serial storage queue and inspected only between completed actions.
private final class FakeCredentials: CredentialStore, @unchecked Sendable {
    var entry: SavedLogin?
    var changedEntry: SavedLogin?
    var reads = 0
    var interactiveRead = false
    var failWrite = false
    var failRemoval = false

    func identity() throws -> LoginIdentity? { entry?.identity }
    func read(interactive: Bool) throws -> SavedLogin? {
        reads += 1
        interactiveRead = interactive
        return changedEntry ?? entry
    }
    func save(_ login: SavedLogin) throws {
        if failWrite { throw CocoaError(.fileWriteUnknown) }
        entry = login
    }
    func updateExisting(_ login: SavedLogin) throws -> Bool {
        guard entry != nil else { return false }
        try save(login)
        return true
    }
    func remove() throws {
        if failRemoval { throw CocoaError(.fileWriteUnknown) }
        entry = nil
    }
}

// No sockets, console installations, accounts or external test frameworks.
@MainActor
private final class Stub {
    var last: URLRequest?
    var next: (Int, Data)?
    var error: URLError.Code?
    var identity: LocalCertificate?
    var lastPin: LocalCertificate?
    var issue: CertificateIssue?
    var interrupt: (() async -> Void)?

    func inspect(_ server: URL) async throws -> LocalCertificate {
        let callback = interrupt
        interrupt = nil
        await callback?()
        guard let identity, identity.server == server else { throw CertificateIssue.invalid }
        return identity
    }

    func respond(_ status: Int, _ body: String) {
        precondition(next == nil)
        next = (status, Data(body.utf8))
    }

    func send(_ request: URLRequest, _ pin: LocalCertificate?) async throws -> (Int, Data) {
        last = request
        lastPin = pin
        precondition(request.value(forHTTPHeaderField: "Cache-Control") == "no-cache, no-store")
        if let issue {
            self.issue = nil
            throw issue
        }
        if let error {
            self.error = nil
            throw URLError(error)
        }
        guard let next else { fatalError("Unexpected request") }
        self.next = nil
        // Interleave another action while the current response is outstanding.
        let callback = interrupt
        interrupt = nil
        await callback?()
        return next
    }

    func check(_ method: String, _ path: String, authorized: Bool = false, body: [String: String]? = nil) {
        guard let last else { fatalError("Request missing") }
        precondition(last.httpMethod == method)
        precondition(last.url?.absoluteString == "https://lab.example:8443/api/" + path)
        precondition(last.value(forHTTPHeaderField: "Authorization") == (authorized ? "Bearer session-token" : nil))
        if let body {
            let actual = try! JSONSerialization.jsonObject(with: last.httpBody!) as? [String: String]
            precondition(actual == body)
        } else {
            precondition(last.httpBody == nil)
        }
    }
}

@main
@MainActor
struct SessionTests {
    static func certificateChecks() throws -> LocalCertificate {
        let server = URL(string: "https://lab.example:8443")!
        func check(_ der: Data, expected: LocalCertificate? = nil) throws -> LocalCertificate {
            let leaf = SecCertificateCreateWithData(nil, der as CFData)!
            var trust: SecTrust?
            let policy = SecPolicyCreateSSL(true, "lab.example" as CFString)
            precondition(SecTrustCreateWithCertificates(leaf, policy, &trust) == errSecSuccess)
            return try LocalCertificate.evaluate(trust!, server: server, expected: expected)
        }
        let good = try Data(contentsOf: URL(fileURLWithPath: "dist/server.der"))
        let client = try Data(contentsOf: URL(fileURLWithPath: "dist/client.der"))
        let candidate = try check(good)
        precondition(candidate.valid && candidate.matches(host: "LAB.example", port: 8443))
        precondition(!candidate.matches(host: "lab.example", port: 443))
        precondition(!candidate.matches(host: "other.example", port: 8443))
        precondition(candidate.fingerprint.count == 64 && candidate.fingerprint.allSatisfy { "0123456789ABCDEF".contains($0) })
        precondition(candidate.expires.count == 10)
        _ = try check(good, expected: candidate)
        precondition((try? check(client)) == nil)
        var damaged = good
        damaged[good.count - 1] ^= 1
        precondition((try? check(damaged)) == nil)
        do {
            _ = try check(client, expected: candidate)
            fatalError("Changed certificate accepted")
        } catch CertificateIssue.changed {}
        return candidate
    }

    static func main() async {
        let stub = Stub()
        let credentials = FakeCredentials()
        let files = FileManager.default
        let directory = files.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        let file = directory.appendingPathComponent("server.json")
        defer { try? files.removeItem(at: directory) }
        @MainActor func freshSession() -> Session {
            Session(exchange: stub.send, inspect: stub.inspect, credentials: credentials, profileDirectory: directory)
        }
        var session = freshSession()
        let load = ["action": "loadServer"]
        let erase = ["action": "forgetServer"]
        let signedIn = #"{"token":"session-token","user":{"username":"demo","role":"viewer","must_change_password":false,"extra":"private"}}"#
        let challenge = #"{"requires_totp":true,"totp_token":"partial-token"}"#
        let login = ["action": "login", "server": "https://LAB.example:8443/", "username": "demo", "password": "test-password"]
        let verify = ["action": "verify", "code": "012345"]
        let devices = ["action": "read", "resource": "devices"]
        let logout = ["action": "logout"]
        var checks = 0

        @MainActor @discardableResult
        func expect(_ fields: Session.Fields, _ status: Int, _ error: String? = nil,
                    line: UInt = #line) async -> Session.Fields {
            let response = await session.handle(fields)
            precondition(response["status"] as? Int == status, "Unexpected status at line \(line)")
            precondition(response["error"] as? String == error, "Unexpected error at line \(line)")
            let json = String(decoding: try! JSONSerialization.data(withJSONObject: response), as: UTF8.self)
            for value in ["session-token", "partial-token", "test-password", "private"] {
                precondition(!json.contains(value), "Private value returned to WebKit at line \(line)")
            }
            precondition(stub.next == nil && stub.error == nil && stub.issue == nil, "Missing request at line \(line)")
            checks += 1
            return response["data"] as? Session.Fields ?? [:]
        }

        let initial = await session.handle(load)
        precondition(initial["status"] as? Int == 200 && initial["data"] is NSNull)
        await expect(erase, 200)
        for invalid in ["", "http://host", "host", "https://", "https://@host", "https://user:p@host",
                        "https://host:0", "https://host:65536", "https://host:", "https://host/path",
                        "https://host/..", "https://host//", "https://host?", "https://host#",
                        "https://host\n", "https://host\\path", "https://host%2fother"] {
            var input = login
            input["server"] = invalid
            await expect(input, 0, "invalid_server")
        }
        await expect(devices, 401, "unauthorized")
        await expect(verify, 401)
        precondition(stub.last == nil)
        stub.respond(401, #"{"error":"private"}"#)
        await expect(login, 401)
        stub.check("POST", "auth/login", body: ["username": "demo", "password": "test-password"])
        stub.respond(200, challenge)
        let pending = await expect(login, 200)
        precondition(pending["requires_totp"] as? Bool == true)
        await expect(devices, 401, "unauthorized")
        await expect(["action": "verify", "code": "01234x"], 400)
        stub.respond(401, "Invalid code")
        await expect(verify, 401)
        stub.check("POST", "auth/totp/verify", body: ["totp_token": "partial-token", "code": "012345"])
        precondition(!files.fileExists(atPath: file.path))
        stub.respond(200, signedIn)
        let identity = await expect(verify, 200)
        precondition(identity["server"] as? String == "https://lab.example:8443")
        precondition((identity["user"] as? Session.Fields)?["username"] as? String == "demo")
        let standard = await expect(load, 200)
        precondition(standard as? [String: String] == ["server": "https://lab.example:8443"])
        await expect(verify, 401)

        for (resource, path, body) in [
            ("devices", "devices", #"[{"id":42}]"#),
            ("clients", "clients?active=true&limit=500", #"{"clients":[]}"#),
            ("events", "events?limit=50&counts=0", #"{"events":[]}"#),
            ("backups", "backups?limit=50&offset=0", "[]"),
            ("resources", "metrics/resources/latest", #"{"devices":{}}"#),
            ("topology", "topology", #"{"devices":[],"links":[]}"#),
            ("traffic", "metrics/device/42/interfaces?range=7d", #"{"interfaces":[]}"#)
        ] {
            stub.respond(200, body)
            await expect(["action": "read", "resource": resource, "deviceId": 42,
                          "range": "7d", "server": "https://other.invalid"], 200)
            stub.check("GET", path, authorized: true)
        }
        let prefix = String(repeating: "a", count: 126)
        let boundary = prefix + "🚀" // 128 UTF-16 code units.
        for (ifaces, encoded) in [
            ([boundary], prefix + "%F0%9F%9A%80"),
            (["ether1", "SFP+ 1", "uplink/b", "5%2C", "foo?x=1&z#frag", "è", "a_b.c-~", "sfp2"],
             "ether1%2CSFP%2B%201%2Cuplink%2Fb%2C5%252C%2Cfoo%3Fx%3D1%26z%23frag%2C%C3%A8%2Ca_b.c-~%2Csfp2")
        ] {
            stub.respond(200, #"{"interfaces":[]}"#)
            await expect(["action": "read", "resource": "traffic", "deviceId": 42,
                          "range": "1h", "ifaces": ifaces], 200)
            stub.check("GET", "metrics/device/42/interfaces?range=1h&ifaces=" + encoded, authorized: true)
        }
        for ifaces in [
            NSNull(), "ether1", false, ["name": "ether1"], [String](), Array(repeating: "x", count: 9),
            ["ether1", 1] as [Any], [NSNull()], [""], ["ether1", "a,b"],
            [" eth"], ["eth "], ["\u{00A0}eth"], ["eth\u{FEFF}"],
            ["a\tb"], ["a\0b"], ["a\u{007F}b"], [boundary + "x"]
        ] as [Any] {
            await expect(["action": "read", "resource": "traffic", "deviceId": 42,
                          "range": "1h", "ifaces": ifaces], 400)
        }
        await expect(["action": "write"], 400)
        await expect(["action": "read", "resource": "auth/me"], 400)
        for id in [0, -1, 1.5, true, "42", 2147483648] as [Any] {
            await expect(["action": "read", "resource": "traffic", "deviceId": id, "range": "7d"], 400)
        }
        await expect(["action": "read", "resource": "traffic", "deviceId": 42, "range": "1h&x=1"], 400)
        stub.respond(403, #"{"code":"password_change_required","extra":"private"}"#)
        let prompt = await expect(devices, 403)
        precondition(prompt["code"] as? String == "password_change_required")
        stub.respond(403, "<html>private</html>")
        await expect(devices, 403)
        for bad in ["{}", "<html>private</html>", #"[{"metadata":{"token":"session-token"}}]"#] {
            stub.respond(200, bad)
            await expect(devices, 0, "invalid_response")
        }
        stub.respond(401, "expired")
        await expect(devices, 401, "unauthorized")
        await expect(devices, 401, "unauthorized")

        for bad in ["not JSON", "null", "{}", #"{"requires_totp":true}"#,
                    signedIn.replacingOccurrences(of: "session-token", with: #"invalid\r\nheader"#),
                    signedIn.replacingOccurrences(of: "false", with: "1")] {
            stub.respond(200, bad)
            await expect(login, 0, "invalid_response")
            await expect(devices, 401, "unauthorized")
        }
        stub.respond(307, "<html>private</html>")
        await expect(login, 307, "redirect")
        stub.error = .serverCertificateUntrusted
        await expect(login, 0, "tls")
        stub.error = .cannotConnectToHost
        await expect(login, 0, "network")
        stub.error = .timedOut
        await expect(login, 0, "timeout")

        stub.respond(200, signedIn)
        stub.interrupt = { await expect(logout, 200) }
        await expect(login, 0, "invalid_response")
        stub.respond(200, challenge)
        await expect(login, 200)
        stub.respond(200, signedIn)
        stub.interrupt = { await expect(["action": "cancel"], 200) }
        await expect(verify, 0, "invalid_response")
        await expect(devices, 401, "unauthorized")
        await expect(verify, 401)

        stub.respond(200, signedIn)
        await expect(login, 200)
        stub.respond(401, "expired")
        stub.interrupt = {
            stub.respond(503, "failed")
            await expect(logout, 503)
            stub.check("POST", "auth/logout", authorized: true)
            await expect(devices, 401, "unauthorized")
            var input = login
            input["server"] = "https://[::1]"
            stub.respond(200, signedIn)
            await expect(input, 200)
        }
        await expect(devices, 0, "invalid_response")
        stub.respond(200, "[]")
        await expect(devices, 200)
        precondition(stub.last?.url?.absoluteString == "https://[::1]/api/devices")
        stub.error = .timedOut
        await expect(logout, 0, "timeout")
        await expect(devices, 401, "unauthorized")

        let identityTLS = try! certificateChecks()
        stub.identity = identityTLS
        stub.last = nil
        await expect(erase, 200)
        let inspect = ["action": "inspectCertificate", "server": login["server"]!]
        let forget = ["action": "forgetCertificate"]
        var pinned = login
        pinned["certificate"] = identityTLS.fingerprint
        await expect(pinned, 0, "invalid_certificate")
        await expect(["action": "inspectCertificate", "server": "http://lab.example"], 0, "invalid_server")
        stub.interrupt = { await expect(forget, 200) }
        await expect(inspect, 0, "invalid_certificate")
        await expect(pinned, 0, "invalid_certificate")
        let shown = await expect(inspect, 200)
        precondition(shown["fingerprint"] as? String == identityTLS.fingerprint)
        precondition(shown["expires"] as? String == identityTLS.expires)
        precondition(shown["server"] as? String == identityTLS.server.absoluteString)
        await expect(forget, 200)
        await expect(pinned, 0, "invalid_certificate")
        for field in ["server", "certificate"] {
            await expect(inspect, 200)
            var mismatch = pinned
            mismatch[field] = field == "server" ? "https://lab.example:444" : String(repeating: "A", count: 64)
            await expect(mismatch, 0, "invalid_certificate")
        }
        await expect(inspect, 200)
        precondition(stub.last == nil, "Inspection must never send an HTTP request")
        stub.respond(401, "Incorrect password")
        await expect(pinned, 401)
        precondition(stub.lastPin?.der == identityTLS.der)
        stub.respond(200, challenge)
        await expect(pinned, 200)
        precondition(!files.fileExists(atPath: file.path), "Probe or partial login persisted a profile")
        stub.respond(200, signedIn)
        await expect(verify, 200)
        precondition(stub.lastPin?.der == identityTLS.der)
        let saved = ["server": identityTLS.server.absoluteString, "fingerprint": identityTLS.fingerprint]
        let disk = try! JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: String]
        precondition(disk == saved, "Unexpected profile fields")
        await expect(forget, 200)
        stub.respond(200, "[]")
        await expect(devices, 200)
        precondition(stub.lastPin?.der == identityTLS.der)
        stub.respond(200, "{}")
        await expect(logout, 200)
        precondition(stub.lastPin?.der == identityTLS.der)
        session = freshSession()
        await expect(["action": "cancel"], 200)
        let restored = await expect(load, 200)
        precondition(restored as? [String: String] == saved)
        await expect(devices, 401, "unauthorized")
        await expect(pinned, 0, "invalid_certificate")
        await expect(inspect, 200)
        stub.issue = .changed
        await expect(pinned, 0, "certificate_changed")
        await expect(pinned, 0, "invalid_certificate")
        stub.respond(200, signedIn.replacingOccurrences(of: "false", with: "true"))
        await expect(login, 200)
        stub.respond(200, "{}")
        await expect(logout, 200)
        let unchanged = await expect(load, 200)
        precondition(unchanged as? [String: String] == saved, "Restricted account overwrote profile")
        await expect(inspect, 200)
        stub.respond(200, signedIn)
        var other = login
        other["server"] = "https://NEW.example:443/"
        await expect(other, 200)
        precondition(stub.lastPin == nil, "Standard TLS must not inherit a local pin")
        let afterRestart = await freshSession().handle(load)
        precondition(afterRestart["data"] as? [String: String] == ["server": "https://new.example"])
        await expect(erase, 200)
        stub.respond(200, "[]")
        await expect(devices, 200)
        let empty = await freshSession().handle(load)
        precondition(empty["data"] is NSNull)

        // Consent is explicit. Never persist a rejected or unfinished login.
        session = freshSession()
        let forgetLogin = ["action": "forgetCredentials"]
        var remember: Session.Fields = pinned
        remember["rememberCredentials"] = true
        var reuse = remember
        reuse.removeValue(forKey: "password")
        reuse["useSavedCredentials"] = true
        await expect(inspect, 200)
        stub.respond(401, "invalid password")
        await expect(remember, 401)
        stub.respond(200, challenge)
        await expect(remember, 200)
        stub.respond(401, "invalid code")
        await expect(verify, 401)
        await expect(["action": "cancel"], 200)
        precondition(credentials.entry == nil)
        await expect(inspect, 200)
        stub.respond(200, challenge)
        await expect(remember, 200)
        stub.respond(200, signedIn)
        stub.interrupt = { await expect(forgetLogin, 200) }
        await expect(verify, 0, "invalid_response")
        precondition(credentials.entry == nil)
        await expect(inspect, 200)
        stub.respond(200, signedIn.replacingOccurrences(of: "false", with: "true"))
        await expect(remember, 200)
        stub.respond(200, "{}")
        await expect(logout, 200)
        precondition(credentials.entry == nil)

        await expect(inspect, 200)
        stub.respond(200, challenge)
        await expect(remember, 200)
        stub.check("POST", "auth/login", body: ["username": "demo", "password": "test-password"])
        precondition(credentials.entry == nil)
        stub.respond(200, signedIn)
        await expect(verify, 200)
        precondition(credentials.entry?.password == "test-password")
        precondition(credentials.entry?.identity.fingerprint == identityTLS.fingerprint)
        let profileOnly = try! JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: String]
        precondition(profileOnly == saved)
        stub.respond(200, "{}")
        await expect(logout, 200)
        session = freshSession()
        let remembered = await expect(load, 200)
        precondition(remembered["username"] as? String == "demo" && remembered["hasCredentials"] as? Bool == true)
        precondition(remembered.count == 4 && credentials.reads == 0)
        await expect(reuse, 0, "invalid_certificate")
        var standardReuse = reuse
        standardReuse.removeValue(forKey: "certificate")
        await expect(standardReuse, 0, "credentials_unavailable")
        var otherOrigin = standardReuse
        otherOrigin["server"] = "https://other.invalid"
        await expect(otherOrigin, 0, "credentials_unavailable")
        // Rewriting the public profile cannot redirect the stored secret.
        try! Data(#"{"server":"https://other.invalid"}"#.utf8).write(to: file)
        let altered = await expect(load, 200)
        precondition(altered["username"] == nil && altered["hasCredentials"] == nil)
        await expect(otherOrigin, 0, "credentials_unavailable")
        try! JSONSerialization.data(withJSONObject: saved).write(to: file)
        await expect(inspect, 200)
        var wrongUser = reuse
        wrongUser["username"] = "Demo"
        await expect(wrongUser, 0, "credentials_unavailable")
        var ambiguous = reuse
        ambiguous["password"] = "test-password"
        await expect(ambiguous, 0, "credentials_unavailable")
        var noConsent = reuse
        noConsent["rememberCredentials"] = false
        await expect(noConsent, 0, "credentials_unavailable")
        precondition(credentials.reads == 0)
        let changedIdentity = LoginIdentity(server: identityTLS.server.absoluteString, fingerprint: nil, username: "demo")
        credentials.changedEntry = SavedLogin(identity: changedIdentity, password: "test-password")
        await expect(reuse, 0, "credentials_unavailable")
        credentials.changedEntry = nil
        stub.respond(200, signedIn)
        await expect(reuse, 200)
        stub.check("POST", "auth/login", body: ["username": "demo", "password": "test-password"])
        precondition(credentials.reads == 2 && stub.lastPin?.fingerprint == identityTLS.fingerprint)
        credentials.failRemoval = true
        await expect(forgetLogin, 0, "storage")
        credentials.failRemoval = false
        await expect(forgetLogin, 200)
        await expect(forgetLogin, 200)
        let afterForget = await expect(load, 200)
        precondition(afterForget as? [String: String] == saved && credentials.entry == nil)
        stub.respond(200, "[]")
        await expect(devices, 200)
        stub.respond(200, "{}")
        await expect(logout, 200)

        var normal: Session.Fields = login
        normal["rememberCredentials"] = true
        credentials.failWrite = true
        stub.respond(200, signedIn)
        let failedWrite = await expect(normal, 200)
        precondition(failedWrite["saveFailed"] as? Bool == true && credentials.entry == nil)
        credentials.failWrite = false
        stub.respond(200, signedIn)
        await expect(normal, 200)
        precondition(credentials.entry != nil && credentials.entry?.identity.fingerprint == nil)
        session = freshSession()
        stub.respond(200, signedIn)
        await expect(standardReuse, 200)
        stub.respond(200, signedIn)
        await expect(login, 200)
        precondition(credentials.entry == nil, "Successful opt-out must remove the old login")
        stub.respond(200, signedIn)
        await expect(normal, 200)
        await expect(erase, 200)
        precondition(credentials.entry == nil && !files.fileExists(atPath: file.path))

        // A legacy Keychain record omits the preference. It can only be used manually.
        let legacyJSON = #"{"server":"https://lab.example:8443","username":"demo"}"#
        let legacy = try! JSONDecoder().decode(LoginIdentity.self, from: Data(legacyJSON.utf8))
        precondition(legacy.autoLogin == nil)
        session = freshSession()
        var startup = standardReuse
        startup["automatic"] = true
        startup["autoLogin"] = true
        var enable: Session.Fields = ["action": "setAutoLogin", "server": login["server"]!,
                                      "username": "demo", "autoLogin": true]
        await expect(enable, 0, "credentials_unavailable")
        await expect(startup, 0, "credentials_unavailable")
        var invalidFlags: Session.Fields = login
        invalidFlags["autoLogin"] = true
        await expect(invalidFlags, 0, "credentials_unavailable")
        invalidFlags["rememberCredentials"] = true
        invalidFlags["automatic"] = true
        await expect(invalidFlags, 0, "credentials_unavailable")
        invalidFlags["automatic"] = 1
        await expect(invalidFlags, 400)
        try! Data(#"{"server":"https://lab.example:8443"}"#.utf8).write(to: file)
        credentials.entry = SavedLogin(identity: legacy, password: "test-password")
        let legacyProfile = await expect(load, 200)
        precondition(legacyProfile["hasCredentials"] as? Bool == true && legacyProfile["autoLogin"] == nil)
        await expect(startup, 0, "credentials_unavailable")
        await expect(enable, 200)
        let activeProfile = await expect(load, 200)
        precondition(activeProfile["autoLogin"] as? Bool == true)
        credentials.changedEntry = SavedLogin(identity: legacy, password: "test-password")
        await expect(startup, 0, "credentials_unavailable")
        credentials.changedEntry = nil
        var incomplete = startup
        incomplete.removeValue(forKey: "autoLogin")
        await expect(incomplete, 0, "credentials_unavailable")
        session = freshSession()
        stub.respond(200, signedIn)
        await expect(startup, 200)
        precondition(!credentials.interactiveRead)
        stub.check("POST", "auth/login", body: ["username": "demo", "password": "test-password"])
        stub.respond(200, signedIn)
        await expect(standardReuse, 200)
        precondition(credentials.entry?.identity.autoLogin != true)
        await expect(erase, 200)

        // Pinned login persists consent only after the second factor succeeds.
        session = freshSession()
        var optIn = remember
        optIn["autoLogin"] = true
        await expect(inspect, 200)
        stub.respond(200, challenge)
        await expect(optIn, 200)
        precondition(credentials.entry == nil)
        stub.respond(200, signedIn)
        await expect(verify, 200)
        precondition(credentials.entry?.identity.autoLogin == true)
        let destination = try! JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: String]
        precondition(destination == saved, "The public profile must never authorize automatic login")
        session = freshSession()
        var pinnedStartup = startup
        pinnedStartup["certificate"] = identityTLS.fingerprint
        await expect(pinnedStartup, 0, "invalid_certificate")
        await expect(enable, 0, "credentials_unavailable")
        enable["certificate"] = identityTLS.fingerprint
        var disable = enable
        disable["autoLogin"] = false
        for (field, value) in [("server", "https://lab.example"), ("username", "Demo"),
                               ("certificate", "broken"), ("autoLogin", "false"), ("password", "test-password")] {
            var wrong = disable
            wrong[field] = value
            await expect(wrong, 0, "credentials_unavailable")
        }
        precondition(credentials.entry?.identity.autoLogin == true)
        credentials.failWrite = true
        await expect(disable, 0, "storage")
        credentials.failWrite = false
        await expect(disable, 200)
        let disabled = await expect(load, 200)
        precondition(disabled["autoLogin"] == nil && disabled["hasCredentials"] as? Bool == true)
        await expect(inspect, 200)
        await expect(pinnedStartup, 0, "credentials_unavailable")
        var manualOptIn = reuse
        manualOptIn["autoLogin"] = true
        stub.respond(200, challenge)
        await expect(manualOptIn, 200)
        precondition(credentials.entry?.identity.autoLogin != true)
        stub.respond(200, signedIn)
        stub.interrupt = { await expect(disable, 200) }
        await expect(verify, 0, "invalid_response")
        precondition(credentials.entry?.identity.autoLogin != true)
        await expect(inspect, 200)
        stub.respond(200, challenge)
        await expect(manualOptIn, 200)
        stub.respond(200, signedIn)
        await expect(verify, 200)
        precondition(credentials.entry?.identity.autoLogin == true)
        session = freshSession()
        await expect(inspect, 200)
        stub.respond(200, signedIn)
        await expect(pinnedStartup, 200)
        precondition(stub.lastPin?.fingerprint == identityTLS.fingerprint)
        await expect(forgetLogin, 200)
        let removed = await expect(load, 200)
        precondition(removed as? [String: String] == saved && credentials.entry == nil)
        await expect(enable, 0, "credentials_unavailable")
        await expect(erase, 200)

        for corrupt in ["not JSON", "{}", #"{"server":"http://lab.example"}"#,
                        #"{"server":"https://lab.example","autoLogin":true}"#,
                        #"{"server":"https://other.example/path"}"#,
                        #"{"server":"https://user:p@lab.example"}"#,
                        #"{"server":"https://lab.example","fingerprint":42}"#,
                        #"{"server":"https://lab.example","fingerprint":"ABCD"}"#,
                        #"{"server":"https://lab.example","token":"private"}"#,
                        String(repeating: "A", count: 4097)] {
            try! Data(corrupt.utf8).write(to: file)
            await expect(load, 0, "storage")
            await expect(erase, 200)
        }
        try! files.createDirectory(at: file, withIntermediateDirectories: false)
        await expect(load, 0, "storage")
        await expect(erase, 0, "storage")
        precondition(files.fileExists(atPath: file.path), "Profile deletion removed a directory")
        session = Session(exchange: stub.send, inspect: stub.inspect, credentials: credentials, profileDirectory: nil)
        stub.respond(200, signedIn)
        let unsaved = await expect(login, 200)
        precondition(unsaved["saveFailed"] as? Bool == true)
        stub.respond(200, "[]")
        await expect(devices, 200)
        print("OK · \(checks) controlli di sessione con risposte simulate")
    }
}
