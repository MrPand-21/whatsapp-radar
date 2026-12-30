export type Kind = "todo" | "promise" | "plan" | "owed";
export type Mark = "" | "done" | "later" | "open";
export type Group = "open" | "later" | "owed" | "quiet" | "closed" | "hidden";

export interface Message { ts: number; me: boolean; call: boolean; text: string; reaction: string; sender: string }

export interface Person {
  id: string; group: Group; name: string; age: number; level: number; topic: string;
  tags: { kind: string; value: string }[];
  todo: string; promise: string; plan: string; owed: string;
  marks: Record<Kind, Mark>;
  excluded: boolean; resolved: boolean; is_group: boolean; messages: number; preview: Message[];
}

export interface Week { w: number; people: number; fresh: number; sent: number; received: number; reply: number }
export interface Board { people: Person[]; weekly: Week[]; excluded: number; newest_ts: number; refreshed_at: number }
export interface Progress { phase: "idle" | "reading" | "asking"; done: number; total: number; failed: number; code: string; message: string; pid: number }

export type Ai = "claude_code" | "claude" | "gemma";
export interface Settings { ai: Ai; lang: "en" | "tr"; code_found: boolean; claude_key: boolean; gemma_key: boolean }

export interface State {
  confirmed: boolean; name: string; ai: Ai; lang: "en" | "tr"; view: "" | "all" | "focus"; running: boolean; now: number;
  progress: Progress; board: Board | null;
}

export interface PickRow { id: string; name: string; group: boolean; messages: number; last: number; archived: boolean; off: boolean }

export class ApiError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

async function call<T>(path: string, body?: unknown, tries = 4): Promise<T> {
  const post = body !== undefined;
  const reply = await fetch(`api/${path}`, post
    ? { method: "POST", headers: { "Content-Type": "application/json", "X-Radar": "1" }, body: JSON.stringify(body) }
    : undefined).catch(() => { throw new ApiError("offline", "The radar's engine is not answering. Press ⇧⌘R to restart it."); });
  if (!reply.ok) {
    const problem = await reply.json().catch(() => null);
    if (problem?.code === "busy" && reply.status === 503 && tries > 1) {
      await new Promise((r) => setTimeout(r, 250));
      return call(path, body, tries - 1);
    }
    throw new ApiError(problem?.code ?? "unknown", problem?.message ?? "That did not work. Try again.");
  }
  return reply.json();
}

export const api = {
  state: () => call<State>("state"),
  chats: () => call<PickRow[]>("chats"),
  choose: (off: string[], confirm: boolean, name: string) => call("chats", { off, confirm, name }),
  resolve: (id: string, on: boolean) => call("resolve", { id, on }),
  mark: (id: string, kind: Kind, status: Mark, text: string) => call("item", { id, kind, status, text }),
  settings: () => call<Settings>("settings"),
  set: (change: { ai?: Ai; lang?: string; view?: string; key?: string; forget?: Ai }) => call("settings", change),
  replyTo: (id: string) => call<{ phone: string; after: number }>("reply", { id }),
  sent: (id: string, after: number, text: string) => call<boolean>("sent", { id, after, text }),
  refresh: () => call("refresh", {}),
};
