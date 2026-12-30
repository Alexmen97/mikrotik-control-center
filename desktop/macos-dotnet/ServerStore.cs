using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace ControlCenter;

/// <summary>Only the public destination goes into Application Support. All account data lives in Keychain.</summary>
internal sealed class ServerStore(string directory, ILoginKeychain keychain)
{
    internal ServerStore(string directory) : this(directory, new LoginKeychain()) { }

    internal static string AppDirectory => Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
        "Library", "Application Support", "io.github.alexmen97.mikrotik-control-center");

    private readonly string path = Path.Combine(directory, "server.json");
    private const int MaxFileSize = 4096;
    internal const int MaxItemSize = 16384;
    private static readonly JsonSerializerOptions Options = new()
    {
        AllowDuplicateProperties = false,
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private sealed record Destination(string server, string? fingerprint);
    // Older Swift items omit autoLogin. Only an explicit true enables it.
    private sealed record Identity(string server, string? fingerprint, string? username, bool autoLogin = false);
    private sealed class Login
    {
        public required Identity identity { get; init; }
        public string? password { get; init; }
    }

    private static bool StorageFailure(Exception error) => error is IOException or UnauthorizedAccessException
        or CryptographicException or JsonException or System.Security.SecurityException
        or DllNotFoundException or EntryPointNotFoundException or PlatformNotSupportedException;

    private static bool Valid(string server, string? pin) =>
        Session.Origin(server) is Uri origin && origin.GetLeftPart(UriPartial.Authority) == server &&
        (pin is null || (pin.Length == 64 && pin.All(char.IsAsciiHexDigitUpper)));

    private Destination? Profile()
    {
        try
        {
            if ((File.GetAttributes(path) & (FileAttributes.Directory | FileAttributes.ReparsePoint)) != 0)
                throw new IOException();
            using var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete);
            if (file.Length is 0 or > MaxFileSize) throw new IOException();
            var bytes = new byte[file.Length];
            file.ReadExactly(bytes);
            var saved = JsonSerializer.Deserialize<Destination>(bytes, Options);
            if (saved is null || !Valid(saved.server, saved.fingerprint)) throw new IOException();
            return saved;
        }
        catch (FileNotFoundException) { return null; }
        catch (DirectoryNotFoundException) { return null; }
    }

    private static Identity DecodeMetadata(byte[] bytes)
    {
        var id = JsonSerializer.Deserialize<Identity>(bytes, Options);
        if (id is null || !Valid(id.server, id.fingerprint) || string.IsNullOrWhiteSpace(id.username))
            throw new IOException();
        return id;
    }

    private Identity? Account(Destination saved)
    {
        if (keychain.Metadata() is not byte[] data) return null;
        var id = DecodeMetadata(data);
        return id.server == saved.server && id.fingerprint == saved.fingerprint ? id : null;
    }

    internal bool TryLoad(out object? result)
    {
        result = null;
        try
        {
            if (Profile() is not Destination saved) return true;
            var id = Account(saved);
            if (id is null) result = new { saved.server, saved.fingerprint };
            else if (id.autoLogin) result = new { saved.server, saved.fingerprint, id.username, hasCredentials = true, autoLogin = true };
            else result = new { saved.server, saved.fingerprint, id.username, hasCredentials = true };
            return true;
        }
        catch (Exception ex) when (StorageFailure(ex)) { return false; }
    }

    private Login? ReadLogin(string origin, string? pin, string username, bool automatic)
    {
        var saved = new Destination(origin, pin);
        if (Profile() != saved || Account(saved) is not Identity id || id.username != username ||
            (automatic && !id.autoLogin)) return null;
        if (keychain.Read(interactive: !automatic) is not { } item) return null;
        try
        {
            // Recheck the protected binding, including consent, after any Keychain prompt.
            if (DecodeMetadata(item.Metadata) != id || Profile() != saved) return null;
            var login = JsonSerializer.Deserialize<Login>(item.Secret, Options);
            return login?.identity == id && !string.IsNullOrEmpty(login.password) ? login : null;
        }
        finally { CryptographicOperations.ZeroMemory(item.Secret); }
    }

    internal bool TryGetPassword(string origin, string? fingerprint, string username, bool automatic, out string? password)
    {
        password = null;
        try
        {
            password = ReadLogin(origin, fingerprint, username, automatic)?.password;
            return true;
        }
        catch (Exception ex) when (StorageFailure(ex)) { return false; }
    }

    internal bool TrySetAutoLogin(string origin, string? fingerprint, string username, bool enabled, out bool matched)
    {
        matched = false;
        try
        {
            var login = ReadLogin(origin, fingerprint, username, automatic: false);
            if (login is null) return true;
            if (login.identity.autoLogin == enabled) { matched = true; return true; }
            var id = login.identity with { autoLogin = enabled };
            var bytes = JsonSerializer.SerializeToUtf8Bytes(new Login { identity = id, password = login.password }, Options);
            try
            {
                if (bytes.Length > MaxItemSize) return false;
                matched = keychain.Write(JsonSerializer.SerializeToUtf8Bytes(id, Options), bytes, allowCreate: false);
                return true;
            }
            finally { CryptographicOperations.ZeroMemory(bytes); }
        }
        catch (Exception ex) when (StorageFailure(ex)) { return false; }
    }

    internal bool TryForgetCredentials()
    {
        try { keychain.Delete(); return true; }
        catch (Exception ex) when (StorageFailure(ex)) { return false; }
    }

    // The shared session retains only a sealed, process-local buffer until final
    // authentication (including TOTP). No Keychain operation occurs at this stage.
    private const int NonceSize = 12, TagSize = 16, HeaderSize = NonceSize + TagSize;
    private static readonly byte[] ProcessKey = RandomNumberGenerator.GetBytes(32);

    internal static byte[] Protect(string server, string? fingerprint, string? username = null,
        string? password = null, bool autoLogin = false)
    {
        if (!Valid(server, fingerprint) ||
            ((username is not null || password is not null || autoLogin) &&
             (string.IsNullOrWhiteSpace(username) || string.IsNullOrEmpty(password)))) return [];
        var login = new Login { identity = new(server, fingerprint, username, autoLogin), password = password };
        var json = JsonSerializer.SerializeToUtf8Bytes(login, Options);
        try
        {
            if (json.Length > MaxItemSize) return [];
            var bytes = new byte[HeaderSize + json.Length];
            var nonce = bytes.AsSpan(0, NonceSize);
            RandomNumberGenerator.Fill(nonce);
            using var cipher = new AesGcm(ProcessKey, TagSize);
            cipher.Encrypt(nonce, json, bytes.AsSpan(HeaderSize), bytes.AsSpan(NonceSize, TagSize));
            return bytes;
        }
        catch (Exception ex) when (StorageFailure(ex)) { return []; }
        finally { CryptographicOperations.ZeroMemory(json); }
    }

    private void SaveDestination(Destination saved)
    {
        var bytes = JsonSerializer.SerializeToUtf8Bytes(saved, Options);
        if (bytes.Length > MaxFileSize) throw new IOException();
        var options = new FileStreamOptions { Mode = FileMode.CreateNew, Access = FileAccess.Write, Share = FileShare.None };
        if (OperatingSystem.IsWindows()) Directory.CreateDirectory(directory);
        else
        {
            const UnixFileMode owner = UnixFileMode.UserRead | UnixFileMode.UserWrite;
            Directory.CreateDirectory(directory, owner | UnixFileMode.UserExecute);
            options.UnixCreateMode = owner;
        }
        var temp = Path.Combine(directory, Path.GetRandomFileName());
        var file = new FileStream(temp, options);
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
    }

    internal bool TrySave(byte[] bytes)
    {
        if (bytes.Length is <= HeaderSize or > HeaderSize + MaxItemSize) return false;
        var json = new byte[bytes.Length - HeaderSize];
        try
        {
            using var cipher = new AesGcm(ProcessKey, TagSize);
            cipher.Decrypt(bytes.AsSpan(0, NonceSize), bytes.AsSpan(HeaderSize), bytes.AsSpan(NonceSize, TagSize), json);
            var login = JsonSerializer.Deserialize<Login>(json, Options);
            if (login?.identity is not Identity id || !Valid(id.server, id.fingerprint)) return false;
            if (id.username is null)
            {
                if (login.password is not null || id.autoLogin) return false;
                keychain.Delete();
            }
            else if (string.IsNullOrWhiteSpace(id.username) || string.IsNullOrEmpty(login.password)) return false;

            SaveDestination(new(id.server, id.fingerprint));
            return id.username is null ||
                keychain.Write(JsonSerializer.SerializeToUtf8Bytes(id, Options), json, allowCreate: true);
        }
        catch (Exception ex) when (StorageFailure(ex)) { return false; }
        finally { CryptographicOperations.ZeroMemory(json); }
    }

    internal bool TryForget()
    {
        var removed = TryForgetCredentials();
        try { File.Delete(path); return removed; }
        catch (DirectoryNotFoundException) { return removed; }
        catch (Exception ex) when (StorageFailure(ex)) { return false; }
    }
}
