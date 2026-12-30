using System.Text;
using System.Text.Json;
using ControlCenter;

const string server = "https://example.test:9443", account = "operatore", secret = "solo-nel-portachiavi";
var pin = new string('A', 64);
var directory = Path.Combine(AppContext.BaseDirectory, $"test-{Guid.NewGuid():N}");
var path = Path.Combine(directory, "server.json");
var keychain = new FakeKeychain();
var store = new ServerStore(directory, keychain);
var count = 0;

void Check(bool ok, string step)
{
    if (!ok) throw new Exception(step);
    count++;
}

bool Loaded(object? expected) => store.TryLoad(out var data) && JsonSerializer.Serialize(data) == JsonSerializer.Serialize(expected);
bool Read(string? expected, bool automatic = false, string? fingerprint = null) =>
    store.TryGetPassword(server, fingerprint, account, automatic, out var value) && value == expected;

try
{
    Check(Loaded(null) && keychain.Lookups == 0, "Empty profile");
    var pending = ServerStore.Protect(server, pin, account, secret, true);
    Check(pending.Length > 0 && pending.AsSpan().IndexOf(Encoding.UTF8.GetBytes(secret)) < 0 &&
          !Directory.Exists(directory) && keychain.Value is null, "Pending TOTP has no durable effects");
    var tampered = pending.ToArray();
    tampered[^1] ^= 1;
    Check(!store.TrySave(tampered) && !store.TrySave([]) && Loaded(null), "Reject damaged pending profile");
    Check(store.TrySave(pending), "Complete opt-in login");
    Check(File.ReadAllText(path) == JsonSerializer.Serialize(new { server, fingerprint = pin }) &&
          Directory.GetFileSystemEntries(directory).Length == 1, "Only public destination on disk");
    Check(keychain.LastWrite!.All(b => b == 0), "Clear serialized password after write");

    store = new ServerStore(directory, keychain);
    Check(Loaded(new { server, fingerprint = pin, username = account, hasCredentials = true, autoLogin = true }) &&
          keychain.Reads == 0, "Restart prefills from attributes only");
    Check(Read(null) && Read(null, fingerprint: new string('B', 64)) &&
          store.TryGetPassword(server + "0", pin, account, false, out var wrongPort) && wrongPort is null &&
          store.TryGetPassword(server, pin, "Operatore", false, out var wrongUser) && wrongUser is null &&
          keychain.Reads == 0, "Reject wrong pin, port, user before password access");
    Check(Read(secret, true, pin) && !keychain.Interactive && keychain.LastRead!.All(b => b == 0),
        "Consent permits a noninteractive read and temporary bytes are cleared");
    Check(store.TrySetAutoLogin(server, null, account, false, out var changed) && !changed, "Wrong pin on toggle");
    Check(store.TrySetAutoLogin(server, pin, account, false, out changed) && changed, "Disable automatic sign-in");
    int reads = keychain.Reads;
    Check(Read(null, true, pin) && keychain.Reads == reads, "Disabled preference denies automatic read");
    Check(Read(secret, false, pin) && keychain.Interactive, "Explicit login can request Keychain access");

    var original = keychain.Attributes;
    keychain.Attributes = JsonSerializer.SerializeToUtf8Bytes(new { server, fingerprint = pin, username = account, autoLogin = true });
    Check(Read(null, true, pin), "Keychain attributes alone cannot grant consent");
    keychain.Attributes = original;
    keychain.DropBeforeWrite = true;
    Check(store.TrySetAutoLogin(server, pin, account, true, out changed) && !changed && keychain.Value is null,
        "Preference cannot re-create a forgotten secret");
    Check(store.TryForgetCredentials() && Loaded(new { server, fingerprint = pin }), "Credentials removal preserves destination");

    Check(store.TrySave(ServerStore.Protect(server, null)), "Standard HTTPS");
    var legacy = new { server, username = account };
    keychain.Attributes = JsonSerializer.SerializeToUtf8Bytes(legacy);
    keychain.Value = JsonSerializer.SerializeToUtf8Bytes(new { identity = legacy, password = secret });
    Check(Loaded(new { server, fingerprint = (string?)null, username = account, hasCredentials = true }) &&
          Read(null, true) && Read(secret), "Legacy Swift item requires manual sign-in");
    Check(store.TrySetAutoLogin(server, null, account, true, out changed) && changed && Read(secret, true),
        "Opt in on legacy item");
    Check(store.TrySave(ServerStore.Protect(server, null)) && keychain.Value is null &&
          Loaded(new { server, fingerprint = (string?)null }), "Sign-in without consent clears prior password");

    Check(ServerStore.Protect("http://example.test", null).Length == 0 &&
          ServerStore.Protect(server, "BAD").Length == 0 &&
          ServerStore.Protect(server, null, autoLogin: true).Length == 0 &&
          ServerStore.Protect(server, null, account, "").Length == 0, "Invalid profile refused");
    keychain.Fail = true;
    Check(!store.TrySave(pending) && !store.TryLoad(out _) && !store.TryForgetCredentials(), "Keychain errors propagate");
    keychain.Fail = false;
    Check(store.TrySave(pending), "Recovery after failure");
    File.WriteAllText(path, JsonSerializer.Serialize(new { server = "https://elsewhere.test", fingerprint = pin }));
    Check(Loaded(new { server = "https://elsewhere.test", fingerprint = pin }) && Read(null, true, pin),
        "Different destination ignores the old account");
    foreach (var bad in new[]
    {
        "{}", "null", """{"server":"http://example.test"}""",
        """{"server":"https://example.test","password":"bad"}""",
        """{"server":"https://example.test","server":"https://elsewhere.test"}""",
        """{"server":"https://example.test","fingerprint":"bad"}""", new string(' ', 4097)
    })
    {
        File.WriteAllText(path, bad);
        Check(!store.TryLoad(out _) && !store.TryGetPassword(server, pin, account, false, out _),
            "Malformed public data refuses login");
    }
    Check(store.TryForget() && store.TryForget() && !File.Exists(path) && keychain.Value is null && Loaded(null),
        "Forget server clears both stores even with malformed data");
    Console.WriteLine($"Passed {count} macOS profile checks using a fake Keychain.");
}
finally
{
    if (Directory.Exists(directory))
    {
        File.Delete(path);
        Directory.Delete(directory);
    }
}

sealed class FakeKeychain : ILoginKeychain
{
    public byte[]? Attributes, Value, LastRead, LastWrite;
    public int Reads, Lookups;
    public bool Interactive, DropBeforeWrite, Fail;

    public byte[]? Metadata()
    {
        if (Fail) throw new IOException();
        Lookups++;
        return Attributes?.ToArray();
    }

    public (byte[] Metadata, byte[] Secret)? Read(bool interactive)
    {
        if (Fail) throw new IOException();
        Reads++;
        Interactive = interactive;
        if (Attributes is null || Value is null) return null;
        LastRead = Value.ToArray();
        return (Attributes.ToArray(), LastRead);
    }

    public bool Write(byte[] metadata, byte[] secret, bool allowCreate)
    {
        if (Fail) throw new IOException();
        if (DropBeforeWrite) { Delete(); DropBeforeWrite = false; }
        if (!allowCreate && Value is null) return false;
        Attributes = metadata.ToArray();
        Value = secret.ToArray();
        LastWrite = secret;
        return true;
    }

    public void Delete()
    {
        if (Fail) throw new IOException();
        Attributes = Value = null;
    }
}
