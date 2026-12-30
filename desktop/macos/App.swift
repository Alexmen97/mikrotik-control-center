import AppKit
import WebKit

private enum Language: String {
    case it, en

    static var selected: Language {
        get { Language(rawValue: UserDefaults.standard.string(forKey: "language") ?? "") ?? .it }
        set { UserDefaults.standard.set(newValue.rawValue, forKey: "language") }
    }

    func text(_ italian: String, _ english: String) -> String {
        self == .en ? english : italian
    }
}

// The UI leaves the top-left corner clear for the system window controls.
private final class DragArea: NSView {
    override func mouseDown(with event: NSEvent) {
        window?.performDrag(with: event)
    }
}

@MainActor
private final class Bridge: NSObject, WKScriptMessageHandlerWithReply {
    private enum Theme: String {
        case system, light, dark

        static var selected: Theme {
            get { Theme(rawValue: UserDefaults.standard.string(forKey: "theme") ?? "") ?? .system }
            set { UserDefaults.standard.set(newValue.rawValue, forKey: "theme") }
        }
    }

    let index: URL
    let session = Session()

    init(index: URL) {
        self.index = index
    }

    // Keep the bootstrap current for page reloads. WebKit inherits the Mac's
    // appearance so the UI can listen for live prefers-color-scheme changes.
    static func installBootstrap(in controller: WKUserContentController) {
        controller.removeAllUserScripts()
        controller.addUserScript(WKUserScript(
            source: """
                window.__mccTheme = '\(Theme.selected.rawValue)';
                window.__mccLanguage = '\(Language.selected.rawValue)';
                """,
            injectionTime: .atDocumentStart, forMainFrameOnly: true
        ))
    }

    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) async -> (Any?, String?) {
        // WebKit exposes the handler to every frame in the page content world.
        guard message.name == "mcc", message.frameInfo.isMainFrame,
              message.frameInfo.request.url?.absoluteURL == index,
              message.webView?.url?.absoluteURL == index,
              let fields = message.body as? [String: Any] else {
            return (["status": 400, "data": NSNull()] as [String: Any], nil)
        }
        switch fields["action"] as? String {
        case "setTheme":
            guard let value = fields["theme"] as? String, let theme = Theme(rawValue: value) else {
                return (["status": 400, "data": NSNull()] as [String: Any], nil)
            }
            Theme.selected = theme
        case "setLanguage":
            guard let value = fields["language"] as? String, let language = Language(rawValue: value) else {
                return (["status": 400, "data": NSNull()] as [String: Any], nil)
            }
            Language.selected = language
            App.makeMenus()
        default:
            return (await session.handle(fields), nil)
        }
        Self.installBootstrap(in: controller)
        return (["status": 200, "data": NSNull()] as [String: Any], nil)
    }
}

@main
@MainActor
final class App: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    private let index = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "ui")?.absoluteURL
    private var window: NSWindow?

    static func main() {
        let application = NSApplication.shared
        let delegate = App()
        application.setActivationPolicy(.regular)
        application.delegate = delegate
        withExtendedLifetime(delegate) { application.run() }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        guard let index else {
            let alert = NSAlert()
            let language = Language.selected
            alert.messageText = language.text("Interfaccia mancante", "Missing interface")
            alert.informativeText = language.text(
                "Ricompila l’app dalla cartella originale con build.command.",
                "Run build.command in the original folder to rebuild the app."
            )
            alert.runModal()
            NSApp.terminate(nil)
            return
        }

        Self.makeMenus()
        let directory = index.deletingLastPathComponent()

        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1280, height: 820),
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered, defer: false
        )
        self.window = window
        window.title = "MikroTik Control Center - Companion"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.minSize = NSSize(width: 960, height: 660)
        window.isReleasedWhenClosed = false
        window.center()

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.addScriptMessageHandler(Bridge(index: index), contentWorld: .page, name: "mcc")
        Bridge.installBootstrap(in: config.userContentController)
        let content = NSView(frame: NSRect(origin: .zero, size: window.frame.size))
        window.contentView = content
        let webView = WKWebView(frame: content.bounds, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.navigationDelegate = self
        content.addSubview(webView)
        let dragArea = DragArea(frame: NSRect(x: 0, y: content.bounds.height - 48, width: 86, height: 48))
        dragArea.autoresizingMask = [.minYMargin, .maxXMargin]
        content.addSubview(dragArea)

        webView.loadFileURL(index, allowingReadAccessTo: directory)
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(webView)
        NSApp.activate(ignoringOtherApps: true)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard action.targetFrame?.isMainFrame == true, let index, action.request.url?.absoluteURL == index else {
            return .cancel
        }
        return .allow
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        window?.makeKeyAndOrderFront(nil)
        return true
    }

    @objc private func showDesktopAbout(_ sender: Any?) {
        guard let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String else { return }
        NSApp.orderFrontStandardAboutPanel(options: [.applicationVersion: "v\(version) BETA", .version: ""])
    }

    fileprivate static func makeMenus() {
        let text = Language.selected.text
        let bar = NSMenu()
        func menu(_ title: String) -> NSMenu {
            let item = NSMenuItem()
            bar.addItem(item)
            let menu = NSMenu(title: title)
            item.submenu = menu
            return menu
        }

        let title = "MikroTik Control Center - Companion"
        let app = menu(title)
        let about = app.addItem(withTitle: text("Informazioni su ", "About ") + title, action: #selector(App.showDesktopAbout(_:)), keyEquivalent: "")
        about.target = NSApp.delegate
        app.addItem(.separator())
        app.addItem(withTitle: text("Nascondi", "Hide"), action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: text("Esci", "Quit"), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        let edit = menu(text("Modifica", "Edit"))
        edit.addItem(withTitle: text("Annulla", "Undo"), action: NSSelectorFromString("undo:"), keyEquivalent: "z")
        edit.addItem(withTitle: text("Ripristina", "Redo"), action: NSSelectorFromString("redo:"), keyEquivalent: "Z")
        edit.addItem(.separator())
        edit.addItem(withTitle: text("Taglia", "Cut"), action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: text("Copia", "Copy"), action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: text("Incolla", "Paste"), action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: text("Seleziona tutto", "Select All"), action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")

        let windows = menu(text("Finestra", "Window"))
        windows.addItem(withTitle: text("Contrai", "Minimize"), action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windows.addItem(withTitle: text("Ridimensiona", "Zoom"), action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windows.addItem(withTitle: text("Chiudi", "Close"), action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.mainMenu = bar
        NSApp.windowsMenu = windows
    }
}
