import { ChevronDownIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PersonRow } from "@/components/person-row";
import { Rise } from "@/components/rise";
import type { Person } from "@/lib/api";
import { useWords } from "@/lib/i18n";
import { canSettle, line, listOf, things, unmarked, useActions, type ViewProps } from "@/lib/people";
import { cn } from "@/lib/utils";
import { Detail } from "./detail";

function Panel({ title, count, children, empty, open = true, onToggle }: {
  title: string; count: number; children: ReactNode; empty: string; open?: boolean; onToggle?: () => void;
}) {
  const head = (
    <>
      <span className="font-medium text-sm">{title}</span>
      <span className="text-muted-foreground text-sm tabular-nums">{count}</span>
      {onToggle && <ChevronDownIcon className={cn("ml-auto size-4 text-muted-foreground transition-transform duration-300", !open && "-rotate-90")} />}
    </>
  );
  return (
    <section aria-label={title} className="glass flex max-h-full min-h-0 flex-col overflow-hidden rounded-2xl">
      {onToggle
        ? <button aria-expanded={open} className="flex h-11 shrink-0 items-center gap-2 rounded-2xl px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset" onClick={onToggle} type="button">{head}</button>
        : <h2 className="flex h-11 shrink-0 items-center gap-2 px-4">{head}</h2>}
      {open && (
        <div className="min-h-0 overflow-y-auto p-1.5 pt-0">
          {count ? children : <p className="px-3 pt-0.5 pb-3 text-muted-foreground text-sm">{empty}</p>}
        </div>
      )}
    </section>
  );
}

/** The whole board on one screen. Pointing at someone shows them, a click keeps them. */
export function Everything({ board, chosen, onChoose, reload, onSent }: ViewProps) {
  const w = useWords();
  const { settle, mark } = useActions(reload);
  const [pinned, setPinned] = useState(false);
  const [quietOpen, setQuietOpen] = useState(false);
  const root = useRef<HTMLElement>(null);
  const hover = useRef(0);

  const open = useMemo(() => board.people.filter((p) => listOf(p) === "open"), [board]);
  const quiet = useMemo(() => board.people.filter((p) => p.group === "quiet"), [board]);
  const later = useMemo(() => things(board.people, (p, k) => p.marks[k] === "later"), [board]);
  const owed = useMemo(() => things(board.people, (p, k) => k === "owed" && unmarked(p, k) && !p.resolved), [board]);
  const person: Person | undefined = board.people.find((p) => p.id === chosen) ?? open[0] ?? owed[0]?.p ?? later[0]?.p;

  const row = (p: Person, key: string, text: string | undefined, dot = false) => ({
    p, text, dot, rowKey: key, on: p.id === person?.id, pinned: pinned && p.id === person?.id,
    onPick: () => { setPinned(!(pinned && p.id === chosen)); onChoose(p.id); },
    // A pointer that only passes over a row should not change what is shown.
    onHover: () => { clearTimeout(hover.current); if (!pinned) hover.current = window.setTimeout(() => onChoose(p.id), 90); },
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || (event.target as HTMLElement).closest("input, textarea, [role=dialog], [role=tablist]")) return;
      if (event.key === "Escape") return setPinned(false);
      if (event.key === "r") { event.preventDefault(); return root.current?.querySelector<HTMLElement>("[data-reply]")?.focus(); }
      if (event.key === "e" && person && canSettle(person)) return void settle(person);
      const step = event.key === "ArrowDown" || event.key === "j" ? 1 : event.key === "ArrowUp" || event.key === "k" ? -1 : 0;
      const rows = [...root.current!.querySelectorAll<HTMLElement>("[data-row]")];
      if (!step || !rows.length) return;
      event.preventDefault();
      const at = rows.findIndex((r) => r.dataset.row!.split(":")[1] === person?.id);
      const next = rows[Math.min(rows.length - 1, Math.max(0, at + step))];
      setPinned(true);
      onChoose(next.dataset.row!.split(":")[1]);
      next.scrollIntoView({ block: "nearest" });
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); clearTimeout(hover.current); };
  }, [onChoose, person, settle]);

  return (
    <main className="grid min-h-0 flex-1 grid-cols-[minmax(260px,1fr)_minmax(360px,1.45fr)_minmax(250px,1fr)] gap-3 px-4 pb-4" ref={root}>
      <Rise className="min-h-0">
        <Panel count={open.length} empty={w.needsNone} title={w.needs}>
          <AnimatePresence initial={false} mode="popLayout">
            {open.map((p) => <PersonRow key={p.id} {...row(p, `open:${p.id}`, line(w, p), true)} onSettle={() => void settle(p)} />)}
          </AnimatePresence>
        </Panel>
      </Rise>
      <Rise className="min-h-0" order={1}>
        {person
          ? <Detail key={person.id} onCompose={() => { clearTimeout(hover.current); setPinned(true); onChoose(person.id); }} onSent={onSent} onMark={(kind, status) => void mark(person, kind, status)} onSettle={() => void settle(person)} person={person} />
          : <div className="grid h-full place-content-center text-muted-foreground text-sm">{w.pickOne}</div>}
      </Rise>
      <Rise className="flex min-h-0 flex-col gap-3" order={2}>
        <motion.div className={cn("min-h-11", quietOpen ? "shrink" : "shrink-0")} layout="position">
          <Panel count={quiet.length} empty={w.quietNone} onToggle={() => setQuietOpen(!quietOpen)} open={quietOpen} title={w.quiet}>
            {quiet.map((p) => <PersonRow key={p.id} {...row(p, `quiet:${p.id}`, undefined)} />)}
          </Panel>
        </motion.div>
        <motion.div className="min-h-20 shrink" layout="position">
          <Panel count={later.length} empty={w.laterNone} title={w.later}>
            {later.map(({ p, kind }) => <PersonRow key={p.id + kind} {...row(p, `later:${p.id}:${kind}`, p[kind])} />)}
          </Panel>
        </motion.div>
        <motion.div className="min-h-20 shrink" layout="position">
          <Panel count={owed.length} empty={w.owedNone} title={w.owed}>
            {owed.map(({ p, kind }) => <PersonRow key={p.id + kind} {...row(p, `owed:${p.id}:${kind}`, p[kind])} />)}
          </Panel>
        </motion.div>
        <div className="min-h-[34%] flex-1" data-opening />
      </Rise>
    </main>
  );
}
