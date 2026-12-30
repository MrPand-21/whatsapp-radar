import { useEffect, useRef } from "react";
import { useWords } from "@/lib/i18n";
import { aloneScene, type Scene } from "./layout";
import { createWorld, type Label, type World } from "./world";

type Happening = "settle" | "typing" | "reply";
/** Tells the radar what happens in the panels. */
export const radar = (what: Happening) => window.dispatchEvent(new CustomEvent("radar:world", { detail: what }));

const PANELS = ".glass, button, input, textarea, [role=dialog], [data-drag]";

/** The radar behind the app. It draws only while something moves, so a resting window costs nothing. */
export function Radar({ scene, busy, onPick }: { scene: Scene | null; busy: boolean; onPick: (id: string) => void }) {
  const w = useWords();
  const holder = useRef<HTMLDivElement>(null);
  const names = useRef<HTMLDivElement>(null);
  const live = useRef({ scene: scene ?? aloneScene, busy, onPick, w });
  live.current = { scene: scene ?? aloneScene, busy, onPick, w };
  const wake = useRef(() => {});

  useEffect(() => wake.current(), [scene, busy, w]);

  useEffect(() => {
    const box = holder.current!, labels = names.current!;
    const canvas = document.createElement("canvas");
    canvas.className = "size-full opacity-0 transition-opacity duration-700";
    box.prepend(canvas);
    const made = createWorld(canvas, location.hash === "#gl");
    if (!made) return () => canvas.remove();
    const world: World = made;

    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const night = matchMedia("(prefers-color-scheme: dark)");
    let [request, last, slow, ratio] = [0, 0, 0, Math.min(devicePixelRatio, 2)];
    let hovered = "", ringNames: Label[] = [], opening = "";

    const hole = () => {
      const r = document.querySelector("[data-opening]")?.getBoundingClientRect();
      return r && r.width > 60 && r.height > 60 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
    };
    const free = (x: number, y: number) => !document.elementFromPoint(x, y)?.closest(PANELS);

    const write = (resting: boolean) => {
      const { scene: now, w: words } = live.current;
      const list: (Label & { text: string; ring?: boolean })[] = [];
      for (const id of new Set([hovered, now.chosen])) {
        const at = id ? world.over(id) : null;
        const text = now.blips.find((b) => b.id === id)?.name;
        if (at && text && free(at.x, at.y - 10)) list.push({ ...at, text });
      }
      if (resting) ringNames = world.rings(free);
      for (const r of ringNames) list.push({ ...r, text: words.rings[r.key as keyof typeof words.rings], ring: true });
      while (labels.children.length > list.length) labels.lastChild!.remove();
      list.forEach((l, i) => {
        const el = (labels.children[i] ?? labels.appendChild(document.createElement("span"))) as HTMLElement;
        el.textContent = l.text;
        el.className = l.ring
          ? "absolute rounded-full bg-(--canvas)/70 px-1.5 text-[11px] text-muted-foreground leading-4 whitespace-nowrap"
          : "absolute rounded-lg rounded-bl-sm bg-popover px-2 py-0.5 font-medium text-xs whitespace-nowrap shadow-sm/10 ring-1 ring-border";
        el.style.transform = `translate(${l.x}px, ${l.y}px) translate(-50%, ${l.ring ? "-50%" : "-100%"})`;
      });
    };

    const tick = (at: number) => {
      request = 0;
      const gap = last ? at - last : 16;
      last = at;
      // Too much for this chip: fewer pixels.
      slow = gap > 26 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 24 && ratio > 0.75) {
        [slow, ratio] = [0, Math.max(0.75, ratio * 0.72)];
        world.resize(box.clientWidth, box.clientHeight, ratio, hole());
      }
      const moving = world.step(Math.min(0.033, gap / 1000));
      canvas.style.opacity = "1";
      if (moving) ringNames = [];
      write(!moving);
      if (moving) start();
      else last = 0;
    };
    const start = () => { if (!request && !document.hidden) request = requestAnimationFrame(tick); };

    wake.current = () => {
      world.mode(still.matches, live.current.busy);
      world.set(live.current.scene);
      const now = hole();
      const key = JSON.stringify(now);
      if (key !== opening) world.open(now);
      opening = key;
      start();
    };
    const sized = new ResizeObserver(() => {
      world.resize(box.clientWidth, box.clientHeight, ratio, hole());
      start();
    });
    // Panels come and go and grow, and the opening between them with them.
    let looking = 0;
    const layout = new MutationObserver(() => {
      if (!looking) looking = window.setTimeout(() => { looking = 0; if (JSON.stringify(hole()) !== opening) wake.current(); }, 180);
    });
    const recolor = () => { world.paint(night.matches); start(); };
    const move = (e: PointerEvent) => {
      const open = !(e.target as HTMLElement).closest(PANELS);
      world.lean(still.matches ? 0 : e.clientX / box.clientWidth - 0.5, still.matches ? 0 : e.clientY / box.clientHeight - 0.5);
      const found = open ? world.at(e.clientX, e.clientY) : null;
      if (!open) world.away();
      hovered = found?.id ?? "";
      document.body.style.cursor = found ? "pointer" : "";
      start();
    };
    const click = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest(PANELS)) return;
      const found = world.at(e.clientX, e.clientY);
      if (found) live.current.onPick(found.id);
    };
    const happened = (e: Event) => {
      const what = (e as CustomEvent<Happening>).detail;
      if (what === "typing") world.type();
      else if (what === "reply") world.fly();
      else world.settle();
      start();
    };
    world.paint(night.matches);
    world.resize(box.clientWidth, box.clientHeight, ratio, hole());
    sized.observe(box);
    layout.observe(document.getElementById("root")!, { childList: true, subtree: true });
    addEventListener("pointermove", move, { passive: true });
    addEventListener("click", click);
    addEventListener("radar:world", happened);
    document.addEventListener("visibilitychange", start);
    night.addEventListener("change", recolor);
    wake.current();
    return () => {
      wake.current = () => {};
      cancelAnimationFrame(request);
      clearTimeout(looking);
      sized.disconnect();
      layout.disconnect();
      removeEventListener("pointermove", move);
      removeEventListener("click", click);
      removeEventListener("radar:world", happened);
      document.removeEventListener("visibilitychange", start);
      night.removeEventListener("change", recolor);
      world.end();
      canvas.remove();
    };
  }, []);

  return (
    <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden" ref={holder}>
      <div className="absolute inset-0" ref={names} />
    </div>
  );
}
