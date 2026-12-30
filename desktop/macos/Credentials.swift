import Foundation
import LocalAuthentication
import Security

struct LoginIdentity: Codable, Equatable, Sendable {
    let server: String
    let fingerprint: String?
    let username: String
    // Older items omit this flag. Only explicit consent enables startup login.
    var autoLogin: Bool? = nil

    static func == (lhs: Self, rhs: Self) -> Bool {
        lhs.sameAccount(as: rhs) && (lhs.autoLogin == true) == (rhs.autoLogin == true)
    }

    func sameAccount(as other: Self) -> Bool {
        server.utf8.elementsEqual(other.server.utf8) && fingerprint == other.fingerprint &&
            username.utf8.elementsEqual(other.username.utf8)
    }

    func matches(_ profile: [String: String]) -> Bool {
        profile["server"] == server && profile["fingerprint"] == fingerprint &&
            !username.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }
}

struct SavedLogin: Codable, Sendable {
    let identity: LoginIdentity
    let password: String
}

protocol CredentialStore: Sendable {
    func identity() throws -> LoginIdentity?
    func read(interactive: Bool) throws -> SavedLogin?
    func save(_ login: SavedLogin) throws
    func updateExisting(_ login: SavedLogin) throws -> Bool
    func remove() throws
}

extension CredentialStore {
    // Perform the complete check and update on the serialized Keychain queue.
    // A preference change must never recreate a forgotten password.
    func setAutoLogin(_ desired: LoginIdentity) throws -> Bool {
        guard let account = try identity(), account.sameAccount(as: desired),
              let saved = try read(interactive: true), saved.identity == account, !saved.password.isEmpty else { return false }
        if account == desired { return true }
        return try updateExisting(SavedLogin(identity: desired, password: saved.password))
    }
}

// One local generic-password item. Its metadata supports pre-filling the username
// without reading the password. Verify the binding inside the protected data too.
struct LoginKeychain: CredentialStore {
    private enum Failure: Error { case storage }

    private var query: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: "io.github.alexmen97.mikrotik-control-center.login",
         kSecAttrAccount as String: "last-server",
         kSecAttrSynchronizable as String: false]
    }

    private func item(secret: Bool, interactive: Bool) throws -> [String: Any]? {
        var lookup = query
        lookup[kSecMatchLimit as String] = kSecMatchLimitOne
        lookup[kSecReturnAttributes as String] = true
        if secret {
            lookup[kSecReturnData as String] = true
        }
        if !interactive {
            let context = LAContext()
            context.interactionNotAllowed = true
            lookup[kSecUseAuthenticationContext as String] = context
        }
        var result: CFTypeRef?
        let status = SecItemCopyMatching(lookup as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let fields = result as? [String: Any] else { throw Failure.storage }
        return fields
    }

    private func metadata(_ fields: [String: Any]) throws -> LoginIdentity {
        guard let data = fields[kSecAttrGeneric as String] as? Data else { throw Failure.storage }
        return try JSONDecoder().decode(LoginIdentity.self, from: data)
    }

    func identity() throws -> LoginIdentity? {
        guard let fields = try item(secret: false, interactive: false) else { return nil }
        return try metadata(fields)
    }

    func read(interactive: Bool) throws -> SavedLogin? {
        guard let fields = try item(secret: true, interactive: interactive) else { return nil }
        guard let data = fields[kSecValueData as String] as? Data else { throw Failure.storage }
        let login = try JSONDecoder().decode(SavedLogin.self, from: data)
        guard try metadata(fields) == login.identity else { return nil }
        return login
    }

    private func attributes(_ login: SavedLogin) throws -> [String: Any] {
        [
            kSecAttrLabel as String: "MikroTik Control Center - Companion",
            kSecAttrGeneric as String: try JSONEncoder().encode(login.identity),
            kSecValueData as String: try JSONEncoder().encode(login)
        ]
    }

    func updateExisting(_ login: SavedLogin) throws -> Bool {
        let values = try attributes(login)
        let status = SecItemUpdate(query as CFDictionary, values as CFDictionary)
        if status == errSecItemNotFound { return false }
        guard status == errSecSuccess else { throw Failure.storage }
        return true
    }

    func save(_ login: SavedLogin) throws {
        if try updateExisting(login) { return }
        let values = try attributes(login)
        let insert = query.merging(values) { _, value in value }
        guard SecItemAdd(insert as CFDictionary, nil) == errSecSuccess else { throw Failure.storage }
    }

    func remove() throws {
        let status = SecItemDelete(query as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw Failure.storage }
    }
}
