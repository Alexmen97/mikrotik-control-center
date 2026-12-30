using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text.Json;
using System.Threading.Channels;
using static ControlCenter.Cocoa;

namespace ControlCenter;

internal static class Program
{
    const string Title = "MikroTik Control Center - Companion";
    const string ThemeKey = "theme";
    const string LanguageKey = "language";
    static readonly byte[] Ok = """{"status":200,"data":null}"""u8.ToArray();
    static readonly byte[] Invalid = """{"status":400,"data":null}"""u8.ToArray();
    static readonly byte[] Failed = """{"status":0,"data":null,"error":"invalid_response"}"""u8.ToArray();

    // The delegate, window and index URL have a +1 retain for the process
    // lifetime. Both NSApplication and WKWebView have weak delegate properties.
    static nint app, appDelegate, window, web, controller, index;
    static bool smokeTest;
    static string theme = "system", language = "it";
    static Session? session;
    static int ending;
    readonly record struct Message(nint Block, byte[] Bytes);
    static readonly Channel<Message> Requests = Channel.CreateUnbounded<Message>(
        new UnboundedChannelOptions { SingleWriter = true, SingleReader = true });

    static int Main(string[] args)
    {
        if (!OperatingSystem.IsMacOSVersionAtLeast(13)) return 1;
        smokeTest = args.Contains("--smoke-test", StringComparer.Ordinal);
        if (smokeTest) _ = Task.Delay(TimeSpan.FromSeconds(30)).ContinueWith(_ => Environment.Exit(2));
        try {
            NativeLibrary.Load("/System/Library/Frameworks/AppKit.framework/AppKit");
            NativeLibrary.Load("/System/Library/Frameworks/WebKit.framework/WebKit");
            var pool = PushPool();
            try {
                app = Get(Class("NSApplication"), "sharedApplication");
                SetRegularActivation(app);
                appDelegate = CreateDelegate();
                Call(app, "setDelegate:", appDelegate);
                if (!smokeTest) session = new Session();
                _ = Task.Run(ProcessRequests);
                Call(app, "run");
                return 0;
            } finally {
                Shutdown();
                PopPool(pool);
            }
        } catch {
            Console.Error.WriteLine(Text("Impossibile inizializzare " + Title + ".", "Could not initialize " + Title + "."));
            return 1;
        }
    }

    static unsafe nint CreateDelegate()
    {
        var cls = Subclass("NSObject", "MCCAppDelegate", "NSApplicationDelegate",
                           "WKNavigationDelegate", "WKScriptMessageHandlerWithReply");
        Method(cls, "applicationDidFinishLaunching:",
            (nint)(delegate* unmanaged[Cdecl]<nint, nint, nint, void>)&Launch, "v@:@");
        Method(cls, "applicationWillTerminate:",
            (nint)(delegate* unmanaged[Cdecl]<nint, nint, nint, void>)&Terminate, "v@:@");
        Method(cls, "showDesktopAbout:",
            (nint)(delegate* unmanaged[Cdecl]<nint, nint, nint, void>)&About, "v@:@");
        string boolean = RuntimeInformation.ProcessArchitecture == Architecture.Arm64 ? "B" : "c";
        Method(cls, "applicationShouldHandleReopen:hasVisibleWindows:",
            (nint)(delegate* unmanaged[Cdecl]<nint, nint, nint, byte, byte>)&Reopen, boolean + "@:@" + boolean);
        Method(cls, "webView:decidePolicyForNavigationAction:decisionHandler:",
            (nint)(delegate* unmanaged[Cdecl]<nint, nint, nint, nint, nint, void>)&Navigation, "v@:@@@?");
        Method(cls, "userContentController:didReceiveScriptMessage:replyHandler:",
            (nint)(delegate* unmanaged[Cdecl]<nint, nint, nint, nint, nint, void>)&Receive, "v@:@@@?");
        Register(cls);
        return Get(cls, "new");
    }

    [UnmanagedCallersOnly(CallConvs = [typeof(CallConvCdecl)])]
    static void Launch(nint self, nint cmd, nint notification)
    {
        try {
            if (!smokeTest) {
                var defaults = Defaults();
                theme = Theme(Get(defaults, "stringForKey:", Str(ThemeKey))) ?? "system";
                language = Language(Get(defaults, "stringForKey:", Str(LanguageKey))) ?? "it";
            }
            CreateMenus();
            CreateWindow();
        } catch {
            if (!smokeTest) {
                try {
                    var alert = Get(Class("NSAlert"), "new");
                    Call(alert, "setMessageText:", Str(Text("Impossibile avviare " + Title, "Could not start " + Title)));
                    Call(alert, "setInformativeText:", Str(Text("Verifica che il pacchetto dell’app sia completo.",
                                                               "Check that the application bundle is complete.")));
                    Get(alert, "runModal");
                } catch { }
            }
            Environment.Exit(1);
        }
    }

    static void Shutdown()
    {
        if (Interlocked.Exchange(ref ending, 1) != 0) return;
        Requests.Writer.TryComplete();
        session?.Dispose();
    }

    [UnmanagedCallersOnly(CallConvs = [typeof(CallConvCdecl)])]
    static void Terminate(nint self, nint cmd, nint notification)
    {
        try { Shutdown(); } catch { }
    }

    [UnmanagedCallersOnly(CallConvs = [typeof(CallConvCdecl)])]
    static byte Reopen(nint self, nint cmd, nint sender, byte visible)
    {
        try { Call(window, "makeKeyAndOrderFront:", 0); } catch { }
        return 1;
    }

    [UnmanagedCallersOnly(CallConvs = [typeof(CallConvCdecl)])]
    static void Drag(nint self, nint cmd, nint mouseEvent)
    {
        try { Call(window, "performWindowDragWithEvent:", mouseEvent); } catch { }
    }

    static unsafe void CreateWindow()
    {
        var bundle = Get(Class("NSBundle"), "mainBundle");
        var file = Get(bundle, "URLForResource:withExtension:subdirectory:", Str("index"), Str("html"), Str("ui"));
        index = Get(Get(file, "absoluteURL"), "retain");
        if (index == 0) throw new InvalidOperationException();
        var frame = new Rect(0, 0, 1280, 820);
        const nuint style = 1 | 2 | 4 | 8 | (1 << 15); // titled, closable, miniaturizable, resizable, full-size
        window = Window(frame, style);
        Call(window, "setTitle:", Str(Title));
        Call(window, "setTitleVisibility:", 1);
        SetBool(window, "setTitlebarAppearsTransparent:", true);
        SetBool(window, "setReleasedWhenClosed:", false);
        Minimum(window, 960, 660);
        Call(window, "center");

        var config = Get(Class("WKWebViewConfiguration"), "new");
        Call(config, "setWebsiteDataStore:", Get(Class("WKWebsiteDataStore"), "nonPersistentDataStore"));
        controller = Get(config, "userContentController");
        Call(controller, "addScriptMessageHandlerWithReply:contentWorld:name:",
            appDelegate, Get(Class("WKContentWorld"), "pageWorld"), Str("mcc"));
        InstallBootstrap();

        var container = View(Class("NSView"), frame);
        web = WebView(frame, config);
        Call(config, "release");
        Call(web, "setAutoresizingMask:", 2 | 16); // width and height
        Call(web, "setNavigationDelegate:", appDelegate);
        Call(container, "addSubview:", web);
        Call(web, "release");
        var dragClass = Subclass("NSView", "MCCDragArea");
        Method(dragClass, "mouseDown:", (nint)(delegate* unmanaged[Cdecl]<nint, nint, nint, void>)&Drag, "v@:@");
        Register(dragClass);
        var drag = View(dragClass, new Rect(0, 820 - 48, 86, 48));
        Call(drag, "setAutoresizingMask:", 4 | 8); // max X and min Y margins
        Call(container, "addSubview:", drag);
        Call(drag, "release");
        Call(window, "setContentView:", container);
        Call(container, "release");
        if (LoadFile(web, index, Get(index, "URLByDeletingLastPathComponent")) == 0)
            throw new InvalidOperationException();
        Call(window, "makeKeyAndOrderFront:", 0);
        Bool(window, "makeFirstResponder:", web);
        SetBool(app, "activateIgnoringOtherApps:", true);
    }

    [UnmanagedCallersOnly(CallConvs = [typeof(CallConvCdecl)])]
    static void About(nint self, nint cmd, nint sender)
    {
        try {
            var bundle = Get(Class("NSBundle"), "mainBundle");
            var number = Get(bundle, "objectForInfoDictionaryKey:", Str("CFBundleShortVersionString"));
            var version = Get(Get(Str("v"), "stringByAppendingString:", number), "stringByAppendingString:", Str(" BETA"));
            var options = Get(Class("NSMutableDictionary"), "dictionary");
            Call(options, "setObject:forKey:", version, Str("ApplicationVersion"));
            Call(options, "setObject:forKey:", Str(""), Str("Version"));
            Call(app, "orderFrontStandardAboutPanelWithOptions:", options);
        } catch { }
    }

    static void CreateMenus()
    {
        var bar = Get(Class("NSMenu"), "new");
        nint Menu(string title)
        {
            var item = Get(bar, "addItemWithTitle:action:keyEquivalent:", Str(title), 0, Str(""));
            var menu = Get(Alloc("NSMenu"), "initWithTitle:", Str(title));
            Call(item, "setSubmenu:", menu);
            Call(menu, "release");
            return menu;
        }
        static void Item(nint menu, string title, string action, string key) =>
            Get(menu, "addItemWithTitle:action:keyEquivalent:", Str(title), Sel(action), Str(key));
        static void Separator(nint menu) => Call(menu, "addItem:", Get(Class("NSMenuItem"), "separatorItem"));

        var application = Menu(Title);
        var about = Get(application, "addItemWithTitle:action:keyEquivalent:",
            Str(Text("Informazioni su ", "About ") + Title), Sel("showDesktopAbout:"), Str(""));
        Call(about, "setTarget:", appDelegate);
        Separator(application);
        Item(application, Text("Nascondi", "Hide"), "hide:", "h");
        Item(application, Text("Esci", "Quit"), "terminate:", "q");
        var edit = Menu(Text("Modifica", "Edit"));
        Item(edit, Text("Annulla", "Undo"), "undo:", "z");
        Item(edit, Text("Ripristina", "Redo"), "redo:", "Z");
        Separator(edit);
        Item(edit, Text("Taglia", "Cut"), "cut:", "x");
        Item(edit, Text("Copia", "Copy"), "copy:", "c");
        Item(edit, Text("Incolla", "Paste"), "paste:", "v");
        Item(edit, Text("Seleziona tutto", "Select All"), "selectAll:", "a");
        var windows = Menu(Text("Finestra", "Window"));
        Item(windows, Text("Contrai", "Minimize"), "performMiniaturize:", "m");
        Item(windows, Text("Ridimensiona", "Zoom"), "performZoom:", "");
        Item(windows, Text("Chiudi", "Close"), "performClose:", "w");
        Call(app, "setMainMenu:", bar);
        Call(app, "setWindowsMenu:", windows);
        Call(bar, "release");
    }

    static nint Defaults() => Get(Class("NSUserDefaults"), "standardUserDefaults");
    static string Text(string it, string en) => language == "en" ? en : it;
    static string? Language(nint value) => IsString(value, "it") ? "it" : IsString(value, "en") ? "en" : null;
    static string? Theme(nint value) => IsString(value, "system") ? "system" :
        IsString(value, "light") ? "light" : IsString(value, "dark") ? "dark" : null;

    static void InstallBootstrap()
    {
        // Only allowlisted literals returned by Theme and Language enter this source.
        var source = $"window.__mccTheme='{theme}';window.__mccLanguage='{language}';";
        if (smokeTest) source += """
            window.addEventListener('load', async () => {
              const mcc = window.webkit.messageHandlers.mcc;
              const reply = await mcc.postMessage({action: 'smokeEcho'});
              for (let i = 0; i < 80 && document.querySelector('#server:disabled'); i++)
                await new Promise(resolve => setTimeout(resolve, 25));
              if (reply?.status === 200 && reply.data === 'echo' &&
                  document.documentElement.classList.contains('native') &&
                  window.__mccLanguage === 'it' && document.documentElement.lang === 'it' &&
                  document.documentElement.dataset.themeMode === 'system' &&
                  document.querySelector('#welcome:not([hidden]) #login') &&
                  document.querySelector('#login-language')?.value === 'it' &&
                  document.querySelector('#login-error[hidden]') &&
                  document.querySelector('#server:not(:disabled)')) {
                const english = await mcc.postMessage({action: 'setLanguage', language: 'en'});
                const invalid = await mcc.postMessage({action: 'setLanguage', language: 'other'});
                if (english?.status === 200 && invalid?.status === 400)
                  await mcc.postMessage({action: 'smokeComplete'});
              }
            }, {once: true});
            """;
        Call(controller, "removeAllUserScripts");
        var script = UserScript(source);
        Call(controller, "addUserScript:", script);
        Call(script, "release");
    }

    static bool IsIndex(nint url) => index != 0 && Bool(url, "isFileURL") &&
        Bool(Get(url, "absoluteURL"), "isEqual:", index);

    [UnmanagedCallersOnly(CallConvs = [typeof(CallConvCdecl)])]
    static void Navigation(nint self, nint cmd, nint view, nint action, nint decision)
    {
        var allow = false;
        try {
            allow = view == web && Bool(Get(action, "targetFrame"), "isMainFrame") &&
                    IsIndex(Get(Get(action, "request"), "URL"));
        } catch { }
        Decide(decision, allow);
    }

    [UnmanagedCallersOnly(CallConvs = [typeof(CallConvCdecl)])]
    static void Receive(nint self, nint cmd, nint sender, nint message, nint block)
    {
        nint copy = 0;
        byte[] response = Invalid;
        try {
            var frame = Get(message, "frameInfo");
            var body = Get(message, "body");
            if (Volatile.Read(ref ending) == 0 && sender == controller && Get(message, "webView") == web &&
                IsString(Get(message, "name"), "mcc") && Bool(frame, "isMainFrame") &&
                IsIndex(Get(Get(frame, "request"), "URL")) && IsIndex(Get(web, "URL")) &&
                Bool(body, "isKindOfClass:", Class("NSDictionary"))) {
                var action = Get(body, "objectForKey:", Str("action"));
                if (IsString(action, "setTheme")) {
                    if (Theme(Get(body, "objectForKey:", Str(ThemeKey))) is string selected) {
                        if (!smokeTest) Call(Defaults(), "setObject:forKey:", Str(selected), Str(ThemeKey));
                        theme = selected;
                        InstallBootstrap();
                        response = Ok;
                    }
                } else if (IsString(action, "setLanguage")) {
                    if (Language(Get(body, "objectForKey:", Str(LanguageKey))) is string selected) {
                        if (!smokeTest) Call(Defaults(), "setObject:forKey:", Str(selected), Str(LanguageKey));
                        language = selected;
                        InstallBootstrap();
                        CreateMenus();
                        response = Ok;
                    }
                } else if (smokeTest && IsString(action, "smokeComplete")) {
                    Reply(block, Ok);
                    Console.WriteLine("OK AppKit + WebKit + native bridge");
                    Environment.Exit(0);
                } else if (Encode(body) is byte[] bytes) {
                    copy = CopyBlock(block);
                    if (copy != 0 && Requests.Writer.TryWrite(new(copy, bytes))) return;
                    CryptographicOperations.ZeroMemory(bytes);
                    response = Failed;
                }
            }
        } catch { response = Failed; }
        if (copy != 0) ReleaseBlock(copy);
        Reply(block, response);
    }

    // Begin calls in message order off the UI thread, but let in-flight requests
    // overlap so cancel/logout can supersede an earlier login and reads can run together.
    static async Task ProcessRequests()
    {
        await foreach (var request in Requests.Reader.ReadAllAsync()) _ = Process(request);
    }

    static async Task Process(Message request)
    {
        byte[] response = Failed;
        try {
            using var doc = JsonDocument.Parse(request.Bytes);
            var body = doc.RootElement;
            if (smokeTest) {
                response = body.GetProperty("action").GetString() switch {
                    "loadServer" => Ok,
                    "smokeEcho" => """{"status":200,"data":"echo"}"""u8.ToArray(),
                    _ => Invalid
                };
            } else if (Volatile.Read(ref ending) == 0) {
                var result = await session!.HandleAsync(body).ConfigureAwait(false);
                response = JsonSerializer.SerializeToUtf8Bytes(result);
            }
        } catch {
            // Never disclose a password, token, server response or exception text.
            response = Failed;
        } finally {
            CryptographicOperations.ZeroMemory(request.Bytes);
        }
        ScheduleReply(new Message(request.Block, response));
    }

    static unsafe void ScheduleReply(Message reply)
    {
        GCHandle handle = default;
        try {
            handle = GCHandle.Alloc(reply);
            OnMain(GCHandle.ToIntPtr(handle), &Complete);
        } catch {
            if (handle.IsAllocated) handle.Free();
            ReleaseBlock(reply.Block);
        }
    }

    [UnmanagedCallersOnly(CallConvs = [typeof(CallConvCdecl)])]
    static void Complete(nint context)
    {
        var handle = GCHandle.FromIntPtr(context);
        var pool = PushPool();
        nint block = 0;
        try {
            if (handle.Target is Message message) {
                block = message.Block;
                Reply(block, Volatile.Read(ref ending) == 0 && IsIndex(Get(web, "URL")) ? message.Bytes : Failed);
            }
        } catch { }
        finally {
            if (block != 0) ReleaseBlock(block);
            handle.Free();
            PopPool(pool);
        }
    }

    static void Reply(nint block, byte[] json)
    {
        nint value = 0;
        try { value = Decode(json); } catch { }
        Respond(block, value, value == 0 ? Str("invalid_response") : 0);
    }
}
