using System.Runtime.InteropServices;

namespace ControlCenter;

internal interface ILoginKeychain
{
    byte[]? Metadata();
    (byte[] Metadata, byte[] Secret)? Read(bool interactive);
    bool Write(byte[] metadata, byte[] secret, bool allowCreate);
    void Delete();
}

// The same local generic-password item as the Swift client. The password only
// travels in kSecValueData. Reading the login form never requests that field.
internal sealed class LoginKeychain : ILoginKeychain
{
    private const string Security = "/System/Library/Frameworks/Security.framework/Security";
    private const string Core = "/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation";
    private const int NotFound = -25300;
    private static readonly Lazy<nint> SecurityLibrary = new(() => NativeLibrary.Load(Security));
    private static readonly Lazy<nint> CoreLibrary = new(() => NativeLibrary.Load(Core));

    [DllImport(Security)] private static extern int SecItemCopyMatching(nint query, out nint result);
    [DllImport(Security)] private static extern int SecItemAdd(nint attributes, nint result);
    [DllImport(Security)] private static extern int SecItemUpdate(nint query, nint attributes);
    [DllImport(Security)] private static extern int SecItemDelete(nint query);
    [DllImport(Core)] private static extern nint CFDictionaryCreateMutable(nint allocator, nint capacity,
        nint keyCallbacks, nint valueCallbacks);
    [DllImport(Core)] private static extern void CFDictionarySetValue(nint dictionary, nint key, nint value);
    [DllImport(Core)] private static extern nint CFDictionaryGetValue(nint dictionary, nint key);
    [DllImport(Core)] private static extern nint CFStringCreateWithCString(nint allocator,
        [MarshalAs(UnmanagedType.LPUTF8Str)] string text, uint encoding);
    [DllImport(Core)] private static extern nint CFDataCreate(nint allocator, byte[] bytes, nint count);
    [DllImport(Core)] private static extern nint CFDataGetLength(nint data);
    [DllImport(Core)] private static extern nint CFDataGetBytePtr(nint data);
    [DllImport(Core)] private static extern nuint CFGetTypeID(nint value);
    [DllImport(Core)] private static extern nuint CFDictionaryGetTypeID();
    [DllImport(Core)] private static extern nuint CFDataGetTypeID();
    [DllImport(Core)] private static extern void CFRelease(nint value);

    private static nint Require(nint value) => value != 0 ? value : throw new IOException();
    private static nint Constant(string name) => Require(Marshal.ReadIntPtr(NativeLibrary.GetExport(
        name.StartsWith("kSec", StringComparison.Ordinal) ? SecurityLibrary.Value : CoreLibrary.Value, name)));

    private static bool Found(int status) => status switch
    {
        0 => true,
        NotFound => false,
        _ => throw new IOException()
    };

    private sealed class Fields : IDisposable
    {
        // The callback structs are exported by value, unlike CFStringRef constants.
        internal nint Handle { get; } = Require(CFDictionaryCreateMutable(0, 0,
            NativeLibrary.GetExport(CoreLibrary.Value, "kCFTypeDictionaryKeyCallBacks"),
            NativeLibrary.GetExport(CoreLibrary.Value, "kCFTypeDictionaryValueCallBacks")));

        internal void Set(string key, string symbol) => CFDictionarySetValue(Handle, Constant(key), Constant(symbol));

        private void SetOwned(string key, nint value)
        {
            Require(value);
            try { CFDictionarySetValue(Handle, Constant(key), value); }
            finally { CFRelease(value); } // The dictionary retains its own reference.
        }

        private void Text(string key, string value) =>
            SetOwned(key, CFStringCreateWithCString(0, value, 0x08000100)); // kCFStringEncodingUTF8

        internal void Identify()
        {
            Set("kSecClass", "kSecClassGenericPassword");
            Text("kSecAttrService", "io.github.alexmen97.mikrotik-control-center.login");
            Text("kSecAttrAccount", "last-server");
            Set("kSecAttrSynchronizable", "kCFBooleanFalse");
        }

        internal void Credentials(byte[] metadata, byte[] secret)
        {
            Text("kSecAttrLabel", "MikroTik Control Center - Companion");
            SetOwned("kSecAttrGeneric", CFDataCreate(0, metadata, metadata.Length));
            SetOwned("kSecValueData", CFDataCreate(0, secret, secret.Length));
        }

        public void Dispose() => CFRelease(Handle);
    }

    private static byte[] CopyData(nint fields, string key)
    {
        var value = Require(CFDictionaryGetValue(fields, Constant(key)));
        if (CFGetTypeID(value) != CFDataGetTypeID()) throw new IOException();
        var length = CFDataGetLength(value);
        if (length is <= 0 or > ServerStore.MaxItemSize) throw new IOException();
        var bytes = new byte[(int)length];
        Marshal.Copy(Require(CFDataGetBytePtr(value)), bytes, 0, bytes.Length);
        return bytes;
    }

    private static (byte[] Metadata, byte[] Secret)? Find(bool readPassword, bool interactive)
    {
        using var query = new Fields();
        query.Identify();
        query.Set("kSecMatchLimit", "kSecMatchLimitOne");
        query.Set("kSecReturnAttributes", "kCFBooleanTrue");
        if (readPassword) query.Set("kSecReturnData", "kCFBooleanTrue");
        if (!interactive) query.Set("kSecUseAuthenticationUI", "kSecUseAuthenticationUIFail");
        if (!Found(SecItemCopyMatching(query.Handle, out var fields))) return null;
        Require(fields);
        try
        {
            if (CFGetTypeID(fields) != CFDictionaryGetTypeID()) throw new IOException();
            return (CopyData(fields, "kSecAttrGeneric"), readPassword ? CopyData(fields, "kSecValueData") : []);
        }
        finally { CFRelease(fields); }
    }

    public byte[]? Metadata() => Find(readPassword: false, interactive: false)?.Metadata;
    public (byte[] Metadata, byte[] Secret)? Read(bool interactive) => Find(readPassword: true, interactive);

    public bool Write(byte[] metadata, byte[] secret, bool allowCreate)
    {
        using var query = new Fields();
        query.Identify();
        using var values = new Fields();
        values.Credentials(metadata, secret);
        if (Found(SecItemUpdate(query.Handle, values.Handle))) return true;
        if (!allowCreate) return false;
        query.Credentials(metadata, secret);
        return Found(SecItemAdd(query.Handle, 0));
    }

    public void Delete()
    {
        using var query = new Fields();
        query.Identify();
        Found(SecItemDelete(query.Handle));
    }
}
