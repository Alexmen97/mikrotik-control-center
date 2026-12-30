using System.Reflection;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace ControlCenter;

internal static class Program
{
    [STAThread]
    static void Main()
    {
        ApplicationConfiguration.Initialize();
        Application.Run(new DesktopWindow());
    }
}

internal sealed class DesktopWindow : Form
{
    // This origin is served entirely from assembly resources. The page has no network access.
    const string Origin = "https://desktop.mcc.invalid/";
    const string Index = Origin + "index.html";
    readonly WebView2 view = new() { Dock = DockStyle.Fill, AllowExternalDrop = false };
    readonly Session session = new();
    bool navigated;

    public DesktopWindow()
    {
        Text = "MikroTik Control Center - Companion";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleDimensions = new SizeF(96, 96);
        AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(1280, 820);
        MinimumSize = SizeFromClientSize(new Size(960, 660));
        Controls.Add(view);
        Shown += InitializeWindow;
        FormClosed += (_, _) => session.Dispose();
    }

    protected override void OnLoad(EventArgs e)
    {
        var area = Screen.FromHandle(Handle).WorkingArea;
        if (Width > area.Width || Height > area.Height) {
            MinimumSize = new Size(Math.Min(MinimumSize.Width, area.Width), Math.Min(MinimumSize.Height, area.Height));
            Size = new Size(Math.Min(Width, area.Width), Math.Min(Height, area.Height));
            CenterToScreen();
        }
        base.OnLoad(e);
    }

    static bool ValidPreference(string name, string? value) => name switch {
        "theme" => value is "system" or "light" or "dark",
        "language" => value is "it" or "en",
        _ => false
    };

    static string ReadPreference(string name, string fallback)
    {
        try {
            var file = Path.Combine(ServerStore.AppDirectory, name + ".txt");
            if (new FileInfo(file) is { Exists: true, Length: <= 16 }) {
                var value = File.ReadAllText(file).Trim();
                if (ValidPreference(name, value)) return value;
            }
        } catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
        return fallback;
    }

    static object SetPreference(JsonElement message, string name)
    {
        if (!message.TryGetProperty(name, out var value) || value.ValueKind != JsonValueKind.String ||
            !ValidPreference(name, value.GetString())) return new { status = 400 };
        try {
            Directory.CreateDirectory(ServerStore.AppDirectory);
            File.WriteAllText(Path.Combine(ServerStore.AppDirectory, name + ".txt"), value.GetString());
            return new { status = 200 };
        } catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) {
            return new { status = 0, error = "storage" };
        }
    }

    async void InitializeWindow(object? sender, EventArgs args)
    {
        var language = ReadPreference("language", "it");
        try {
            var profile = Path.Combine(ServerStore.AppDirectory, "WebView2");
            var environment = await CoreWebView2Environment.CreateAsync(userDataFolder: profile);
            if (IsDisposed) return;
            var options = environment.CreateCoreWebView2ControllerOptions();
            options.IsInPrivateModeEnabled = true;
            await view.EnsureCoreWebView2Async(environment, options);
            if (IsDisposed) return;
            var web = view.CoreWebView2;
            // Let the page observe the OS even when it currently displays a fixed palette.
            web.Profile.PreferredColorScheme = CoreWebView2PreferredColorScheme.Auto;
            await web.AddScriptToExecuteOnDocumentCreatedAsync(
                $"window.__mccTheme = {JsonSerializer.Serialize(ReadPreference("theme", "system"))};" +
                $"window.__mccLanguage = {JsonSerializer.Serialize(language)};");
            if (IsDisposed) return;
            web.Settings.IsPasswordAutosaveEnabled = false;
            web.Settings.IsGeneralAutofillEnabled = false;
            web.Settings.AreHostObjectsAllowed = false;
            web.Settings.AreDefaultContextMenusEnabled = false;
            web.Settings.AreBrowserAcceleratorKeysEnabled = false;
            web.Settings.AreDevToolsEnabled = false;
            web.Settings.IsStatusBarEnabled = false;
            web.Settings.IsZoomControlEnabled = false;
            web.NewWindowRequested += (_, e) => e.Handled = true;
            web.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
            web.DownloadStarting += (_, e) => e.Cancel = true;
            web.NavigationStarting += (_, e) => {
                if (e.Uri != Index || navigated) e.Cancel = true;
                else navigated = true;
            };
            web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All,
                CoreWebView2WebResourceRequestSourceKinds.All);
            web.WebResourceRequested += (_, e) => ServeResource(environment, e);
            web.WebMessageReceived += ReceiveMessage;
            web.Navigate(Index);
        } catch (Exception ex) {
            if (IsDisposed) return;
            var message = (ex is WebView2RuntimeNotFoundException, language) switch {
                (true, "en") => "Install Microsoft Edge WebView2 Runtime to start the app.",
                (true, _) => "Per avviare l’app installa Microsoft Edge WebView2 Runtime.",
                (false, "en") => $"Could not open the window. Error code 0x{ex.HResult:X8}.",
                _ => $"Impossibile inizializzare la finestra. Codice 0x{ex.HResult:X8}."
            };
            MessageBox.Show(this, message, Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }

    static void ServeResource(CoreWebView2Environment env, CoreWebView2WebResourceRequestedEventArgs e)
    {
        var url = e.Request.Uri;
        var name = url.StartsWith(Origin, StringComparison.Ordinal) ? url[Origin.Length..] : "";
        var type = Path.GetExtension(name) switch {
            ".html" => "text/html; charset=utf-8",
            ".css" => "text/css; charset=utf-8",
            ".js" => "text/javascript; charset=utf-8",
            ".svg" => "image/svg+xml",
            ".woff2" => "font/woff2",
            _ => null
        };
        var content = type == null ? null : Assembly.GetExecutingAssembly().GetManifestResourceStream("ui." + name);
        e.Response = content == null
            ? env.CreateWebResourceResponse(null, 404, "Not Found", "")
            : env.CreateWebResourceResponse(content, 200, "OK",
                $"Content-Type: {type}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");
    }

    async void ReceiveMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (e.Source != Index || view.CoreWebView2.Source != Index) return;
        int id;
        object response;
        try {
            using var json = JsonDocument.Parse(e.WebMessageAsJson);
            var msg = json.RootElement;
            if (msg.ValueKind != JsonValueKind.Object || !msg.TryGetProperty("id", out var key)
                || key.ValueKind != JsonValueKind.Number || !key.TryGetInt32(out id)) return;
            try {
                var name = msg.TryGetProperty("action", out var action) && action.ValueKind == JsonValueKind.String
                    ? action.GetString() : null;
                response = name switch {
                    "setTheme" => SetPreference(msg, "theme"),
                    "setLanguage" => SetPreference(msg, "language"),
                    _ => await session.HandleAsync(msg)
                };
            } catch (Exception) {
                // Never echo exception text, URLs, credentials or response bodies into the view.
                response = new { status = 0, error = "invalid_response" };
            }
        } catch (JsonException) {
            return;
        }
        if (IsDisposed || view.IsDisposed || view.CoreWebView2?.Source != Index) return;
        view.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new { id, response }));
    }
}
