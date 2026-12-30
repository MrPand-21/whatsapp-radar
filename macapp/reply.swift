import ApplicationServices
import Cocoa

/// One element on another app's screen: what finding WhatsApp's message box needs, so it can be tested without WhatsApp.
protocol Element {
    var name: String { get }
    var text: String? { get }
    var children: [Self] { get }
    func press() -> Bool
}

struct ScreenElement: Element {
    let element: AXUIElement
    func read(_ what: String) -> CFTypeRef? {
        var value: CFTypeRef?
        return AXUIElementCopyAttributeValue(element, what as CFString, &value) == .success ? value : nil
    }
    var name: String { read(kAXIdentifierAttribute) as? String ?? "" }
    var text: String? { read(kAXValueAttribute) as? String }
    var children: [ScreenElement] { (read(kAXChildrenAttribute) as? [AXUIElement] ?? []).map(ScreenElement.init) }
    func press() -> Bool { AXUIElementPerformAction(element, kAXPressAction as CFString) == .success }
}

/// Finds elements by the names WhatsApp gives them, which are the same in every language.
func find<E: Element>(_ names: Set<String>, under root: E, limit: Int = 8000) -> [String: [E]] {
    var found: [String: [E]] = [:], line = [root], at = 0
    while at < line.count, at < limit {
        let one = line[at], name = one.name
        if names.contains(name) { found[name, default: []].append(one) }
        line += one.children
        at += 1
    }
    return found
}

let messageBox = "ChatBar_ComposerTextView", sendButton = "ChatBar_SendButton"
let plain = { (s: String?) in (s ?? "").trimmingCharacters(in: .whitespacesAndNewlines) }

/// Presses Send only when there is one message box, it holds exactly this text, and there is one Send button.
/// `before` is what the box held before WhatsApp was given the text: if that was the same, the chat on screen may be another one.
func pressSend<E: Element>(_ text: String, before: [String], under root: E) -> Bool {
    if before.contains(plain(text)) { return false }
    let found = find([messageBox, sendButton], under: root)
    guard let boxes = found[messageBox], boxes.count == 1, let buttons = found[sendButton], buttons.count == 1,
          plain(boxes[0].text) == plain(text) else { return false }
    return buttons[0].press()
}

func whatsAppLink(phone: String, text: String) -> URL? {
    guard phone.range(of: "^[0-9]{7,15}$", options: .regularExpression) != nil,
          let safe = text.addingPercentEncoding(withAllowedCharacters: CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~")) else { return nil }
    return URL(string: "whatsapp://send?phone=\(phone)&text=\(safe)")
}

/// Hands a reply to the WhatsApp app on this Mac. WhatsApp sends it; the radar never speaks to WhatsApp's servers.
enum WhatsApp {
    static let id = "net.whatsapp.WhatsApp"
    static var home: URL? { NSWorkspace.shared.urlForApplication(withBundleIdentifier: id) }
    static var mayPress: Bool { AXIsProcessTrusted() }

    static func askToPress() {
        _ = AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary)
    }

    static func screen() -> ScreenElement? {
        guard let app = NSRunningApplication.runningApplications(withBundleIdentifier: id).first else { return nil }
        let element = AXUIElementCreateApplication(app.processIdentifier)
        AXUIElementSetMessagingTimeout(element, 1)
        return ScreenElement(element: element)
    }

    static func show() {
        guard let home else { return }
        NSWorkspace.shared.openApplication(at: home, configuration: NSWorkspace.OpenConfiguration())
    }

    /// "pressed": Send was pressed. "filled": the text waits in the right chat. "copied": no number, so it is on the clipboard.
    static func reply(phone: String, text: String) async -> String {
        guard let home else { return "missing" }
        guard let link = whatsAppLink(phone: phone, text: text) else {
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(text, forType: .string)
            show()
            return "copied"
        }
        // Just started, WhatsApp may show an old chat with an old draft first, so then the person presses Send.
        let direct = mayPress && !NSRunningApplication.runningApplications(withBundleIdentifier: id).isEmpty
        let before = direct ? await Task.detached { screen().map { find([messageBox], under: $0)[messageBox] ?? [] }?.map { plain($0.text) } ?? [] }.value : []
        let how = NSWorkspace.OpenConfiguration()
        how.activates = !direct
        guard (try? await NSWorkspace.shared.open([link], withApplicationAt: home, configuration: how)) != nil else { return "missing" }
        guard direct else { return "filled" }
        let pressed = await Task.detached {
            let end = Date().addingTimeInterval(10)
            while Date() < end {
                try? await Task.sleep(nanoseconds: 250_000_000)
                if let now = screen(), pressSend(text, before: before, under: now) { return true }
            }
            return false
        }.value
        if pressed { return "pressed" }
        show()
        return "filled"
    }
}
