using System.Globalization;
using System.Net;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Authentication;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.Json;
using ControlCenter;

internal static class CertificateTests
{
    private static X509Certificate2 Issue(bool expired = false, bool includeIp = true)
    {
        using var key = RSA.Create(2048);
        var request = new CertificateRequest("CN=localhost", key, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
        var names = new SubjectAlternativeNameBuilder();
        names.AddDnsName("localhost");
        if (includeIp) names.AddIpAddress(IPAddress.Loopback);
        request.CertificateExtensions.Add(names.Build());
        request.CertificateExtensions.Add(new X509EnhancedKeyUsageExtension(
            new OidCollection { new("1.3.6.1.5.5.7.3.1") }, false));
        var today = new DateTimeOffset(DateTime.UtcNow.Date, TimeSpan.Zero).AddHours(12);
        using var cert = request.CreateSelfSigned(today.AddDays(-2), today.AddDays(expired ? -1 : 7));
        // Schannel needs a named private key. The temporary key is deleted on dispose.
        // No root or service certificate is installed in a system certificate store.
        var pfx = cert.Export(X509ContentType.Pkcs12);
        try { return X509CertificateLoader.LoadPkcs12(pfx, null); }
        finally { CryptographicOperations.ZeroMemory(pfx); }
    }

    public static async Task RunAsync()
    {
        // Never send a loopback test request through a machine-configured proxy.
        var savedProxy = HttpClient.DefaultProxy;
        HttpClient.DefaultProxy = new WebProxy();
        try { await ExerciseAsync(); }
        finally { HttpClient.DefaultProxy = savedProxy; }
    }

    private static async Task ExerciseAsync()
    {
        using var original = Issue();
        using var replacement = Issue();
        using var expired = Issue(expired: true);
        using var dnsOnly = Issue(includeIp: false);
        await using var console = new LocalConsole(original);
        await using var otherPort = new LocalConsole(original);
        using var profile = new TestProfile();
        using var session = new Session(profile.DirectoryPath);
        var login = new { action = "login", server = console.Origin, username = "tester", password = "local-test-password" };
        var inspect = new { action = "inspectCertificate", server = console.Origin + "/" };
        var read = new { action = "read", resource = "devices" };
        var logout = new { action = "logout" };
        var pin = original.GetCertHashString(HashAlgorithmName.SHA256);
        var pinned = new { login.action, login.server, login.username, login.password, certificate = pin, rememberCredentials = true };
        var stored = new { login.action, login.server, login.username, certificate = pin, rememberCredentials = true, useSavedCredentials = true };
        var startup = new { stored.action, stored.server, stored.username, stored.certificate, stored.rememberCredentials,
                            stored.useSavedCredentials, autoLogin = true, automatic = true };
        var enable = new { action = "setAutoLogin", stored.server, stored.username, stored.certificate, autoLogin = true };
        int checks = 0;

        async Task<JsonElement> Send(object message, bool reject = false, bool http = false, Session? target = null,
            bool unavailable = false)
        {
            int before = console.Requests + otherPort.Requests;
            var reply = await (target ?? session).HandleAsync(JsonSerializer.SerializeToElement(message)).WaitAsync(TimeSpan.FromSeconds(12));
            var json = JsonSerializer.SerializeToElement(reply);
            int status = json.GetProperty("status").GetInt32();
            var error = json.TryGetProperty("error", out var value) ? value.GetString() : null;
            bool success = unavailable ? status == 0 && error == "credentials_unavailable"
                : reject ? status == 0 && error is ("invalid_certificate" or "tls" or "certificate_changed")
                : status == 200;
            if (!success)
                throw new Exception($"TLS check {checks + 1} returned {status} {error}");
            if (console.Requests + otherPort.Requests - before != (http ? 1 : 0))
                throw new Exception($"Unexpected HTTP traffic in TLS check {checks + 1}");
            if (json.GetRawText().Contains("local-test-password") || json.GetRawText().Contains("test-token"))
                throw new Exception("Secrets crossed the WebView boundary");
            checks++;
            return json.GetProperty("data");
        }

        async Task Inspect()
        {
            var data = await Send(inspect);
            var cert = console.Certificate;
            if (data.GetProperty("server").GetString() != console.Origin ||
                data.GetProperty("fingerprint").GetString() != cert.GetCertHashString(HashAlgorithmName.SHA256) ||
                data.GetProperty("expires").GetString() != cert.NotAfter.ToUniversalTime().ToString("yyyy-MM-dd", CultureInfo.InvariantCulture))
                throw new Exception("Inspection did not identify this origin, fingerprint and expiry");
        }

        await Send(login, reject: true);
        await Send(pinned, reject: true); // No inspection.
        await Inspect();
        await Send(pinned with { certificate = "malformed" }, reject: true);
        await Inspect();
        await Send(pinned with { certificate = replacement.GetCertHashString(HashAlgorithmName.SHA256) }, reject: true);
        await Inspect();
        await Send(pinned with { server = otherPort.Origin }, reject: true);
        await Inspect();
        await Send(new { action = "forgetCertificate" });
        await Send(pinned, reject: true);

        await Inspect();
        console.Certificate = replacement;
        await Send(pinned, reject: true); // No password even if the host and subject are unchanged.
        console.Certificate = expired;
        await Send(inspect, reject: true);
        console.Certificate = original;
        await Inspect();
        await Send(login, reject: true); // Merely inspecting is not consent.

        await Inspect();
        if (File.Exists(profile.FilePath)) throw new Exception("Inspections or failed attempts wrote a profile");
        await Send(pinned, http: true);
        var devices = await Send(read, http: true);
        if (devices[0].GetProperty("id").GetInt32() != 42) throw new Exception("Lost authenticated response");
        await Send(logout, http: true);
        await Send(login, reject: true);
        await Send(new { action = "cancel" });
        await Send(new { action = "forgetCertificate" });

        using (var reopened = new Session(profile.DirectoryPath))
        {
            var saved = await Send(new { action = "loadServer" }, target: reopened);
            if (saved.GetProperty("server").GetString() != console.Origin || saved.GetProperty("username").GetString() != login.username ||
                !saved.GetProperty("hasCredentials").GetBoolean() ||
                saved.GetProperty("fingerprint").GetString() != pin)
                throw new Exception("Wrong confirmed certificate after restart");
            // Toggling saved preferences works offline, but must match the exact stored certificate.
            await Send(new { enable.action, enable.server, enable.username, enable.autoLogin }, unavailable: true, target: reopened);
            await Send(enable with { certificate = replacement.GetCertHashString(HashAlgorithmName.SHA256) },
                unavailable: true, target: reopened);
            await Send(enable with { server = otherPort.Origin }, unavailable: true, target: reopened);
            await Send(enable, target: reopened);
            // Loading a pin never installs it. A fresh TLS inspection must still match.
            await Send(startup, reject: true, target: reopened);
            await Send(new { login.action, login.server, login.username, stored.rememberCredentials, stored.useSavedCredentials },
                unavailable: true, target: reopened);
            await Send(inspect with { server = otherPort.Origin }, target: reopened);
            await Send(startup with { server = otherPort.Origin }, unavailable: true, target: reopened);
            console.Certificate = replacement;
            await Send(inspect, target: reopened);
            await Send(startup with { certificate = replacement.GetCertHashString(HashAlgorithmName.SHA256) },
                unavailable: true, target: reopened);
            console.Certificate = original;
            await Send(inspect, target: reopened);
            await Send(startup, http: true, target: reopened);
            await Send(logout, http: true, target: reopened);
            var retained = await Send(new { action = "loadServer" }, target: reopened);
            if (!retained.GetProperty("autoLogin").GetBoolean()) throw new Exception("Startup sign-in lost consent");
            await Send(new { action = "forgetCredentials" }, target: reopened);
            var erased = await Send(new { action = "loadServer" }, target: reopened);
            if (erased.GetProperty("fingerprint").GetString() != pin || erased.TryGetProperty("username", out _) ||
                erased.TryGetProperty("autoLogin", out _))
                throw new Exception("Forgetting credentials lost the pin or retained the username");
            await Send(inspect, target: reopened);
            await Send(startup, unavailable: true, target: reopened);
        }

        // This appliance identifies itself by DNS only. The confirmed pin is its identity at this IP.
        console.Certificate = dnsOnly;
        await Inspect();
        await Send(pinned with { certificate = dnsOnly.GetCertHashString(HashAlgorithmName.SHA256) }, http: true);
        console.Certificate = replacement;
        await Send(read, reject: true); // The next TLS handshake must protect the bearer as well.
        if (console.Requests != 6 || otherPort.Requests != 0) throw new Exception("Unexpected HTTP request");
        Console.WriteLine($"OK — {checks} loopback TLS checks, {console.Requests} authenticated HTTP exchanges");
    }

    // Close every connection so a changed certificate must be presented on the next request.
    private sealed class LocalConsole : IAsyncDisposable
    {
        private readonly TcpListener listener = new(IPAddress.Loopback, 0);
        private readonly CancellationTokenSource stop = new();
        private readonly Task worker;
        public readonly string Origin;
        public volatile X509Certificate2 Certificate;
        public int Requests;

        public LocalConsole(X509Certificate2 certificate)
        {
            Certificate = certificate;
            listener.Start();
            Origin = $"https://127.0.0.1:{((IPEndPoint)listener.LocalEndpoint).Port}";
            worker = ServeAsync(stop.Token);
        }

        private async Task ServeAsync(CancellationToken ct)
        {
            while (!ct.IsCancellationRequested)
            {
                using var socket = await listener.AcceptTcpClientAsync(ct);
                using var stream = new SslStream(socket.GetStream());
                try
                {
                    await stream.AuthenticateAsServerAsync(new SslServerAuthenticationOptions
                    {
                        ServerCertificate = Certificate,
                        AllowTlsResume = false
                    }, ct);
                    await RespondAsync(stream, ct);
                }
                catch (AuthenticationException) { /* The untrusted peer can abort the handshake. */ }
                catch (IOException) { /* A rejected certificate can reset the socket. */ }
            }
        }

        private async Task RespondAsync(SslStream stream, CancellationToken ct)
        {
            var buffer = new byte[4096];
            string text = "";
            while (true)
            {
                int count = await stream.ReadAsync(buffer, ct);
                if (count == 0) return; // A certificate inspection ends before sending HTTP.
                if (text.Length == 0) Interlocked.Increment(ref Requests);
                text += Encoding.ASCII.GetString(buffer, 0, count);
                if (text.Length > 16384) throw new Exception("Oversized test request");
                if (!text.Contains("\r\n\r\n")) continue;
                if (text.Contains("Transfer-Encoding: chunked", StringComparison.OrdinalIgnoreCase) &&
                    !text.EndsWith("\r\n0\r\n\r\n", StringComparison.Ordinal)) continue;
                if (text.StartsWith("POST /api/auth/login ") && !text.Contains('}')) continue;
                break;
            }
            bool authorized = text.Contains("\r\nAuthorization: Bearer test-token\r\n", StringComparison.OrdinalIgnoreCase);
            string body = text.Split("\r\n", 2)[0] switch
            {
                "POST /api/auth/login HTTP/1.1" when !authorized && text.Contains("local-test-password") =>
                    """{"token":"test-token","user":{"username":"tester","role":"viewer","must_change_password":false}}""",
                "GET /api/devices HTTP/1.1" when authorized => """[{"id":42}]""",
                "POST /api/auth/logout HTTP/1.1" when authorized => """{"message":"Logged out"}""",
                _ => throw new Exception("Wrong test endpoint, authorization or login body")
            };
            string header = $"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {body.Length}\r\nConnection: close\r\n\r\n";
            await stream.WriteAsync(Encoding.ASCII.GetBytes(header + body), ct);
        }

        public async ValueTask DisposeAsync()
        {
            stop.Cancel();
            try { await worker; }
            catch (OperationCanceledException) when (stop.IsCancellationRequested) { }
            finally { listener.Stop(); stop.Dispose(); }
        }
    }
}
