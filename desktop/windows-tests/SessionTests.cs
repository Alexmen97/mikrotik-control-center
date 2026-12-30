using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ControlCenter;

// The fake handler isolates these assertions. Real TLS is tested separately on loopback.
using var transport = new FakeHandler();
using var profile = new TestProfile();
using var session = new Session(profile.DirectoryPath, transport);
const string signedIn = """
    {"token":"session-token","user":{"id":1,"username":"demo","role":"viewer","must_change_password":false,"extra":"private"}}
    """;
const string challenge = """{"requires_totp":true,"totp_token":"partial-token"}""";
var login = new { action = "login", server = "https://LAB.example:8443/", username = "demo", password = "test-password" };
var verify = new { action = "verify", code = "012345" };
var devices = new { action = "read", resource = "devices" };
var logout = new { action = "logout" };
var cancel = new { action = "cancel" };
var load = new { action = "loadServer" };
var forget = new { action = "forgetServer" };

static void Check(bool success, string reason)
{
    if (!success) throw new Exception(reason);
}

int checks = 0;
async Task<JsonElement> Expect(object message, int status, string? error = null, Session? target = null)
{
    var result = JsonSerializer.SerializeToElement(await (target ?? session).HandleAsync(JsonSerializer.SerializeToElement(message)));
    Check(result.GetProperty("status").GetInt32() == status, $"Wrong status for {message.GetType().Name}, expected {status}");
    Check((result.TryGetProperty("error", out var e) ? e.GetString() : null) == error, $"Expected error {error}");
    foreach (string secret in new[] { "session-token", "partial-token", "private", "test-password" })
        Check(!result.GetRawText().Contains(secret), "Private value returned to WebView");
    checks++;
    return result.GetProperty("data");
}

Check((await Expect(load, 200)).ValueKind == JsonValueKind.Null, "Unexpected profile on first use");
await Expect(forget, 200);
foreach (string invalid in new[] {
    "", "example.test", "http://example.test", "https://", "https://@host", "https://u:p@host",
    "https://host:0", "https://host:65536", "https://host:", "https://host/path", "https://host/a/..",
    "https://host//", "https://host?", "https://host/#", "https://host\n", @"https://host\path" })
    await Expect(login with { server = invalid }, 0, "invalid_server");
await Expect(devices, 401, "unauthorized");
await Expect(verify, 401);
Check(transport.Count == 0, "Invalid requests must be handled locally");

transport.Next(401, """{"error":"private","code":"private"}""");
Check((await Expect(login, 401)).ValueKind == JsonValueKind.Null, "Incorrect password should not return details");
Check(transport.Last == ("POST", "https://lab.example:8443/api/auth/login", null), "Wrong login destination");
Check(transport.Body == """{"username":"demo","password":"test-password"}""", "Wrong login body");
transport.Next(200, challenge);
Check((await Expect(login, 200)).GetProperty("requires_totp").GetBoolean(), "Missing second factor");
await Expect(devices, 401, "unauthorized");
await Expect(verify with { code = "01234" }, 400);
await Expect(verify with { code = "01234x" }, 400);
transport.Next(401, "Bad code");
await Expect(verify, 401);
Check(transport.Last == ("POST", "https://lab.example:8443/api/auth/totp/verify", null), "Wrong verification destination");
Check(transport.Body == """{"totp_token":"partial-token","code":"012345"}""", "Missing challenge or leading zero");
Check(!File.Exists(profile.FilePath), "A failed login or pending TOTP challenge was saved");
transport.Next(200, signedIn);
var identity = await Expect(verify, 200);
Check(identity.GetProperty("server").GetString() == "https://lab.example:8443", "Wrong server");
Check(identity.GetProperty("user").GetProperty("username").GetString() == "demo", "Missing username");
var saved = JsonElement.Parse(ProtectedData.Unprotect(File.ReadAllBytes(profile.FilePath), null, DataProtectionScope.CurrentUser));
Check(saved.EnumerateObject().Count() == 2 && saved.GetProperty("server").GetString() == "https://lab.example:8443" &&
      saved.GetProperty("fingerprint").ValueKind == JsonValueKind.Null, "Unexpected profile fields after TOTP");
using (var reopened = new Session(profile.DirectoryPath, new FakeHandler()))
{
    Check((await Expect(load, 200, target: reopened)).GetRawText() == saved.GetRawText(), "Wrong server after restart");
    await Expect(devices, 401, "unauthorized", reopened);
}
await Expect(verify, 401);

foreach (var (resource, path, body) in new[] {
    ("devices", "devices", """[{"id":42}]"""),
    ("clients", "clients?active=true&limit=500", """{"clients":[],"total":0}"""),
    ("events", "events?limit=50&counts=0", """{"events":[]}"""),
    ("backups", "backups?limit=50&offset=0", "[]"),
    ("resources", "metrics/resources/latest", """{"devices":{}}"""),
    ("topology", "topology", """{"devices":[],"links":[]}"""),
    ("traffic", "metrics/device/42/interfaces?range=7d", """{"interfaces":[],"available":[]}""") })
{
    transport.Next(200, body);
    var data = await Expect(new { action = "read", resource, deviceId = 42, range = "7d", server = "https://other.invalid" }, 200);
    Check(transport.Last == ("GET", "https://lab.example:8443/api/" + path, "Bearer session-token"), "Unexpected GET");
    Check(data.GetRawText() == body, "Wrong data for " + resource);
}
var prefix = new string('a', 126);
var boundary = prefix + "🚀"; // 128 UTF-16 code units.
foreach (var (ifaces, encoded) in new[] {
    (new[] { boundary }, prefix + "%F0%9F%9A%80"),
    (new[] { "ether1", "SFP+ 1", "uplink/b", "5%2C", "foo?x=1&z#frag", "è", "a_b.c-~", "sfp2" },
     "ether1%2CSFP%2B%201%2Cuplink%2Fb%2C5%252C%2Cfoo%3Fx%3D1%26z%23frag%2C%C3%A8%2Ca_b.c-~%2Csfp2") })
{
    transport.Next(200, """{"interfaces":[]}""");
    await Expect(new { action = "read", resource = "traffic", deviceId = 42, range = "1h", ifaces }, 200);
    Check(transport.Last == ("GET", "https://lab.example:8443/api/metrics/device/42/interfaces?range=1h&ifaces=" + encoded,
        "Bearer session-token"), "Unexpected interface filter");
}
int beforeInvalidFilters = transport.Count;
foreach (var ifaces in new object?[] {
    null, "ether1", false, new { name = "ether1" }, Array.Empty<string>(), Enumerable.Repeat("x", 9).ToArray(),
    new object[] { "ether1", 1 }, new object?[] { null }, new[] { "" }, new[] { "ether1", "a,b" },
    new[] { " eth" }, new[] { "eth " }, new[] { "\u00A0eth" }, new[] { "eth\uFEFF" },
    new[] { "a\tb" }, new[] { "a\0b" }, new[] { "a\u007Fb" }, new[] { boundary + "x" } })
    await Expect(new { action = "read", resource = "traffic", deviceId = 42, range = "1h", ifaces }, 400);
Check(transport.Count == beforeInvalidFilters, "Invalid interface filters must be rejected locally");
await Expect(new { action = "read", resource = "auth/me" }, 400);
await Expect(new { action = "read", resource = "traffic", deviceId = 0, range = "1h" }, 400);
await Expect(new { action = "read", resource = "traffic", deviceId = "42", range = "1h" }, 400);
await Expect(new { action = "read", resource = "traffic", deviceId = 42, range = "1h&ifaces=foo" }, 400);
await Expect(new { action = "write" }, 400);

transport.Next(403, """{"code":"password_change_required","extra":"private"}""");
Check((await Expect(devices, 403)).GetProperty("code").GetString() == "password_change_required", "Missing password prompt");
transport.Next(403, "<html>private</html>");
await Expect(devices, 403);
transport.Next(200, "{}");
await Expect(devices, 0, "invalid_response");
transport.Next(200, """[{"metadata":{"token":"session-token"}}]""");
await Expect(devices, 0, "invalid_response");
transport.Next(200, """[{"id":1,"id":2}]""");
await Expect(devices, 0, "invalid_response");
transport.Next(401, "session ended");
await Expect(devices, 401, "unauthorized");
await Expect(devices, 401, "unauthorized");
await Expect(logout, 200);

foreach (string malformed in new[] { "not JSON", "null", "{}", """{"requires_totp":true}""",
    """{"token":"session-token"}""", signedIn.Replace("demo", @"\ud800"),
    signedIn.Replace("session-token", @"invalid\r\nheader"), signedIn.Replace("false", "null") })
{
    transport.Next(200, malformed);
    await Expect(login, 0, "invalid_response");
    await Expect(devices, 401, "unauthorized");
}
transport.Next(307, "<html>private</html>");
await Expect(login, 307, "redirect");
transport.Fail(new HttpRequestException(HttpRequestError.SecureConnectionError));
await Expect(login, 0, "tls");
transport.Fail(new HttpRequestException("private"));
await Expect(login, 0, "network");
transport.Fail(new TaskCanceledException());
await Expect(login, 0, "timeout");

var lateLogin = transport.Delay();
var pendingLogin = Expect(login, 0, "invalid_response");
await Expect(logout, 200);
lateLogin(200, signedIn);
await pendingLogin;
await Expect(devices, 401, "unauthorized");

transport.Next(200, challenge);
await Expect(login, 200);
var lateVerification = transport.Delay();
var pending = Expect(verify, 0, "invalid_response");
await Expect(cancel, 200);
lateVerification(200, signedIn);
await pending;
await Expect(devices, 401, "unauthorized");
await Expect(verify, 401);
Check((await Expect(load, 200)).GetRawText() == saved.GetRawText(), "A failed or cancelled attempt changed the server");

transport.Next(200, signedIn);
await Expect(login, 200);
var lateSuccess = transport.Delay();
var lateFailure = transport.Delay();
var lateLogout = transport.Delay();
var readA = Expect(devices, 0, "invalid_response");
var readB = Expect(devices, 0, "invalid_response");
var leaving = Expect(logout, 503);
Check(transport.Last == ("POST", "https://lab.example:8443/api/auth/logout", "Bearer session-token"), "Wrong logout request");
await Expect(devices, 401, "unauthorized");
transport.Next(200, signedIn);
await Expect(login with { server = "https://[::1]" }, 200);
lateSuccess(200, """[{"name":"private"}]""");
lateFailure(401, "expired");
lateLogout(503, "unavailable");
await Task.WhenAll(readA, readB, leaving);
transport.Next(200, "[]");
await Expect(devices, 200);
Check(transport.Last.Url == "https://[::1]/api/devices", "A stale reply changed the active server");
transport.Next(200, """{"message":"Logged out"}""");
await Expect(logout, 200);
await Expect(devices, 401, "unauthorized");
transport.Next(200, signedIn.Replace("false", "true"));
var restricted = await Expect(login, 200);
Check(restricted.GetProperty("user").GetProperty("must_change_password").GetBoolean(), "Password change required");
transport.Fail(new TaskCanceledException());
await Expect(logout, 0, "timeout");
await Expect(devices, 401, "unauthorized");
Check((await Expect(load, 200)).GetProperty("server").GetString() == "https://[::1]",
    "A password-change-only session or logout replaced the previous server");

// Hold the destination open to exercise an atomic replace failure without touching file permissions.
using (File.Open(profile.FilePath, FileMode.Open, FileAccess.Read, FileShare.Read))
{
    transport.Next(200, signedIn);
    Check((await Expect(login, 200)).GetProperty("saveFailed").GetBoolean(), "Missing nonfatal save warning");
    await Expect(forget, 0, "storage");
    Check((await Expect(load, 200)).GetProperty("server").GetString() == "https://[::1]", "Previous server lost on write failure");
    Check(Directory.GetFiles(profile.DirectoryPath).Length == 1, "Left a temporary profile after failed write");
}
await Expect(forget, 200);
Check(!File.Exists(profile.FilePath), "Profile was not removed");
transport.Next(200, "[]");
await Expect(devices, 200); // Neither a failed save nor forgetting a profile should end the session.

foreach (string malformed in new[] {
    "not-json", "null", "{}", """{"server":"http://lab"}""", """{"server":"https://name@lab"}""",
    """{"server":"https://lab/path"}""", """{"server":"https://lab","fingerprint":"bad"}""",
    """{"server":"https://lab","token":"private"}""", """{"server":"https://lab","server":"https://other"}""",
    JsonSerializer.Serialize(new {server = "https://lab", fingerprint = new string('a', 64)}) })
{
    File.WriteAllBytes(profile.FilePath, ProtectedData.Protect(Encoding.UTF8.GetBytes(malformed), null, DataProtectionScope.CurrentUser));
    await Expect(load, 0, "storage");
}
File.WriteAllBytes(profile.FilePath, [1, 2, 3]);
await Expect(load, 0, "storage");
await Expect(forget, 200);
Check((await Expect(load, 200)).ValueKind == JsonValueKind.Null, "Malformed profile was not forgotten");
Console.WriteLine($"OK — {checks} session checks, {transport.Count} simulated requests");
await CredentialTests.RunAsync();
await CertificateTests.RunAsync();

// A fresh directory next to the test assembly. No test accesses the user's desktop profile.
sealed class TestProfile : IDisposable
{
    public string DirectoryPath { get; } = Path.Combine(AppContext.BaseDirectory, $"test-{Guid.NewGuid():N}");
    public string FilePath => Path.Combine(DirectoryPath, "server.dat");

    public void Dispose()
    {
        if (!Directory.Exists(DirectoryPath)) return;
        File.Delete(FilePath);
        Directory.Delete(DirectoryPath);
    }
}

sealed class FakeHandler : HttpMessageHandler
{
    private readonly Queue<Task<HttpResponseMessage>> responses = new();
    public (string Method, string Url, string? Auth) Last { get; private set; }
    public string? Body { get; private set; }
    public int Count { get; private set; }

    public void Next(int status, string body) => Delay()(status, body);
    public void Fail(Exception ex) => responses.Enqueue(Task.FromException<HttpResponseMessage>(ex));
    public Action<int, string> Delay()
    {
        var source = new TaskCompletionSource<HttpResponseMessage>(TaskCreationOptions.RunContinuationsAsynchronously);
        responses.Enqueue(source.Task);
        return (status, body) => source.SetResult(new HttpResponseMessage((HttpStatusCode)status)
        {
            Content = new StringContent(body, Encoding.UTF8, "application/json")
        });
    }

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        if (request.Headers.CacheControl is not { NoCache: true, NoStore: true }) throw new Exception("Cacheable request");
        Count++;
        Last = (request.Method.Method, request.RequestUri!.AbsoluteUri, request.Headers.Authorization?.ToString());
        var response = responses.Dequeue();
        Body = request.Content is null ? null : await request.Content.ReadAsStringAsync(cancellationToken);
        return await response.WaitAsync(cancellationToken);
    }
}
