import { CheckIcon, UsersIcon } from "lucide-react";
import { motion } from "motion/react";
import type { Person } from "@/lib/api";
import { ago, useWords } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function PersonRow({ p, text, on, pinned, dot, clamp = 1, onPick, onHover, onSettle, rowKey }: {
  p: Person; text?: string; on: boolean; pinned?: boolean; dot?: boolean; clamp?: 1 | 2; rowKey: string;
  onPick: () => void; onHover?: () => void; onSettle?: () => void;
}) {
  const w = useWords();
  return (
    <motion.div
      animate={{ opacity: 1 }}
      className={cn("group relative rounded-xl", on ? "bg-foreground/8" : "hover:bg-foreground/4")}
      data-row={rowKey}
      exit={{ opacity: 0, x: -16 }}
      initial={{ opacity: 0 }}
      layout="position"
      onMouseEnter={onHover}
      transition={{ duration: 0.2 }}
    >
      <button aria-current={on} className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2.5 rounded-xl px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={onPick} type="button">
        {dot ? <span className={cn("mt-1.5 size-2 rounded-full", p.group === "open" && p.level === 0 ? "bg-warning shadow-[0_0_10px_var(--warning)]" : "bg-foreground/15")} /> : <span />}
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 font-medium text-sm">
            <span className="truncate">{p.name}</span>
            {p.is_group && <UsersIcon aria-label={w.group} className="size-3.5 shrink-0 text-muted-foreground" />}
          </span>
          {text && <span className={cn("text-muted-foreground text-xs leading-4.5", clamp === 1 ? "block truncate" : "line-clamp-2")}>{text}</span>}
        </span>
        <span className={cn("mt-0.5 flex items-center gap-1.5 whitespace-nowrap text-muted-foreground text-xs tabular-nums", onSettle && "group-hover:opacity-0 group-focus-within:opacity-0")}>
          {pinned && <span className="size-1.5 rounded-full bg-foreground/50" />}
          {ago(w, p.age)}
        </span>
      </button>
      {onSettle && (
        <button aria-label={`${w.settle}: ${p.name}`} className="say absolute top-2.5 right-2.5 grid size-7 place-items-center text-signal opacity-0 focus-visible:opacity-100 group-hover:opacity-100" onClick={onSettle} type="button">
          <CheckIcon className="size-4" />
        </button>
      )}
    </motion.div>
  );
}
