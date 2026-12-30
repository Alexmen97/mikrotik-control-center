using System.Globalization;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Authentication;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;

namespace ControlCenter;

/// <summary>A single self-signed TLS service identity bound to one HTTPS origin in memory.</summary>
internal sealed class LocalCertificate
{
    internal Uri Server { get; }
    internal string Fingerprint { get; }
    internal string Expires { get; }
    readonly byte[] der;

    private LocalCertificate(Uri server, X509Certificate2 certificate)
    {
        Server = server;
        der = certificate.RawData;
        Fingerprint = certificate.GetCertHashString(HashAlgorithmName.SHA256);
        Expires = certificate.NotAfter.ToUniversalTime().ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    }

    static X509ChainPolicy Policy(X509Certificate2 certificate) => new()
    {
        TrustMode = X509ChainTrustMode.CustomRootTrust,
        CustomTrustStore = { certificate },
        ApplicationPolicy = { new Oid("1.3.6.1.5.5.7.3.1") }, // TLS web server authentication
        DisableCertificateDownloads = true,
        // The only permitted chain is one self-signed anchor with no issuing CA.
        RevocationMode = X509RevocationMode.NoCheck
    };

    static bool Eligible(X509Certificate2 certificate)
    {
        if (!certificate.SubjectName.RawData.AsSpan().SequenceEqual(certificate.IssuerName.RawData)
            || DateTime.UtcNow < certificate.NotBefore.ToUniversalTime()
            || DateTime.UtcNow > certificate.NotAfter.ToUniversalTime()) return false;
        using var chain = new X509Chain { ChainPolicy = Policy(certificate) };
        return chain.Build(certificate) && chain.ChainElements.Count == 1;
    }

    internal static async Task<LocalCertificate?> InspectAsync(Uri server, CancellationToken token)
    {
        using var socket = new TcpClient();
        await socket.ConnectAsync(server.IdnHost, server.Port, token).ConfigureAwait(false);
        using var stream = new SslStream(socket.GetStream());
        LocalCertificate? result = null;
        var options = new SslClientAuthenticationOptions {
            TargetHost = server.IdnHost,
            AllowTlsResume = false,
            CertificateChainPolicy = new X509ChainPolicy { DisableCertificateDownloads = true },
            RemoteCertificateValidationCallback = (_, peer, _, _) =>
            {
                if (peer is X509Certificate2 leaf && Eligible(leaf)) result = new(server, leaf);
                // Inspection stops at the handshake. No HTTP request, authorization or cookies.
                return false;
            }
        };
        try {
            await stream.AuthenticateAsClientAsync(options, token).ConfigureAwait(false);
        } catch (AuthenticationException) {
            // Expected: inspection has not established trust.
        }
        return result;
    }

    // Only invoked after explicit confirmation of the displayed SHA-256 fingerprint.
    // The local service identity is (origin, exact DER), including for the product's
    // factory localhost certificate. Use a distinct connection pool for this identity.
    internal HttpMessageHandler CreateHandler()
    {
        var anchor = X509CertificateLoader.LoadCertificate(der);
        return new SocketsHttpHandler {
            AllowAutoRedirect = false,
            UseCookies = false,
            UseProxy = false,
            SslOptions = new SslClientAuthenticationOptions {
                AllowTlsResume = false,
                CertificateChainPolicy = Policy(anchor),
                RemoteCertificateValidationCallback = (_, peer, chain, errors) =>
                    (errors is SslPolicyErrors.None or SslPolicyErrors.RemoteCertificateNameMismatch) &&
                    chain is { ChainElements.Count: 1 } && peer is X509Certificate2 leaf &&
                    leaf.RawDataMemory.Span.SequenceEqual(der) && Eligible(leaf)
            }
        };
    }
}
