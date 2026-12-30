using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace ControlCenter;

/// <summary>One DPAPI-protected profile. Never serialize this private object into a WebView response.</summary>
internal sealed class ServerStore(string directory)
{
    // Omit optional fields for compatibility with older server and credential profiles.
    private sealed class Profile
    {
        public required string server { get; init; }
        public string? fingerprint { get; init; }
        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public string? username { get; init; }
        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public string? password { get; init; }
        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingDefault)]
        public bool autoLogin { get; init; }
    }

    private const int MaxSize = 16384;
    private static readonly JsonSerializerOptions Options = new()
    {
        AllowDuplicateProperties = false,
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow
    };

    internal static string AppDirectory
    {
        get
        {
            var local = Environment.GetEnvironmentVariable("LOCALAPPDATA");
            if (string.IsNullOrEmpty(local) || !Path.IsPathFullyQualified(local))
                local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            return Path.Combine(local, "MikroTik Control Center");
        }
    }

    private readonly string path = Path.Combine(directory, "server.dat");

    private static bool StorageFailure(Exception error) => error is IOException or UnauthorizedAccessException
        or CryptographicException or JsonException or System.Security.SecurityException;

    private bool TryRead(out Profile? profile)
    {
        profile = null;
        try
        {
            using var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete);
            if (file.Length is 0 or > MaxSize) return false;
            var bytes = new byte[file.Length];
            file.ReadExactly(bytes);
            var json = ProtectedData.Unprotect(bytes, null, DataProtectionScope.CurrentUser);
            Profile? saved;
            try { saved = JsonSerializer.Deserialize<Profile>(json, Options); }
            finally { CryptographicOperations.ZeroMemory(json); }
            if (saved is null || Session.Origin(saved.server) is not Uri origin ||
                saved.server != origin.GetLeftPart(UriPartial.Authority)) return false;
            if (saved.fingerprint is string pin && (pin.Length != 64 || !pin.All(char.IsAsciiHexDigitUpper)))
                return false;
            if ((saved.autoLogin || saved.username is not null || saved.password is not null) &&
                (string.IsNullOrWhiteSpace(saved.username) || string.IsNullOrEmpty(saved.password))) return false;
            profile = saved;
            return true;
        }
        catch (FileNotFoundException) { return true; }
        catch (DirectoryNotFoundException) { return true; }
        catch (Exception ex) when (StorageFailure(ex)) { return false; }
    }

    internal bool TryLoad(out object? result)
    {
        result = null;
        if (!TryRead(out var saved)) return false;
        if (saved is null) return true;
        if (saved.username is null) result = new { saved.server, saved.fingerprint };
        else if (saved.autoLogin) result = new { saved.server, saved.fingerprint, saved.username, hasCredentials = true, autoLogin = true };
        else result = new { saved.server, saved.fingerprint, saved.username, hasCredentials = true };
        return true;
    }

    internal bool TryGetPassword(string origin, string? fingerprint, string username, bool automatic, out string? password)
    {
        password = null;
        if (!TryRead(out var saved)) return false;
        if (saved?.server == origin && saved.fingerprint == fingerprint && saved.username == username &&
            (!automatic || saved.autoLogin))
            password = saved.password;
        return true;
    }

    internal bool TrySetAutoLogin(string origin, string? fingerprint, string username, bool enabled, out bool matched)
    {
        matched = false;
        if (!TryRead(out var saved)) return false;
        if (saved is null || saved.password is null || saved.server != origin ||
            saved.fingerprint != fingerprint || saved.username != username) return true;
        matched = true;
        return saved.autoLogin == enabled || TrySave(Protect(origin, fingerprint, username, saved.password, enabled));
    }

    internal bool TryForgetCredentials()
    {
        if (!TryRead(out var saved)) return false;
        return saved?.username is null || TrySave(Protect(saved.server, saved.fingerprint));
    }

    // Keep an opt-in password encrypted during TOTP. An empty result signals failure,
    // reported only if the login actually succeeds. No file is touched at this step.
    internal static byte[] Protect(string server, string? fingerprint, string? username = null,
        string? password = null, bool autoLogin = false)
    {
        var json = JsonSerializer.SerializeToUtf8Bytes(new Profile
        {
            server = server, fingerprint = fingerprint, username = username, password = password, autoLogin = autoLogin
        });
        try { return ProtectedData.Protect(json, null, DataProtectionScope.CurrentUser); }
        catch (Exception ex) when (StorageFailure(ex)) { return []; }
        finally { CryptographicOperations.ZeroMemory(json); }
    }

    internal bool TrySave(byte[] bytes)
    {
        if (bytes.Length is 0 or > MaxSize) return false;
        try
        {
            Directory.CreateDirectory(directory);
            // Same-directory replacement leaves the old profile intact if writing fails.
            var temp = Path.Combine(directory, Path.GetRandomFileName());
            var file = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None);
            try
            {
                using (file)
                {
                    file.Write(bytes);
                    file.Flush(flushToDisk: true);
                }
                File.Move(temp, path, overwrite: true);
            }
            catch
            {
                File.Delete(temp);
                throw;
            }
            return true;
        }
        catch (Exception ex) when (StorageFailure(ex)) { return false; }
    }

    internal bool TryForget()
    {
        try { File.Delete(path); return true; }
        catch (DirectoryNotFoundException) { return true; }
        catch (Exception ex) when (StorageFailure(ex)) { return false; }
    }
}
