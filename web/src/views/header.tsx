import { EyeOffIcon, RefreshCwIcon, Settings2Icon } from "lucide-react";
import type { ReactNode } from "react";
import ShinyText from "@/components/ShinyText";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTab } from "@/components/ui/tabs";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import type { State } from "@/lib/api";
import { ago, useWords, type Words } from "@/lib/i18n";

export type View = "all" | "focus" | "weekly";

function status(w: Words, state: State, busy: boolean) {
  const { progress } = state;
  if (busy && progress.phase === "asking" && progress.total) return w.asking(progress.done, progress.total, w.ais[state.ai].name);
  if (busy) return w.reading;
  return state.board ? w.newest(ago(w, state.now - state.board.newest_ts)) : "";
}

function Tool({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button aria-label={label} onClick={onClick} size="icon" variant="ghost" />}>{children}</TooltipTrigger>
      <TooltipPopup>{label}</TooltipPopup>
    </Tooltip>
  );
}

export function Header({ state, view, busy, onView, onRefresh, onChats, onSettings }: {
  state: State; view: View; busy: boolean; onView: (v: View) => void; onRefresh: () => void; onChats: () => void; onSettings: () => void;
}) {
  const w = useWords();
  const text = status(w, state, busy);
  return (
    <header className="grid h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4 pr-4 pl-24" data-drag>
      <div aria-live="polite" className="truncate text-muted-foreground text-sm">
        {busy ? <ShinyText color="var(--muted-foreground)" shineColor="var(--foreground)" speed={2.4} text={text} /> : text}
      </div>
      <Tabs onValueChange={(v) => onView(v as View)} value={view}>
        <TabsList className="glass">
          <TabsTab className="px-4" value="all">{w.everything}</TabsTab>
          <TabsTab className="px-4" value="focus">{w.focus}</TabsTab>
          <TabsTab className="px-4" value="weekly">{w.weekly}</TabsTab>
        </TabsList>
      </Tabs>
      <div className="flex items-center justify-end gap-1">
        <Tool label={`${w.neverReadChats}${state.board ? ` (${state.board.excluded})` : ""}`} onClick={onChats}><EyeOffIcon /></Tool>
        <Tool label={w.settings} onClick={onSettings}><Settings2Icon /></Tool>
        <Button className="ml-1" disabled={busy} onClick={onRefresh} variant="outline">
          <RefreshCwIcon className={busy ? "animate-spin motion-reduce:animate-none" : ""} /> {w.refresh}
        </Button>
      </div>
    </header>
  );
}
