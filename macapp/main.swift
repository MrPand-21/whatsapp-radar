import Cocoa
import WebKit

func screen(_ title: String, _ text: String) -> String {
    let safe = { (s: String) in s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;") }
    return """
    <meta name="color-scheme" content="light dark"><style>body{font:14px/1.6 -apple-system;display:grid;place-content:center;
    height:90vh;text-align:center;max-width:560px;margin:auto}h1{font-size:20px;font-weight:600}p{opacity:.65;white-space:pre-wrap}</style>
    <h1>\(safe(title))</h1><p>\(safe(text))</p>
    """
}

/// Lets the page's top strip move the window, the way a title bar does.
let dragScript = """
document.addEventListener("mousedown", e => {
  if (e.button || !e.target.closest("[data-drag]") || e.target.closest("button, a, input, label, section, .selectable, [role=tab]")) return;
  webkit.messageHandlers.titlebar.postMessage(e.detail);
});
"""

final class App: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKScriptMessageHandler, WKScriptMessageHandlerWithReply {
    var window: NSWindow!
    var web: WKWebView!
    var engine: Process?
    var engineInput: Pipe?
    var output = ""

    func applicationDidFinishLaunching(_ note: Notification) {
        umask(0o077)   // everything the engine writes stays readable by this user only
        buildMenu()
        let configuration = WKWebViewConfiguration()
        configuration.userContentController.addUserScript(
            WKUserScript(source: dragScript, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        configuration.userContentController.add(self, name: "titlebar")
        configuration.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "whatsapp")
        web = WKWebView(frame: .zero, configuration: configuration)
        web.navigationDelegate = self
        web.underPageBackgroundColor = .windowBackgroundColor
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1240, height: 800),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                          backing: .buffered, defer: false)
        window.title = "WhatsApp Radar"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.minSize = NSSize(width: 980, height: 620)
        window.delegate = self
        window.contentView = web
        window.center()
        window.setFrameAutosaveName("main")
        window.makeKeyAndOrderFront(nil)
        placeButtons()
        NSApp.activate(ignoringOtherApps: true)
        start()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ note: Notification) { stop() }

    // MARK: window

    /// Centres the close, minimise and zoom buttons on the page's 56-point header.
    func placeButtons() {
        guard !window.styleMask.contains(.fullScreen),
              let close = window.standardWindowButton(.closeButton),
              let bar = close.superview, let holder = bar.superview else { return }
        let height: CGFloat = 56
        holder.frame = NSRect(x: 0, y: window.frame.height - height, width: holder.frame.width, height: height)
        let buttons = [close, window.standardWindowButton(.miniaturizeButton), window.standardWindowButton(.zoomButton)]
        for (i, button) in buttons.compactMap({ $0 }).enumerated() {
            button.setFrameOrigin(NSPoint(x: 20 + CGFloat(i) * 20, y: (height - button.frame.height) / 2))
        }
    }

    func windowDidResize(_ note: Notification) { placeButtons() }
    func windowDidExitFullScreen(_ note: Notification) { placeButtons() }
    func windowDidBecomeKey(_ note: Notification) { placeButtons() }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.body as? Int == 2 { window.performZoom(nil) }
        else if let event = NSApp.currentEvent { window.performDrag(with: event) }
    }

    /// The page asks for a reply to be handed over, or for the right to press Send in WhatsApp.
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.host == "127.0.0.1", let body = message.body as? [String: Any] else { return (nil, "refused") }
        if body["ask"] as? Bool == true { WhatsApp.askToPress() }
        guard let text = body["text"] as? String, !plain(text).isEmpty, let phone = body["phone"] as? String else { return (WhatsApp.mayPress ? "direct" : "manual", nil) }
        return (await WhatsApp.reply(phone: phone, text: text), nil)
    }

    // MARK: engine

    func stop() {
        engine?.terminationHandler = nil
        try? engineInput?.fileHandleForWriting.close()   // the engine stops when its input closes
        engine = nil
    }

    func start() {
        stop()
        output = ""
        web.loadHTMLString(screen("Opening", ""), baseURL: nil)
        guard let resources = Bundle.main.resourceURL else { return }
        let p = Process(), input = Pipe(), out = Pipe()
        p.executableURL = resources.appendingPathComponent("radar")
        p.arguments = ["serve", resources.appendingPathComponent("web").path]
        p.currentDirectoryURL = resources
        p.standardInput = input
        p.standardOutput = out
        p.standardError = out
        out.fileHandleForReading.readabilityHandler = { [weak self, weak p] handle in
            let data = handle.availableData
            if data.isEmpty { handle.readabilityHandler = nil; return }
            let text = String(decoding: data, as: UTF8.self)
            DispatchQueue.main.async { if let self, let p, self.engine === p { self.read(text) } }
        }
        p.terminationHandler = { [weak self] p in
            DispatchQueue.main.async {
                guard let self, self.engine === p else { return }
                self.engine = nil
                self.web.loadHTMLString(screen("The radar stopped", String(self.output.suffix(900)) + "\n\nPress ⇧⌘R to start it again."), baseURL: nil)
            }
        }
        do { try p.run() } catch {
            web.loadHTMLString(screen("The radar could not start", error.localizedDescription), baseURL: nil)
            return
        }
        engine = p
        engineInput = input
    }

    func read(_ text: String) {
        output += text
        while let end = output.firstIndex(of: "\n") {
            let line = String(output[..<end])
            guard line.hasPrefix("http://127.0.0.1:"), let url = URL(string: line) else { break }
            web.load(URLRequest(url: url))
            output.removeSubrange(...end)
        }
    }

    // MARK: menu

    func buildMenu() {
        let bar = NSMenu()
        func menu(_ title: String, _ items: [NSMenuItem]) {
            let holder = NSMenuItem(), m = NSMenu(title: title)
            items.forEach(m.addItem)
            holder.submenu = m
            bar.addItem(holder)
        }
        func item(_ title: String, _ action: Selector, _ key: String = "") -> NSMenuItem {
            NSMenuItem(title: title, action: action, keyEquivalent: key)
        }
        menu("WhatsApp Radar", [
            item("Settings…", #selector(settings), ","),
            item("Name and Never-Read Chats…", #selector(chats)),
            .separator(),
            item("Hide WhatsApp Radar", #selector(NSApplication.hide(_:)), "h"),
            item("Quit WhatsApp Radar", #selector(NSApplication.terminate(_:)), "q")])
        menu("Edit", [
            item("Undo", Selector(("undo:")), "z"), item("Redo", Selector(("redo:")), "Z"), .separator(),
            item("Cut", #selector(NSText.cut(_:)), "x"), item("Copy", #selector(NSText.copy(_:)), "c"),
            item("Paste", #selector(NSText.paste(_:)), "v"), item("Select All", #selector(NSText.selectAll(_:)), "a")])
        menu("View", [item("Refresh", #selector(refresh), "r"), item("Restart Engine", #selector(restart), "R")])
        menu("Window", [item("Close", #selector(NSWindow.performClose(_:)), "w"),
                        item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m")])
        NSApp.mainMenu = bar
    }

    func tell(_ event: String) {
        if engine == nil { return start() }
        web.evaluateJavaScript("window.dispatchEvent(new Event('radar:\(event)'))")
    }

    @objc func settings() { tell("settings") }
    @objc func chats() { tell("chats") }
    @objc func refresh() { tell("refresh") }
    @objc func restart() { start() }

    // MARK: web view

    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        decisionHandler(url?.scheme == "about" || url?.host == "127.0.0.1" ? .allow : .cancel)
    }
}

let delegate = App()
NSApplication.shared.delegate = delegate
NSApp.setActivationPolicy(.regular)
NSApp.run()
