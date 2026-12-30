import type { Person, PickRow } from "@/lib/api";

export type Tone = "waiting" | "later" | "calm" | "off";
export interface Blip { id: string; name: string; x: number; z: number; size: number; tone: Tone; group: boolean }
export interface Scene {
  kind: "person" | "all" | "alone";
  blips: Blip[];
  chosen: string;
  /** Who wrote each message of the chosen chat, oldest first. */
  thread: boolean[];
  /** Behind charts only the dial stays. */
  quiet?: boolean;
}

const DAY = 86400;
/** How far out somebody stands, by the time since the last message. */
export const RINGS = [{ name: "today", radius: 5 }, { name: "week", radius: 9.5 }, { name: "month", radius: 14 }] as const;
const STEPS = [[0, 2.7], [DAY, 5], [7 * DAY, 9.5], [30 * DAY, 14], [365 * DAY, 19], [2000 * DAY, 22]] as const;

export function distance(age: number) {
  const log = (t: number) => Math.log(1 + Math.max(0, t) / 3600);
  const i = Math.max(1, STEPS.findIndex(([t]) => age <= t));
  const [[t0, r0], [t1, r1]] = age > STEPS.at(-1)![0] ? [STEPS.at(-2)!, STEPS.at(-1)!] : [STEPS[i - 1], STEPS[i]];
  return r0 + (r1 - r0) * Math.min(1, (log(age) - log(t0)) / (log(t1) - log(t0)));
}

/** The same person always starts from the same direction. */
const direction = (id: string) => {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) / 2 ** 32) * Math.PI * 2;
};

function place(all: (Omit<Blip, "x" | "z"> & { age: number })[], gap: number): Blip[] {
  const placed: Blip[] = [];
  for (const { age, ...one } of [...all].sort((a, b) => a.age - b.age || (a.id < b.id ? -1 : 1))) {
    const radius = distance(age);
    let best = { x: 0, z: 0, room: -1 };
    for (let k = 0; k < 40 && best.room < gap; k++) {
      const angle = direction(one.id) + k * 2.399963;
      const [x, z] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
      const room = placed.reduce((least, p) => Math.min(least, Math.hypot(p.x - x, p.z - z)), 99);
      if (room > best.room) best = { x, z, room };
    }
    placed.push({ ...one, x: best.x, z: best.z });
  }
  return placed;
}

export function boardScene(people: Person[], chosen: string, whole: boolean): Scene {
  const tone = (p: Person): Tone => (p.group === "open" || p.group === "hidden" ? "waiting" : p.group === "later" || p.group === "owed" ? "later" : "calm");
  const blips = place(people.map((p) => ({
    id: p.id, name: p.name, age: p.age, group: p.is_group, tone: tone(p),
    size: tone(p) === "waiting" ? (p.level === 0 ? 1.12 : 0.92) : 0.72,
  })), 1.9);
  const one = people.find((p) => p.id === chosen);
  return { kind: whole || !one ? "all" : "person", quiet: whole, blips, chosen: whole ? "" : chosen, thread: one?.preview.filter((m) => !m.call).slice(-16).map((m) => m.me) ?? [] };
}

export function pickScene(chats: PickRow[]): Scene {
  const now = Date.now() / 1000;
  return {
    kind: "all", chosen: "", thread: [],
    blips: place(chats.slice(0, 460).map((c) => ({ id: c.id, name: c.name, age: now - c.last, group: c.group, tone: c.off ? "off" : "calm", size: 0.6 })), 1.05),
  };
}

export const aloneScene: Scene = { kind: "alone", blips: [], chosen: "", thread: [] };
