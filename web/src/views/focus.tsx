import { CheckIcon, CoffeeIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CountUp from "@/components/CountUp";
import { PersonRow } from "@/components/person-row";
import { Rise } from "@/components/rise";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import type { Group, Person } from "@/lib/api";
import { useWords } from "@/lib/i18n";
import { canSettle, line, listOf, useActions, type ViewProps } from "@/lib/people";
import { cn } from "@/lib/utils";
import { Detail } from "./detail";

const LISTS = [["open", "needs", "needsNone"], ["later", "later", "laterNone"], ["owed", "owed", "owedNone"], ["quiet", "quiet", "quietNone"], ["closed", "settled", "settledNone"]] as const;

/** One list at a time, with room for the chat. */
export function Focus({ board, chosen, onChoose, reload, onSent }: ViewProps) {
  const w = useWords();
  const { settle, mark } = useActions(reload);
  const [list, setList] = useState<Group>("open");
  const rows = useRef<HTMLDivElement>(null);
  const people = useMemo(() => board.people.filter((p) => listOf(p) === list), [board, list]);
  const at = Math.max(0, people.findIndex((p) => p.id === chosen));
  const person: Person | undefined = people[at];

  const settleHere = useCallback((p: Person) => {
    // Keep the reader's place: the next chat takes over when this one leaves the list.
    const next = people[at + 1] ?? people[at - 1];
    if (p.group !== "closed" && next) onChoose(next.id);
    void settle(p);
  }, [at, onChoose, people, settle]);

  useEffect(() => {
    if (person && person.id !== chosen) onChoose(person.id);
  }, [chosen, onChoose, person]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || (event.target as HTMLElement).closest("input, textarea, [role=dialog], [role=tablist]")) return;
      const step = event.key === "ArrowDown" || event.key === "j" ? 1 : event.key === "ArrowUp" || event.key === "k" ? -1 : 0;
      if (step && people.length) {
        event.preventDefault();
        const next = people[Math.min(people.length - 1, Math.max(0, at + step))];
        onChoose(next.id);
        rows.current?.querySelector(`[data-row="${next.id}"]`)?.scrollIntoView({ block: "nearest" });
      } else if (event.key === "r") {
        event.preventDefault();
        document.querySelector<HTMLElement>("[data-reply]")?.focus();
      } else if (event.key === "e" && person && canSettle(person)) settleHere(person);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [at, onChoose, people, person, settleHere]);

  const none = LISTS.find(([key]) => key === list)![2];
  return (
    <main className="grid min-h-0 flex-1 grid-cols-[190px_minmax(280px,360px)_minmax(0,1fr)] gap-3 px-4 pb-4">
      <Rise className="flex min-h-0 flex-col gap-3">
        <nav aria-label="Lists" className="glass flex flex-col gap-0.5 rounded-2xl p-1.5">
          {LISTS.map(([key, label]) => (
            <button
              aria-current={list === key}
              className={cn("relative flex h-9 items-center justify-between rounded-xl px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", list === key ? "font-medium" : "text-muted-foreground hover:text-foreground")}
              key={key}
              onClick={() => setList(key)}
              type="button"
            >
              {list === key && <motion.span className="absolute inset-0 rounded-xl bg-foreground/8" layoutId="list" transition={{ type: "spring", duration: 0.35, bounce: 0.1 }} />}
              <span className="relative">{w[label]}</span>
              <CountUp className="relative tabular-nums opacity-70" duration={0.6} to={board.people.filter((p) => listOf(p) === key).length} trigger="load" />
            </button>
          ))}
        </nav>
        <div className="min-h-0 flex-1" data-opening />
      </Rise>
      <Rise className="min-h-0" order={1}>
        <section aria-label={w[LISTS.find(([key]) => key === list)![1]]} className="glass max-h-full overflow-y-auto rounded-2xl p-1.5" ref={rows}>
          {people.length ? (
            <AnimatePresence initial={false} mode="popLayout">
              {people.map((p) => <PersonRow clamp={2} dot key={p.id} on={p === person} onPick={() => onChoose(p.id)} p={p} rowKey={p.id} text={line(w, p)} />)}
            </AnimatePresence>
          ) : (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">{list === "open" ? <CheckIcon /> : <CoffeeIcon />}</EmptyMedia>
                <EmptyTitle className="text-base">{list === "open" ? w.allClear : w.empty}</EmptyTitle>
                <EmptyDescription>{w[none]}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </section>
      </Rise>
      <Rise className="min-h-0" order={2}>
        {person && <Detail key={person.id} onSent={onSent} onMark={(kind, status) => void mark(person, kind, status)} onSettle={() => settleHere(person)} person={person} />}
      </Rise>
    </main>
  );
}
