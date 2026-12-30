// swiftc macapp/reply.swift macapp/reply_test.swift -o /tmp/t && /tmp/t. Never touches WhatsApp.
final class Fake: Element {
    let name: String, text: String?, children: [Fake]
    var presses = 0
    init(_ name: String, _ text: String? = nil, _ children: [Fake] = []) { (self.name, self.text, self.children) = (name, text, children) }
    func press() -> Bool { presses += 1; return true }
}

@main struct Test {
    static func main() {
        func attempt(_ boxes: [String], buttons: Int = 1, before: [String] = [""], text: String = "ok then") -> (Bool, Int) {
            let sends = (0..<buttons).map { _ in Fake(sendButton) }
            let root = Fake("", nil, [Fake("list", "ok then"), Fake("pane", nil, boxes.map { Fake(messageBox, $0) } + sends)])
            return (pressSend(text, before: before, under: root), sends.map(\.presses).reduce(0, +))
        }
        precondition(attempt(["ok then"]) == (true, 1), "sends the exact text")
        precondition(attempt(["ok then\n"]) == (true, 1), "ignores space around it")
        precondition(attempt(["ok"]) == (false, 0), "other text")
        precondition(attempt(["old draft ok then"]) == (false, 0), "a draft was already there")
        precondition(attempt(["ok then"], before: ["ok then"]) == (false, 0), "the same text stood in a chat before")
        precondition(attempt([]) == (false, 0), "no box")
        precondition(attempt(["ok then", "ok then"]) == (false, 0), "two chats open")
        precondition(attempt(["ok then"], buttons: 0) == (false, 0), "no button")
        precondition(attempt(["ok then"], buttons: 2) == (false, 0), "two buttons")
        precondition(whatsAppLink(phone: "905550001122", text: "a+b & c?\nç🙏")?.absoluteString == "whatsapp://send?phone=905550001122&text=a%2Bb%20%26%20c%3F%0A%C3%A7%F0%9F%99%8F")
        for phone in ["", "123", "90555&text=x", "+905550001122"] { precondition(whatsAppLink(phone: phone, text: "x") == nil) }
        print("ok reply: 11 checks")
    }
}
