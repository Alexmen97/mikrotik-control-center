using System.Runtime.InteropServices;

namespace ControlCenter;

// 64-bit AppKit / WebKit bindings. Each objc_msgSend call has a fixed signature:
// in particular, arm64 passes CGRect and CGSize as homogeneous floating-point
// aggregates. No method used here returns a struct requiring objc_msgSend_stret.
internal static unsafe class Cocoa
{
    const string ObjC = "/usr/lib/libobjc.A.dylib";
    const string SystemLib = "/usr/lib/libSystem.B.dylib";
    const string Dispatch = "/usr/lib/system/libdispatch.dylib";
    static readonly nint Send = NativeLibrary.GetExport(NativeLibrary.Load(ObjC), "objc_msgSend");
    static readonly nint MainQueue = NativeLibrary.GetExport(NativeLibrary.Load(Dispatch), "_dispatch_main_q");

    [StructLayout(LayoutKind.Sequential)]
    internal readonly struct Rect(double x, double y, double width, double height)
    {
        public readonly double X = x, Y = y, Width = width, Height = height;
    }

    [StructLayout(LayoutKind.Sequential)]
    readonly struct Size(double width, double height)
    {
        public readonly double Width = width, Height = height;
    }

    [DllImport(ObjC, EntryPoint = "objc_getClass")]
    static extern nint GetClass(string name);
    [DllImport(ObjC, EntryPoint = "sel_registerName")]
    internal static extern nint Sel(string name);
    [DllImport(ObjC, EntryPoint = "objc_allocateClassPair")]
    static extern nint AllocateClass(nint superclass, string name, nuint extraBytes);
    [DllImport(ObjC, EntryPoint = "objc_getProtocol")]
    static extern nint Protocol(string name);
    [DllImport(ObjC, EntryPoint = "class_addProtocol")]
    static extern byte AddProtocol(nint cls, nint protocol);
    [DllImport(ObjC, EntryPoint = "class_addMethod")]
    static extern byte AddMethod(nint cls, nint name, nint imp, string encoding);
    [DllImport(ObjC, EntryPoint = "objc_registerClassPair")]
    internal static extern void Register(nint cls);
    [DllImport(ObjC, EntryPoint = "objc_autoreleasePoolPush")]
    internal static extern nint PushPool();
    [DllImport(ObjC, EntryPoint = "objc_autoreleasePoolPop")]
    internal static extern void PopPool(nint pool);
    [DllImport(SystemLib, EntryPoint = "_Block_copy")]
    internal static extern nint CopyBlock(nint block);
    [DllImport(SystemLib, EntryPoint = "_Block_release")]
    internal static extern void ReleaseBlock(nint block);
    [DllImport(Dispatch, EntryPoint = "dispatch_async_f")]
    static extern void DispatchAsync(nint queue, nint context, delegate* unmanaged[Cdecl]<nint, void> work);

    internal static void OnMain(nint context, delegate* unmanaged[Cdecl]<nint, void> work) =>
        DispatchAsync(MainQueue, context, work);

    internal static nint Class(string name)
    {
        var cls = GetClass(name);
        return cls != 0 ? cls : throw new InvalidOperationException(name);
    }

    internal static nint Subclass(string superclass, string name, params string[] protocols)
    {
        var cls = AllocateClass(Class(superclass), name, 0);
        if (cls == 0) throw new InvalidOperationException(name);
        foreach (var protocol in protocols) {
            // A protocol used only in an Objective-C header need not have
            // runtime metadata. Delegate dispatch uses the selectors below.
            var handle = Protocol(protocol);
            if (handle != 0) AddProtocol(cls, handle);
        }
        return cls;
    }

    internal static void Method(nint cls, string name, nint implementation, string encoding)
    {
        if (AddMethod(cls, Sel(name), implementation, encoding) == 0) throw new InvalidOperationException(name);
    }

    internal static nint Get(nint obj, string name) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, nint>)Send)(obj, Sel(name));
    internal static nint Get(nint obj, string name, nint arg) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, nint, nint>)Send)(obj, Sel(name), arg);
    internal static nint Get(nint obj, string name, nint a, nint b, nint c) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, nint, nint, nint, nint>)Send)(obj, Sel(name), a, b, c);
    internal static bool Bool(nint obj, string name) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, byte>)Send)(obj, Sel(name)) != 0;
    internal static bool Bool(nint obj, string name, nint arg) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, nint, byte>)Send)(obj, Sel(name), arg) != 0;
    internal static void Call(nint obj, string name) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, void>)Send)(obj, Sel(name));
    internal static void Call(nint obj, string name, nint arg) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, nint, void>)Send)(obj, Sel(name), arg);
    internal static void Call(nint obj, string name, nint a, nint b) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, nint, nint, void>)Send)(obj, Sel(name), a, b);
    internal static void Call(nint obj, string name, nint a, nint b, nint c) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, nint, nint, nint, void>)Send)(obj, Sel(name), a, b, c);
    internal static void SetBool(nint obj, string name, bool value) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, byte, void>)Send)(obj, Sel(name), (byte)(value ? 1 : 0));
    internal static void Minimum(nint window, double width, double height) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, Size, void>)Send)(window, Sel("setMinSize:"), new(width, height));
    internal static bool SetRegularActivation(nint application) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, nint, byte>)Send)(application, Sel("setActivationPolicy:"), 0) != 0;

    internal static nint Alloc(string name) => Get(Class(name), "alloc");
    internal static nint View(nint cls, Rect frame) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, Rect, nint>)Send)(Get(cls, "alloc"), Sel("initWithFrame:"), frame);
    internal static nint WebView(Rect frame, nint config) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, Rect, nint, nint>)Send)(
            Alloc("WKWebView"), Sel("initWithFrame:configuration:"), frame, config);
    internal static nint Window(Rect rect, nuint style) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, Rect, nuint, nuint, byte, nint>)Send)(
            Alloc("NSWindow"), Sel("initWithContentRect:styleMask:backing:defer:"), rect, style, 2, 0);
    internal static nint UserScript(string script) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, nint, nint, byte, nint>)Send)(
            Alloc("WKUserScript"), Sel("initWithSource:injectionTime:forMainFrameOnly:"), Str(script), 0, 1);
    internal static nint LoadFile(nint web, nint index, nint directory) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, nint, nint, nint>)Send)(
            web, Sel("loadFileURL:allowingReadAccessToURL:"), index, directory);

    internal static nint Str(string text)
    {
        fixed (char* ptr = text) {
            return ((delegate* unmanaged[Cdecl]<nint, nint, char*, nuint, nint>)Send)(
                Class("NSString"), Sel("stringWithCharacters:length:"), ptr, (nuint)text.Length);
        }
    }

    internal static bool IsString(nint value, string text) =>
        Bool(value, "isKindOfClass:", Class("NSString")) && Bool(value, "isEqualToString:", Str(text));

    internal static byte[]? Encode(nint body)
    {
        var json = Class("NSJSONSerialization");
        if (!Bool(json, "isValidJSONObject:", body)) return null;
        var data = Get(json, "dataWithJSONObject:options:error:", body, 0, 0);
        if (data == 0) return null;
        var bytes = new byte[checked((int)Get(data, "length"))];
        Marshal.Copy(Get(data, "bytes"), bytes, 0, bytes.Length);
        return bytes;
    }

    internal static nint Decode(byte[] json)
    {
        fixed (byte* ptr = json) {
            var data = ((delegate* unmanaged[Cdecl]<nint, nint, byte*, nuint, nint>)Send)(
                Class("NSData"), Sel("dataWithBytes:length:"), ptr, (nuint)json.Length);
            return Get(Class("NSJSONSerialization"), "JSONObjectWithData:options:error:", data, 0, 0);
        }
    }

    // Apple's 64-bit Block ABI starts with isa, flags, reserved, invoke.
    // WebKit owns incoming blocks until return. Retain asynchronous replies with _Block_copy.
    [StructLayout(LayoutKind.Sequential)]
    struct Block
    {
        public nint Isa;
        public int Flags, Reserved;
        public nint Invoke;
    }

    internal static void Decide(nint block, bool allow) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, void>)((Block*)block)->Invoke)(block, allow ? 1 : 0);
    internal static void Respond(nint block, nint value, nint error) =>
        ((delegate* unmanaged[Cdecl]<nint, nint, nint, void>)((Block*)block)->Invoke)(block, value, error);
}
