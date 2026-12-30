import { CheckIcon, ClockIcon, PhoneIcon, RotateCcwIcon } from "lucide-react";
import { motion } from "motion/react";
import { Fragment } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import type { Kind, Mark, Person } from "@/lib/api";
import { said, useWords, type Words } from "@/lib/i18n";
import { canSettle } from "@/lib/people";
import { cn } from "@/lib/utils";
import { Reply } from "./reply";

const THINGS: [Kind, "todo" | "promise" | "plan" | "theyPromised"][] = [["todo", "todo"], ["promise", "promise"], ["plan", "plan"], ["owed", "theyPromised"]];

const day = (w: Words, ts: number) => new Date(ts * 1000).toLocaleDateString(w.locale, { weekday: "short", day: "numeric", month: "short" });
const clock = (ts: number) => new Date(ts * 1000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** The newest messages arrive one after the other. */
const arrive = (fromEnd: number) => ({ animationDelay: `${Math.max(0, 9 - fromEnd) * 28}ms` });

function Thing({ label, text, mark, onMark }: { label: string; text: string; mark: Mark; onMark: (m: Mark) => void }) {
  const w = useWords();
  const settled = mark === "done" || mark === "later";
  return (
    <li className="flex items-start gap-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="text-muted-foreground text-xs">{label}{mark === "later" && `, ${w.putOff}`}</div>
        <p className={cn("selectable text-pretty text-sm leading-5.5 transition-opacity", mark === "done" && "line-through opacity-50")}>{text}</p>
      </div>
      <div className="flex shrink-0 gap-1 pt-1">
        {settled ? (
          <Button onClick={() => onMark("")} size="sm" variant="ghost"><RotateCcwIcon /> {w.undo}</Button>
        ) : (
          <>
            <Button onClick={() => onMark("later")} size="sm" variant="ghost"><ClockIcon /> {w.putLater}</Button>
            <Button onClick={() => onMark("done")} size="sm" variant="outline"><CheckIcon /> {w.done}</Button>
          </>
        )}
      </div>
    </li>
  );
}

export function Detail({ person: p, onSettle, onMark, onCompose, onSent }: { person: Person; onSettle: () => void; onCompose?: () => void; onSent: () => void; onMark: (kind: Kind, status: Mark) => void }) {
  const w = useWords();
  const things = THINGS.filter(([kind]) => p[kind]);
  const tags = p.tags.filter((t) => w.tags[t.kind]);

  return (
    <motion.section
      animate={{ opacity: 1, y: 0, scale: 1 }}
      aria-label={p.name}
      className="glass flex max-h-full min-h-0 flex-col overflow-hidden rounded-2xl rounded-bl-md"
      initial={{ opacity: 0, y: 10, scale: 0.97 }}
      style={{ transformOrigin: "0% 100%" }}
      transition={{ type: "spring", duration: 0.42, bounce: 0.18, opacity: { duration: 0.16 } }}
    >
      <div className="flex items-start gap-4 px-6 pt-5 pb-4">
        <div className="min-w-0 flex-1">
          <h1 className="selectable truncate font-semibold text-xl tracking-tight">{p.name}</h1>
          <p className="text-muted-foreground text-sm">
            {p.topic || w.messages(p.messages.toLocaleString(w.locale))}
          </p>
          {tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <Badge key={t.kind} size="lg" variant={t.kind === "priority" ? "warning" : t.kind === "resolved" || t.kind === "followed" ? "success" : "secondary"}>
                  {w.tags[t.kind](t.value)}
                </Badge>
              ))}
            </div>
          )}
        </div>
        {canSettle(p) && (
          <Tooltip>
            <TooltipTrigger render={<button className={cn("say mt-1 flex h-9 shrink-0 items-center gap-2 px-4 font-medium text-sm outline-none [&_svg]:size-4", !p.resolved && "say-mine")} onClick={onSettle} type="button" />}>
              {p.resolved ? <><RotateCcwIcon /> {w.reopen}</> : <><CheckIcon /> {w.settle}</>}
            </TooltipTrigger>
            <TooltipPopup>{p.resolved ? w.reopenHint : w.settleHint} <Kbd>E</Kbd></TooltipPopup>
          </Tooltip>
        )}
      </div>

      {things.length > 0 && (
        <ul className="max-h-[45%] shrink-0 divide-y overflow-y-auto border-t px-6">
          {things.map(([kind, label]) => <Thing key={kind} label={w[label]} mark={p.marks[kind]} onMark={(m) => onMark(kind, m)} text={p[kind]} />)}
        </ul>
      )}

      {/* Reversed, so it opens at the newest message and stays there. */}
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto border-t bg-foreground/2 px-6 py-4">
        {p.preview.length === 0 && (
          <p className="m-auto max-w-xs text-center text-muted-foreground text-sm">
            {p.excluded ? w.excludedText : w.noMessages}
          </p>
        )}
        <div className="flex flex-col gap-1.5">
          {p.preview.map((m, i) => {
            const newDay = i === 0 || day(w, m.ts) !== day(w, p.preview[i - 1].ts);
            return (
              <Fragment key={`${m.ts}${i}`}>
                {newDay && <div className="my-2 self-center text-muted-foreground text-xs">{day(w, m.ts)}</div>}
                {m.call ? (
                  <div className="flex items-center gap-1.5 self-center py-1 text-muted-foreground text-xs">
                    <PhoneIcon className="size-3" /> {said(w, m.text).replace(/^\[|\]$/g, "")} · {clock(m.ts)}
                  </div>
                ) : (
                  <div style={arrive(p.preview.length - i)} className={cn("relative max-w-[78%] rounded-2xl px-3 py-1.5 text-sm leading-5.5 shadow-xs/5", m.reaction && "mb-3",
                    m.me ? "arrive origin-bottom-right self-end rounded-br-md bg-(--mine)" : "arrive origin-bottom-left self-start rounded-bl-md bg-popover ring-1 ring-border")}>
                    {m.sender && <div className="font-medium text-muted-foreground text-xs">{m.sender}</div>}
                    <span className="selectable whitespace-pre-wrap wrap-anywhere">{said(w, m.text)}</span>
                    <time className="float-right mt-1.5 ml-3 text-[10px] text-muted-foreground leading-4 tabular-nums">{clock(m.ts)}</time>
                    {m.reaction && <span className="absolute right-2 -bottom-3 rounded-full bg-popover px-1.5 text-xs shadow-xs/10 ring-1 ring-border">{m.reaction}</span>}
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>
      </div>
      {!p.excluded && <Reply onCompose={onCompose} onSent={onSent} person={p} />}
    </motion.section>
  );
}
