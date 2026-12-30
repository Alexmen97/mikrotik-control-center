import CryptoKit
import Foundation
import Network
import Security

enum CertificateIssue: String, Error {
    case invalid = "invalid_certificate"
    case changed = "certificate_changed"
    case tls, network, timeout
}

struct LocalCertificate: Sendable {
    let server: URL
    let fingerprint: String
    let der: Data
    let notBefore: Date
    let notAfter: Date

    var valid: Bool { (notBefore...notAfter).contains(Date()) }
    var expires: String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withFullDate]
        return formatter.string(from: notAfter)
    }

    static func host(_ name: String) -> String {
        name.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: "[]"))
    }

    func matches(host: String, port: Int) -> Bool {
        Self.host(host) == Self.host(server.host ?? "") && port == (server.port ?? 443)
    }

    static func inspect(_ server: URL) async throws -> Self {
        guard server.scheme == "https", let host = server.host,
              let port = UInt16(exactly: server.port ?? 443), let endpoint = NWEndpoint.Port(rawValue: port)
        else { throw CertificateIssue.invalid }
        let probe = CertificateProbe(server)
        return try await withTaskCancellationHandler(operation: {
            try await withCheckedThrowingContinuation { continuation in
                probe.start(Self.host(host), endpoint, continuation)
            }
        }, onCancel: { probe.cancel() })
    }

    // Called for the TLS-only probe and again on each pinned HTTPS connection.
    // The fingerprint, scoped to this origin, identifies the local server. The
    // bundled nginx certificate lists localhost even when used over the LAN.
    static func evaluate(_ trust: SecTrust, server: URL, expected: LocalCertificate? = nil) throws -> Self {
        guard SecTrustSetNetworkFetchAllowed(trust, false) == errSecSuccess,
              let chain = SecTrustCopyCertificateChain(trust) as? [SecCertificate],
              let leaf = chain.first else { throw CertificateIssue.invalid }
        let der = SecCertificateCopyData(leaf) as Data
        let fingerprint = SHA256.hash(data: der).map { String(format: "%02X", $0) }.joined()
        if let expected, expected.server != server || expected.der != der || expected.fingerprint != fingerprint {
            throw CertificateIssue.changed
        }
        guard let issuer = SecCertificateCopyNormalizedIssuerSequence(leaf),
              let subject = SecCertificateCopyNormalizedSubjectSequence(leaf),
              CFEqual(issuer, subject), SelfSignature.verify(der, leaf),
              let dates = SecCertificateCopyValues(leaf, nil, nil) as? [String: Any]
        else { throw CertificateIssue.invalid }

        func date(_ oid: CFString) -> Date? {
            guard let property = dates[oid as String] as? [String: Any] else { return nil }
            if let date = property[kSecPropertyKeyValue as String] as? Date { return date }
            guard let seconds = property[kSecPropertyKeyValue as String] as? TimeInterval else { return nil }
            return Date(timeIntervalSinceReferenceDate: seconds)
        }
        guard let start = date(kSecOIDX509V1ValidityNotBefore),
              let end = date(kSecOIDX509V1ValidityNotAfter), start <= Date(), Date() <= end,
              SecTrustSetPolicies(trust, SecPolicyCreateSSL(true, nil)) == errSecSuccess,
              SecTrustSetAnchorCertificates(trust, [leaf] as CFArray) == errSecSuccess,
              SecTrustSetAnchorCertificatesOnly(trust, true) == errSecSuccess,
              SecTrustEvaluateWithError(trust, nil),
              (SecTrustCopyCertificateChain(trust) as? [SecCertificate])?.count == 1
        else { throw CertificateIssue.invalid }
        return LocalCertificate(server: server, fingerprint: fingerprint, der: der, notBefore: start, notAfter: end)
    }
}

// Trust evaluation can treat an explicit anchor as trusted without validating
// its own signature. Verify the signed certificate bytes using the leaf key.
private enum SelfSignature {
    // Read one definite-length DER element, bounded by the containing sequence.
    private static func take(_ tag: UInt8, from input: inout Data) -> Data? {
        guard input.popFirst() == tag, let first = input.popFirst() else { return nil }
        var length = Int(first)
        if length >= 128 {
            let count = length - 128
            guard (1...3).contains(count), input.count >= count, input.first != 0 else { return nil }
            length = input.prefix(count).reduce(0) { $0 * 256 + Int($1) }
            guard length >= 128 else { return nil }
            input = input.dropFirst(count)
        }
        guard length <= input.count else { return nil }
        defer { input = input.dropFirst(length) }
        return input.prefix(length)
    }

    static func verify(_ data: Data, _ leaf: SecCertificate) -> Bool {
        var der = data
        guard var fields = take(0x30, from: &der), der.isEmpty else { return false }
        let encoded = fields
        guard var tbs = take(0x30, from: &fields) else { return false }
        let signed = encoded.prefix(encoded.count - fields.count)
        if tbs.first == 0xa0 { guard take(0xa0, from: &tbs) != nil else { return false } }
        guard take(0x02, from: &tbs) != nil, let algorithm = take(0x30, from: &fields),
              take(0x30, from: &tbs) == algorithm,
              let bits = take(0x03, from: &fields), bits.first == 0, fields.isEmpty,
              let key = SecCertificateCopyKey(leaf) else { return false }
        let signature: SecKeyAlgorithm
        // DER AlgorithmIdentifier contents for RSA PKCS#1 and ECDSA with SHA-2.
        switch algorithm.map({ String(format: "%02X", $0) }).joined() {
        case "06092A864886F70D01010B0500": signature = .rsaSignatureMessagePKCS1v15SHA256
        case "06092A864886F70D01010C0500": signature = .rsaSignatureMessagePKCS1v15SHA384
        case "06092A864886F70D01010D0500": signature = .rsaSignatureMessagePKCS1v15SHA512
        case "06082A8648CE3D040302": signature = .ecdsaSignatureMessageX962SHA256
        case "06082A8648CE3D040303": signature = .ecdsaSignatureMessageX962SHA384
        case "06082A8648CE3D040304": signature = .ecdsaSignatureMessageX962SHA512
        default: return false
        }
        return SecKeyVerifySignature(key, signature, signed as CFData, bits.dropFirst() as CFData, nil)
    }
}

// Inspection always declines the TLS challenge. No HTTP request, application
// data or credentials are sent. Timeout and cancellation use the same queue.
private final class CertificateProbe: @unchecked Sendable {
    private let queue = DispatchQueue(label: "ControlCenter.CertificateProbe")
    private let server: URL
    private var completion: CheckedContinuation<LocalCertificate, Error>?
    private var connection: NWConnection?
    private var cancelled = false

    init(_ server: URL) {
        self.server = server
    }

    func start(_ host: String, _ port: NWEndpoint.Port, _ continuation: CheckedContinuation<LocalCertificate, Error>) {
        queue.async { [self] in
            completion = continuation
            if cancelled { finish(.failure(CertificateIssue.invalid)); return }
            connect(host, port)
        }
    }

    func cancel() {
        queue.async { [self] in
            cancelled = true
            finish(.failure(CertificateIssue.invalid))
        }
    }

    private func connect(_ host: String, _ port: NWEndpoint.Port) {
        let options = NWProtocolTLS.Options()
        sec_protocol_options_set_min_tls_protocol_version(options.securityProtocolOptions, .TLSv12)
        sec_protocol_options_set_verify_block(options.securityProtocolOptions, { [weak self] _, trust, verify in
            guard let self, self.completion != nil else { verify(false); return }
            let result = Result {
                try LocalCertificate.evaluate(sec_trust_copy_ref(trust).takeRetainedValue(), server: self.server)
            }
            verify(false)
            self.finish(result)
        }, queue)
        let connection = NWConnection(host: NWEndpoint.Host(host), port: port,
                                      using: NWParameters(tls: options, tcp: NWProtocolTCP.Options()))
        self.connection = connection
        connection.stateUpdateHandler = { [self] state in
            switch state {
            case .ready: finish(.failure(CertificateIssue.invalid))
            case .failed(.tls(_)): finish(.failure(CertificateIssue.tls))
            case .failed, .cancelled: finish(.failure(CertificateIssue.network))
            default: break
            }
        }
        queue.asyncAfter(deadline: .now() + 15) { [weak self] in self?.finish(.failure(CertificateIssue.timeout)) }
        connection.start(queue: queue)
    }

    private func finish(_ result: Result<LocalCertificate, Error>) {
        guard let completion else { return }
        self.completion = nil
        connection?.cancel()
        connection = nil
        completion.resume(with: result)
    }
}
