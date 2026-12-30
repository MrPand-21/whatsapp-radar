import { useCallback, useMemo } from "react";
import { toastManager } from "@/components/ui/toast";
import { api, type Board, type Group, type Kind, type Mark, type Person } from "@/lib/api";
import { said, useWords, type Words } from "@/lib/i18n";
import { radar } from "@/world/radar";

export const KINDS: Kind[] = ["todo", "promise", "plan", "owed"];
export const listOf = (p: Person): Group => (p.group === "hidden" ? "open" : p.group);
export const unmarked = (p: Person, k: Kind) => !!p[k] && !["done", "later"].includes(p.marks[k]);
export const canSettle = (p: Person) => p.group !== "quiet" && (p.group !== "closed" || p.resolved);

export function line(w: Words, p: Person): string {
  if (p.excluded) return w.neverRead;
  const open = KINDS.find((k) => unmarked(p, k));
  if (open === "promise") return `${w.youPromised}: ${p.promise}`;
  if (open === "owed") return `${w.theyPromised}: ${p.owed}`;
  const last = p.preview.at(-1);
  return (open && p[open]) || p.topic || (last ? `${last.me ? `${w.you}: ` : ""}${said(w, last.text)}` : "");
}

/** One row for each thing with this mark, whatever list its chat is in. */
export const things = (people: Person[], wanted: (p: Person, k: Kind) => boolean) =>
  people.flatMap((p) => KINDS.filter((k) => p[k] && wanted(p, k)).map((kind) => ({ p, kind })));

export function useActions(reload: () => Promise<unknown>) {
  const w = useWords();
  const act = useCallback(async (work: () => Promise<unknown>, title?: string, undo?: () => Promise<unknown>) => {
    try {
      await work();
      await reload();
      if (title) toastManager.add({
        type: "success", title, timeout: 5000,
        actionProps: undo ? { children: w.undo, onClick: () => { void undo().then(reload); } } : undefined,
      });
    } catch (error) {
      toastManager.add({ type: "error", title: w.notSaved, description: (error as Error).message });
    }
  }, [reload, w]);

  return useMemo(() => ({
    settle: (p: Person) => {
      const on = !p.resolved;
      if (on) radar("settle");
      return act(() => api.resolve(p.id, on), on ? w.isSettled(p.name) : w.isOpen(p.name), () => api.resolve(p.id, !on));
    },
    mark: (p: Person, kind: Kind, status: Mark) => {
      if (status === "done") radar("settle");
      return act(() => api.mark(p.id, kind, status, p[kind]));
    },
  }), [act, w]);
}

export interface ViewProps { board: Board; chosen: string; onChoose: (id: string) => void; reload: () => Promise<unknown>; onSent: () => void }
