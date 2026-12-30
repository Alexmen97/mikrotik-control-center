using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ControlCenter;

internal static class CredentialTests
{
    private sealed class Clock : TimeProvider
    {
        private DateTimeOffset now = DateTimeOffset.UtcNow;
        public override DateTimeOffset GetUtcNow() => now;
        public void Expire() => now = now.AddMinutes(6);
    }

    public static async Task RunAsync()
    {
        const string server = "https://lab.invalid:8443";
        const string username = "operator";
        const string password = "local-fixture-password";
        const string auth = """{"token":"bearer-value","user":{"username":"operator","role":"viewer","must_change_password":false}}""";
        const string challenge = """{"requires_totp":true,"totp_token":"pending-value"}""";
        const string unavailable = "credentials_unavailable";
        var login = new { action = "login", server, username, password, rememberCredentials = true };
        var saved = new { action = "login", server, username, rememberCredentials = true, useSavedCredentials = true };
        var startup = new { saved.action, server, username, saved.rememberCredentials, saved.useSavedCredentials, autoLogin = true, automatic = true };
        var enable = new { action = "setAutoLogin", server, username, autoLogin = true };
        var disable = enable with { autoLogin = false };
        var optIn = new { login.action, server, username, password, rememberCredentials = true, autoLogin = true };
        var verify = new { action = "verify", code = "001245" };
        var load = new { action = "loadServer" };
        var forget = new { action = "forgetCredentials" };
        var forgetServer = new { action = "forgetServer" };
        var logout = new { action = "logout" };
        var legacy = JsonSerializer.Serialize(new { server, fingerprint = (string?)null });
        var clock = new Clock();
        using var profile = new TestProfile();
        int checks = 0;

        static void Check(bool success, string reason)
        {
            if (!success) throw new Exception(reason);
        }

        async Task<JsonElement> Send(Session session, object message, int status = 200, string? error = null)
        {
            var reply = JsonSerializer.SerializeToElement(await session.HandleAsync(JsonSerializer.SerializeToElement(message)));
            Check(reply.GetProperty("status").GetInt32() == status, $"Wrong status in credential test {checks + 1}");
            Check((reply.TryGetProperty("error", out var e) ? e.GetString() : null) == error, $"Wrong error in credential test {checks + 1}");
            foreach (var secret in new[] { password, "bearer-value", "pending-value", verify.code, "\"password\":" })
                Check(!reply.GetRawText().Contains(secret), "The bridge returned a secret");
            checks++;
            return reply.GetProperty("data");
        }

        using (var network = new FakeHandler())
        using (var session = new Session(profile.DirectoryPath, network, clock))
        {
            await Send(session, forget);
            await Send(session, saved, 0, unavailable);
            await Send(session, enable, 0, unavailable);
            await Send(session, startup, 0, unavailable);
            Directory.CreateDirectory(profile.DirectoryPath);
            File.WriteAllBytes(profile.FilePath, ProtectedData.Protect(Encoding.UTF8.GetBytes(legacy), null, DataProtectionScope.CurrentUser));
            Check((await Send(session, load)).GetRawText() == legacy, "Server-only profile format lost");
            await Send(session, saved, 0, unavailable);
            await Send(session, enable, 0, unavailable);
            await Send(session, forgetServer);
            network.Next(401, "Invalid");
            await Send(session, login, 401);
            network.Next(200, auth.Replace("false", "true"));
            await Send(session, login);
            network.Next(200, challenge);
            await Send(session, login);
            await Send(session, new { action = "cancel" });
            await Send(session, verify, 401);
            network.Next(200, challenge);
            await Send(session, login);
            clock.Expire();
            await Send(session, verify, 401);
            Check(!File.Exists(profile.FilePath), "A failed, restricted, cancelled or expired login was stored");

            network.Next(200, challenge);
            await Send(session, login);
            network.Next(401, "wrong code");
            await Send(session, verify, 401);
            Check(!File.Exists(profile.FilePath), "Pending TOTP was persisted");
            network.Next(200, auth);
            await Send(session, verify);
            network.Next(200, "{}");
            await Send(session, logout);
            var bytes = File.ReadAllBytes(profile.FilePath);
            Check(bytes.AsSpan().IndexOf(Encoding.UTF8.GetBytes(password)) < 0, "Plaintext password on disk");
            var contents = ProtectedData.Unprotect(bytes, null, DataProtectionScope.CurrentUser);
            try
            {
                var fields = JsonElement.Parse(contents);
                Check(fields.EnumerateObject().Count() == 4 && fields.GetProperty("username").GetString() == username &&
                    fields.GetProperty("password").GetString() == password && fields.GetProperty("server").GetString() == server &&
                    fields.GetProperty("fingerprint").ValueKind == JsonValueKind.Null, "Unexpected saved fields");
            }
            finally { CryptographicOperations.ZeroMemory(contents); }
        }

        using var next = new FakeHandler();
        using var reopened = new Session(profile.DirectoryPath, next, clock);
        var publicData = await Send(reopened, load);
        Check(publicData.EnumerateObject().Count() == 4 && publicData.GetProperty("hasCredentials").GetBoolean() &&
            publicData.GetProperty("username").GetString() == username, "Remembered account unavailable after restart");
        await Send(reopened, saved with { server = "https://other.invalid:8443" }, 0, unavailable);
        await Send(reopened, saved with { server = "https://lab.invalid" }, 0, unavailable);
        await Send(reopened, saved with { username = "Operator" }, 0, unavailable);
        await Send(reopened, saved with { rememberCredentials = false }, 0, unavailable);
        await Send(reopened, new { login.action, server, username, useSavedCredentials = true }, 0, unavailable);
        await Send(reopened, new { login.action, server, username, password, rememberCredentials = true, useSavedCredentials = true }, 0, unavailable);
        await Send(reopened, new { login.action, server, username, password = (string?)null, rememberCredentials = true, useSavedCredentials = true }, 0, unavailable);
        await Send(reopened, new { login.action, server, username, password, rememberCredentials = "true" }, 400);
        // Existing credentials alone never grant permission to start a session automatically.
        await Send(reopened, startup, 0, unavailable);
        await Send(reopened, enable with { username = "Operator" }, 0, unavailable);
        await Send(reopened, enable with { server = "https://other.invalid:8443" }, 0, unavailable);
        await Send(reopened, enable with { server = "https://lab.invalid" }, 0, unavailable);
        await Send(reopened, new { enable.action, server, username }, 0, unavailable);
        await Send(reopened, new { enable.action, server, username, autoLogin = "true" }, 0, unavailable);
        await Send(reopened, new { enable.action, server, username, certificate = (string?)null, autoLogin = true }, 0, unavailable);
        await Send(reopened, new { enable.action, server, username, certificate = new string('A', 64), autoLogin = true }, 0, unavailable);
        await Send(reopened, new { enable.action, server, username, password, autoLogin = true }, 0, unavailable);
        await Send(reopened, optIn with { rememberCredentials = false }, 0, unavailable);
        await Send(reopened, new { login.action, server, username, password, rememberCredentials = true, autoLogin = "true" }, 400);
        await Send(reopened, new { saved.action, server, username, saved.rememberCredentials, saved.useSavedCredentials, automatic = 1 }, 400);
        await Send(reopened, enable);
        var enabled = await Send(reopened, load);
        Check(enabled.EnumerateObject().Count() == 5 && enabled.GetProperty("autoLogin").GetBoolean() &&
            enabled.GetProperty("hasCredentials").GetBoolean(), "Missing or unexpected auto-login metadata");
        using (File.Open(profile.FilePath, FileMode.Open, FileAccess.Read, FileShare.Read))
            await Send(reopened, disable, 0, "storage");
        await Send(reopened, startup with { server = "https://lab.invalid" }, 0, unavailable);
        await Send(reopened, startup with { username = "Operator" }, 0, unavailable);
        await Send(reopened, startup with { useSavedCredentials = false }, 0, unavailable);
        await Send(reopened, startup with { rememberCredentials = false }, 0, unavailable);
        await Send(reopened, startup with { autoLogin = false }, 0, unavailable);
        await Send(reopened, new { login.action, server, username, password, rememberCredentials = true, automatic = true, autoLogin = true }, 0, unavailable);
        Check(next.Count == 0, "Sent HTTP on an invalid credential request");

        using (var coldNetwork = new FakeHandler())
        using (var coldStart = new Session(profile.DirectoryPath, coldNetwork, clock))
        {
            Check((await Send(coldStart, load)).GetRawText() == enabled.GetRawText(), "Automatic login not retained after restart");
            coldNetwork.Next(200, auth);
            await Send(coldStart, startup);
            Check(coldNetwork.Body == JsonSerializer.Serialize(new { username, password }), "Local flags were sent to the server");
            coldNetwork.Next(200, "{}");
            await Send(coldStart, logout);
            Check((await Send(coldStart, load)).GetProperty("autoLogin").GetBoolean(), "Logout cleared opt-in");
        }

        var autoFinish = next.Delay();
        var autoPending = Send(reopened, startup, 0, "invalid_response");
        await Send(reopened, disable);
        autoFinish(200, auth);
        await autoPending;
        Check((await Send(reopened, load)).GetRawText() == publicData.GetRawText(), "Late response re-enabled the preference");
        await Send(reopened, startup, 0, unavailable);
        next.Next(200, challenge);
        await Send(reopened, optIn);
        await Send(reopened, new { action = "cancel" });
        await Send(reopened, startup, 0, unavailable);
        next.Next(200, challenge);
        await Send(reopened, optIn);
        Check((await Send(reopened, load)).GetRawText() == publicData.GetRawText(), "Opt-in stored before verification");
        next.Next(200, auth);
        await Send(reopened, verify);
        Check((await Send(reopened, load)).GetProperty("autoLogin").GetBoolean(), "TOTP lost opt-in");
        next.Next(200, auth);
        await Send(reopened, saved);
        Check(next.Body == JsonSerializer.Serialize(new { username, password }), "Changed server login payload");
        Check((await Send(reopened, load)).GetRawText() == publicData.GetRawText(), "Manual login kept an unrequested preference");
        next.Next(200, auth);
        await Send(reopened, startup with { automatic = false });
        Check((await Send(reopened, load)).GetProperty("autoLogin").GetBoolean(), "Manual saved login could not opt in");
        using (File.Open(profile.FilePath, FileMode.Open, FileAccess.Read, FileShare.Read))
            await Send(reopened, forget, 0, "storage");
        await Send(reopened, forget);
        await Send(reopened, forget);
        Check((await Send(reopened, load)).GetRawText() == legacy, "Forgetting credentials lost the server");
        await Send(reopened, saved, 0, unavailable);
        await Send(reopened, startup, 0, unavailable);
        next.Next(200, "[]");
        await Send(reopened, new { action = "read", resource = "devices" });

        next.Next(200, auth);
        await Send(reopened, login);
        next.Next(200, auth);
        await Send(reopened, new { login.action, server, username, password });
        Check((await Send(reopened, load)).GetRawText() == legacy, "Default login did not clear credentials");

        next.Next(200, challenge);
        await Send(reopened, login);
        var finish = next.Delay();
        var late = Send(reopened, verify);
        await Send(reopened, forget);
        finish(200, auth);
        await late;
        Check((await Send(reopened, load)).GetRawText() == legacy, "A pending TOTP restored forgotten credentials");
        var respond = next.Delay();
        var pending = Send(reopened, login, 0, "invalid_response");
        await Send(reopened, forgetServer);
        respond(200, auth);
        await pending;
        Check(!File.Exists(profile.FilePath), "A pending login recreated a forgotten server");

        next.Next(200, auth);
        await Send(reopened, login);
        var tampered = File.ReadAllBytes(profile.FilePath);
        tampered[^1] ^= 1;
        File.WriteAllBytes(profile.FilePath, tampered);
        await Send(reopened, load, 0, "storage");
        await Send(reopened, saved, 0, "storage");
        await Send(reopened, enable, 0, "storage");
        await Send(reopened, startup, 0, "storage");
        await Send(reopened, forget, 0, "storage");
        await Send(reopened, forgetServer);
        await Send(reopened, saved, 0, unavailable);
        File.WriteAllBytes(profile.FilePath, ProtectedData.Protect(
            JsonSerializer.SerializeToUtf8Bytes(new { server, autoLogin = true }), null, DataProtectionScope.CurrentUser));
        await Send(reopened, load, 0, "storage");
        await Send(reopened, startup, 0, "storage");
        await Send(reopened, forgetServer);
        await Send(reopened, startup, 0, unavailable);
        Console.WriteLine($"OK — {checks} isolated credential checks");
    }
}
