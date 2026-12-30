using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Sockets;
using System.Security.Authentication;
using System.Security.Cryptography;
using System.Text.Json;

namespace ControlCenter;

/// <summary>Session tokens and TOTP challenges are never saved. Remembering a password is opt-in.</summary>
internal sealed class Session : IDisposable
{
    private sealed record Connection(Uri Server, HttpClient Client, string? Fingerprint,
        string? LoginName, string? Challenge = null, string? Token = null);

    private readonly object gate = new();
    private readonly HttpClient client;
    private readonly ServerStore store;
    private readonly TimeProvider clock;
    private byte[]? pendingProfile;
    private ITimer? expiry;
    private DateTimeOffset expiresAt;
    private Connection? current;
    private bool disposed;
    private LocalCertificate? inspected;
    private CancellationTokenSource? inspection;

    public Session() : this(ServerStore.AppDirectory) { }

    internal Session(string directory, HttpMessageHandler? handler = null, TimeProvider? clock = null)
    {
        this.clock = clock ?? TimeProvider.System;
        store = new ServerStore(directory);
        client = CreateClient(handler ?? new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false });
    }

    private static HttpClient CreateClient(HttpMessageHandler handler)
    {
        var client = new HttpClient(handler)
        {
            Timeout = TimeSpan.FromSeconds(20),
            MaxResponseContentBufferSize = 16 * 1024 * 1024
        };
        client.DefaultRequestHeaders.CacheControl = new CacheControlHeaderValue { NoCache = true, NoStore = true };
        client.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        return client;
    }

    private void ForgetInspection()
    {
        inspection?.Cancel();
        inspection = null;
        inspected = null;
    }

    private async Task<object> InspectAsync(Uri server)
    {
        using var limit = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        inspection = limit;
        try {
            var result = await LocalCertificate.InspectAsync(server, limit.Token).ConfigureAwait(false);
            lock (gate) {
                if (inspection != limit || result == null) return Error("invalid_certificate");
                inspected = result;
                return Reply(200, new { server = server.GetLeftPart(UriPartial.Authority),
                    fingerprint = result.Fingerprint, expires = result.Expires });
            }
        } catch (OperationCanceledException) { return Error("timeout"); }
        catch (CryptographicException) { return Error("invalid_certificate"); }
        catch (SocketException) { return Error("network"); }
        catch (IOException) { return Error("network"); }
        finally {
            lock (gate) { if (inspection == limit) inspection = null; }
        }
    }

    private void ReleaseLocal(Connection? connection)
    {
        if (connection != null && connection.Client != client) connection.Client.Dispose();
    }

    private void ForgetPendingProfile()
    {
        if (pendingProfile is not null) CryptographicOperations.ZeroMemory(pendingProfile);
        pendingProfile = null;
    }

    private void EndSignIn()
    {
        expiry?.Dispose();
        expiry = null;
        ForgetPendingProfile();
        if (current?.Token is null)
        {
            ReleaseLocal(current);
            current = null;
        }
    }

    private static object Reply(int status, object? data = null) => new { status, data };
    private static object Error(string error, int status = 0) => new { status, data = (object?)null, error };

    private static JsonElement Field(JsonElement value, string key) =>
        value.ValueKind == JsonValueKind.Object && value.TryGetProperty(key, out var item) ? item : default;

    private static string? Text(JsonElement value, string key) => Text(Field(value, key));

    private static string? Text(JsonElement item)
    {
        if (item.ValueKind != JsonValueKind.String) return null;
        try { return item.GetString(); }
        catch (InvalidOperationException) { return null; } // Unpaired Unicode escape.
    }

    internal static Uri? Origin(string? server)
    {
        // Check the input before Uri normalizes dot segments, backslashes or empty user information.
        const string prefix = "https://";
        if (server is null || !server.StartsWith(prefix, StringComparison.OrdinalIgnoreCase) ||
            server.Any(c => char.IsControl(c) || char.IsWhiteSpace(c))) return null;
        var authority = server.AsSpan(prefix.Length);
        if (authority.EndsWith("/")) authority = authority[..^1];
        if (authority.IsEmpty || authority.ContainsAny("/\\@#?%") || authority.EndsWith(":")) return null;
        if (!Uri.TryCreate(server, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttps ||
            uri.Port <= 0 || uri.HostNameType is not (UriHostNameType.Dns or UriHostNameType.IPv4 or UriHostNameType.IPv6))
            return null;
        return uri;
    }

    private static string? TrafficPath(int id, string range, JsonElement ifaces)
    {
        var path = $"/api/metrics/device/{id}/interfaces?range={range}";
        if (ifaces.ValueKind == JsonValueKind.Undefined) return path;
        if (ifaces.ValueKind != JsonValueKind.Array || ifaces.GetArrayLength() is < 1 or > 8) return null;

        // The server splits on commas and trims each name after decoding the query.
        var names = new List<string>();
        foreach (var item in ifaces.EnumerateArray())
        {
            var name = Text(item);
            if (name is null || name.Length is < 1 or > 128 || name.Contains(',') || name.Any(char.IsControl) ||
                char.IsWhiteSpace(name[0]) || char.IsWhiteSpace(name[^1]) || name[0] == '\uFEFF' || name[^1] == '\uFEFF')
                return null;
            names.Add(name);
        }
        return path + "&ifaces=" + Uri.EscapeDataString(string.Join(',', names));
    }

    private static string? ReadPath(string? resource, JsonElement message) => resource switch
    {
        "devices" => "/api/devices",
        "clients" => "/api/clients?active=true&limit=500",
        "events" => "/api/events?limit=50&counts=0",
        "backups" => "/api/backups?limit=50&offset=0",
        "resources" => "/api/metrics/resources/latest",
        "topology" => "/api/topology",
        "traffic" when Field(message, "deviceId") is { ValueKind: JsonValueKind.Number } number &&
                       number.TryGetInt32(out int id) && id > 0 &&
                       Text(message, "range") is ("1h" or "6h" or "24h" or "7d") and var range =>
            TrafficPath(id, range, Field(message, "ifaces")),
        _ => null
    };

    private object SetAutoLogin(JsonElement msg)
    {
        var server = Origin(Text(msg, "server"));
        var username = Text(msg, "username");
        var fingerprint = Text(msg, "certificate");
        var enabled = Field(msg, "autoLogin").ValueKind;
        if (server is null || string.IsNullOrWhiteSpace(username) ||
            enabled is not (JsonValueKind.True or JsonValueKind.False) ||
            (Field(msg, "certificate").ValueKind != JsonValueKind.Undefined && fingerprint is null) ||
            Field(msg, "password").ValueKind != JsonValueKind.Undefined)
            return Error("credentials_unavailable");

        if (!store.TrySetAutoLogin(server.GetLeftPart(UriPartial.Authority), fingerprint, username,
                enabled == JsonValueKind.True, out bool matched))
            return Error("storage");
        if (!matched) return Error("credentials_unavailable");
        // A pending login must not overwrite the newer local preference when its reply arrives.
        EndSignIn();
        return Reply(200);
    }

    private Task<object> LoginAsync(JsonElement msg)
    {
        var useSaved = Field(msg, "useSavedCredentials").ValueKind;
        var remember = Field(msg, "rememberCredentials").ValueKind;
        var autoLogin = Field(msg, "autoLogin").ValueKind;
        var automatic = Field(msg, "automatic").ValueKind;
        var server = Origin(Text(msg, "server"));
        var username = Text(msg, "username");
        if ((autoLogin == JsonValueKind.True && remember != JsonValueKind.True) ||
            (automatic == JsonValueKind.True && (autoLogin != JsonValueKind.True || useSaved != JsonValueKind.True)))
            return Task.FromResult(Error("credentials_unavailable"));
        if (useSaved == JsonValueKind.True && (remember != JsonValueKind.True ||
            Field(msg, "password").ValueKind != JsonValueKind.Undefined ||
            server is null || string.IsNullOrWhiteSpace(username)))
            return Task.FromResult(Error("credentials_unavailable"));
        if (server is null) return Task.FromResult(Error("invalid_server"));
        if (string.IsNullOrWhiteSpace(username) ||
            remember is not (JsonValueKind.Undefined or JsonValueKind.False or JsonValueKind.True) ||
            autoLogin is not (JsonValueKind.Undefined or JsonValueKind.False or JsonValueKind.True) ||
            automatic is not (JsonValueKind.Undefined or JsonValueKind.False or JsonValueKind.True) ||
            useSaved is not (JsonValueKind.Undefined or JsonValueKind.False or JsonValueKind.True))
            return Task.FromResult(Reply(400));

        LocalCertificate? certificate = null;
        if (Field(msg, "certificate").ValueKind != JsonValueKind.Undefined)
        {
            if (inspected == null || inspected.Server != server ||
                Text(msg, "certificate") != inspected.Fingerprint)
                return Task.FromResult(Error("invalid_certificate"));
            certificate = inspected;
        }
        else ForgetInspection();

        string origin = server.GetLeftPart(UriPartial.Authority);
        string? password;
        if (useSaved == JsonValueKind.True)
        {
            if (!store.TryGetPassword(origin, certificate?.Fingerprint, username, automatic == JsonValueKind.True, out password))
                return Task.FromResult(Error("storage"));
            if (password is null) return Task.FromResult(Error("credentials_unavailable"));
        }
        else
        {
            password = Text(msg, "password");
            if (string.IsNullOrEmpty(password)) return Task.FromResult(Reply(400));
        }

        var transport = certificate is null ? client : CreateClient(certificate.CreateHandler());
        EndSignIn();
        ReleaseLocal(current);
        current = new Connection(server, transport, certificate?.Fingerprint, username);
        if (remember == JsonValueKind.True)
            pendingProfile = ServerStore.Protect(origin, certificate?.Fingerprint, username, password,
                autoLogin == JsonValueKind.True);
        return SendAsync(current, "/api/auth/login", new { username, password });
    }

    public Task<object> HandleAsync(JsonElement msg)
    {
        // Copy only the expected fields before awaiting. The caller can dispose its JSON document.
        lock (gate)
        {
            if (disposed) return Task.FromResult(Error("unauthorized", 401));
            switch (Text(msg, "action"))
            {
                case "loadServer":
                    return Task.FromResult(store.TryLoad(out var profile) ? Reply(200, profile) : Error("storage"));

                case "setAutoLogin":
                    return Task.FromResult(SetAutoLogin(msg));

                case "forgetServer":
                    EndSignIn();
                    return Task.FromResult(store.TryForget() ? Reply(200) : Error("storage"));

                case "forgetCredentials":
                    // A late password/TOTP reply may still sign in, but cannot restore a forgotten secret.
                    ForgetPendingProfile();
                    return Task.FromResult(store.TryForgetCredentials() ? Reply(200) : Error("storage"));

                case "inspectCertificate":
                    ForgetInspection();
                    var origin = Origin(Text(msg, "server"));
                    return origin is null ? Task.FromResult(Error("invalid_server")) : InspectAsync(origin);

                case "forgetCertificate":
                    ForgetInspection();
                    return Task.FromResult(Reply(200));

                case "login":
                    return LoginAsync(msg);

                case "verify":
                    if (current?.Challenge is not string totp_token) return Task.FromResult(Reply(401));
                    if (clock.GetUtcNow() >= expiresAt)
                    {
                        EndSignIn();
                        return Task.FromResult(Reply(401));
                    }
                    var code = Text(msg, "code");
                    if (code is not { Length: 6 } || !code.All(char.IsAsciiDigit))
                        return Task.FromResult(Reply(400));
                    current = current with { Challenge = totp_token };
                    return SendAsync(current, "/api/auth/totp/verify", new { totp_token, code });

                case "cancel":
                    ForgetInspection();
                    EndSignIn();
                    return Task.FromResult(Reply(200));

                case "logout":
                    ForgetInspection();
                    EndSignIn();
                    var previous = current;
                    current = null;
                    if (previous?.Token is not null) return SendAsync(previous, "/api/auth/logout", logout: true);
                    ReleaseLocal(previous);
                    return Task.FromResult(Reply(200));

                case "read":
                    if (current?.Token is null) return Task.FromResult(Error("unauthorized", 401));
                    var resource = Text(msg, "resource");
                    var path = ReadPath(resource, msg);
                    return path is null ? Task.FromResult(Reply(400)) : SendAsync(current, path, resource: resource);

                default:
                    return Task.FromResult(Reply(400));
            }
        }
    }

    private async Task<object> SendAsync(Connection connection, string path, object? body = null,
        string? resource = null, bool logout = false)
    {
        using var request = new HttpRequestMessage(resource is null ? HttpMethod.Post : HttpMethod.Get,
            new Uri(connection.Server, path));
        byte[]? payload = null;
        if (body is not null)
        {
            payload = JsonSerializer.SerializeToUtf8Bytes(body);
            body = null;
            request.Content = new ByteArrayContent(payload);
            request.Content.Headers.ContentType = new MediaTypeHeaderValue("application/json") { CharSet = "utf-8" };
        }
        if (connection.Token is not null)
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", connection.Token);
        using var limit = logout ? new CancellationTokenSource(TimeSpan.FromSeconds(5)) : null;
        try
        {
            using var response = await connection.Client.SendAsync(request, limit?.Token ?? CancellationToken.None).ConfigureAwait(false);
            int status = (int)response.StatusCode;
            JsonElement data = default;
            if (response.IsSuccessStatusCode || status == 403)
            {
                // Leave room in the bridge's JSON nesting limit for the id/response/data envelope.
                var bytes = await response.Content.ReadAsByteArrayAsync().ConfigureAwait(false);
                try
                {
                    data = JsonElement.Parse(bytes, new JsonDocumentOptions { MaxDepth = 48, AllowDuplicateProperties = false });
                }
                catch (JsonException) when (status == 403) { /* Keep the status of an HTML proxy error. */ }
            }

            if (response.IsSuccessStatusCode && resource is not null &&
                (!ValidResource(resource, data) || HasCredentials(data))) return Error("invalid_response");
            lock (gate)
            {
                // A logout, cancellation or later sign-in invalidates every outstanding reply.
                if (!logout && !ReferenceEquals(current, connection)) return Error("invalid_response");
                if (status is >= 300 and < 400) return Error("redirect", status);
                if (status == 401 && resource is not null)
                {
                    current = null;
                    ReleaseLocal(connection);
                    return Error("unauthorized", 401);
                }
                if (status == 403 && Text(data, "code") == "password_change_required")
                    return Reply(403, new { code = "password_change_required" });
                if (!response.IsSuccessStatusCode) return Reply(status);
                if (logout) return data.ValueKind == JsonValueKind.Object ? Reply(status) : Error("invalid_response");
                return resource is null ? AcceptLogin(connection, data) : Reply(status, data);
            }
        }
        catch (OperationCanceledException) { return Error("timeout"); }
        catch (HttpRequestException ex) when (ex.HttpRequestError == HttpRequestError.SecureConnectionError ||
                                               ex.InnerException is AuthenticationException) {
            return Error(connection.Client == client ? "tls" : "certificate_changed");
        }
        catch (HttpRequestException ex) when (ex.HttpRequestError is HttpRequestError.ConfigurationLimitExceeded
                                                 or HttpRequestError.InvalidResponse) { return Error("invalid_response"); }
        catch (HttpRequestException) { return Error("network"); }
        catch (JsonException) { return Error("invalid_response"); }
        finally
        {
            if (payload is not null) CryptographicOperations.ZeroMemory(payload);
            if (logout) ReleaseLocal(connection);
            else if (resource is null && connection.Challenge is null)
            {
                // Successful login and TOTP replace current. Discard a failed attempt's pending save.
                lock (gate) { if (ReferenceEquals(current, connection)) EndSignIn(); }
            }
        }
    }

    private static bool ValidToken(string? value) => value is { Length: > 0 and <= 8192 } &&
        value.All(c => char.IsAsciiLetterOrDigit(c) || "-._~+/=".Contains(c));

    private object AcceptLogin(Connection connection, JsonElement data)
    {
        var requiresTotp = Field(data, "requires_totp").ValueKind;
        if (requiresTotp == JsonValueKind.True)
        {
            var challenge = Text(data, "totp_token");
            if (connection.Challenge is not null || !ValidToken(challenge)) return Error("invalid_response");
            current = connection with { Challenge = challenge };
            // Same five-minute lifetime as the partial token in backend/src/routes/auth.ts.
            var duration = TimeSpan.FromMinutes(5);
            expiresAt = clock.GetUtcNow() + duration;
            expiry = clock.CreateTimer(_ =>
            {
                lock (gate) { if (ReferenceEquals(current?.Challenge, challenge)) EndSignIn(); }
            }, null, duration, Timeout.InfiniteTimeSpan);
            return Reply(200, new { requires_totp = true });
        }
        if (connection.Challenge is not null && clock.GetUtcNow() >= expiresAt)
        {
            EndSignIn();
            return Reply(401);
        }
        var token = Text(data, "token");
        var user = Field(data, "user");
        var username = Text(user, "username");
        var role = Text(user, "role");
        var change = Field(user, "must_change_password");
        if (requiresTotp is not (JsonValueKind.Undefined or JsonValueKind.False) ||
            !ValidToken(token) || username != connection.LoginName ||
            role is not ("admin" or "operator" or "viewer") ||
            change.ValueKind is not (JsonValueKind.True or JsonValueKind.False)) return Error("invalid_response");
        ForgetInspection();
        current = connection with { Token = token, Challenge = null, LoginName = null };
        var identity = new { username, role, must_change_password = change.GetBoolean() };
        var server = connection.Server.GetLeftPart(UriPartial.Authority);
        try
        {
            if (!identity.must_change_password &&
                !store.TrySave(pendingProfile ?? ServerStore.Protect(server, connection.Fingerprint)))
                return Reply(200, new { user = identity, server, saveFailed = true });
            return Reply(200, new { user = identity, server });
        }
        finally { EndSignIn(); }
    }

    // A misrouted auth payload must not be forwarded through a read endpoint.
    private static bool HasCredentials(JsonElement data)
    {
        if (data.ValueKind == JsonValueKind.Array)
        {
            foreach (var row in data.EnumerateArray())
                if (HasCredentials(row)) return true;
        }
        if (data.ValueKind == JsonValueKind.Object)
        {
            foreach (var field in data.EnumerateObject())
                if (field.NameEquals("token") || field.NameEquals("totp_token") || field.NameEquals("password") ||
                    HasCredentials(field.Value)) return true;
        }
        return false;
    }

    private static bool ValidResource(string resource, JsonElement data) => resource switch
    {
        "devices" or "backups" => data.ValueKind == JsonValueKind.Array,
        "clients" or "events" => Field(data, resource).ValueKind == JsonValueKind.Array,
        "resources" => Field(data, "devices").ValueKind == JsonValueKind.Object,
        "topology" => Field(data, "devices").ValueKind == JsonValueKind.Array && Field(data, "links").ValueKind == JsonValueKind.Array,
        "traffic" => Field(data, "interfaces").ValueKind == JsonValueKind.Array,
        _ => false
    };

    public void Dispose()
    {
        lock (gate)
        {
            ForgetInspection();
            EndSignIn();
            ReleaseLocal(current);
            current = null;
            disposed = true;
        }
        client.Dispose();
    }
}
