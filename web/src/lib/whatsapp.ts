import { api } from "@/lib/api";

type Outcome = "pressed" | "filled" | "copied" | "missing";
interface Bridge { postMessage(body: { phone?: string; text?: string; ask?: boolean }): Promise<string> }
const bridge = () => (window as unknown as { webkit?: { messageHandlers?: { whatsapp?: Bridge } } }).webkit?.messageHandlers?.whatsapp;

/** Whether the Mac app may press Send in WhatsApp by itself. */
export const mayPress = async (ask = false) => (await bridge()?.postMessage({ ask }).catch(() => "")) === "direct";

export async function reply(id: string, text: string): Promise<{ outcome: Outcome; after: number }> {
  const to = await api.replyTo(id);
  const outcome = ((await bridge()?.postMessage({ phone: to.phone, text })) ?? "missing") as Outcome;
  return { outcome, after: to.after };
}

/** Looks in WhatsApp's own data until the message is there. */
export async function arrived(id: string, text: string, after: number, seconds: number, wanted: () => boolean) {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end && wanted()) {
    if (await api.sent(id, after, text).catch(() => false)) return true;
    await new Promise((r) => setTimeout(r, 900));
  }
  return false;
}
