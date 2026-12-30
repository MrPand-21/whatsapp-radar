import { motion } from "motion/react";
import { useState } from "react";
import CountUp from "@/components/CountUp";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import type { Week } from "@/lib/api";
import { Rise } from "@/components/rise";
import { useWords, type Words } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const MEASURES = ["people", "reply", "sent", "received", "fresh"] as const;
type Measure = (typeof MEASURES)[number];

const monday = (t: Words, w: Week) => new Date(w.w * 86400_000).toLocaleDateString(t.locale, { day: "numeric", month: "short", timeZone: "UTC" });

function show(t: Words, key: Measure, n: number) {
  if (key !== "reply") return n.toLocaleString(t.locale);
  if (n < 0) return t.none;
  const short = (v: number, digits: number) => v.toLocaleString(t.locale, { maximumFractionDigits: digits });
  if (n < 60) return `${n} ${t.minutes}`;
  return n < 1440 ? `${short(n / 60, n < 600 ? 1 : 0)} ${t.hours}` : `${short(n / 1440, 1)} ${t.days}`;
}

function Card({ weeks, measure: key }: { weeks: Week[]; measure: Measure }) {
  const [hover, setHover] = useState(-1);
  const t = useWords();
  const top = Math.max(1, ...weeks.map((w) => w[key]));
  const now = weeks.length - 1;
  const at = hover < 0 ? now : hover;
  const value = weeks[at][key];
  return (
    <article className="glass flex min-h-0 flex-col rounded-2xl p-5">
      <h2 className="font-medium text-sm">{t.m[key]}</h2>
      <p className="text-muted-foreground text-xs">{t.about[key]}</p>
      <div className="mt-3 font-semibold text-3xl tracking-tight">
        {hover < 0 && key !== "reply" ? <CountUp duration={0.8} separator={t.locale === "tr-TR" ? "." : ","} to={value} trigger="load" /> : show(t, key, value)}
      </div>
      <p className="text-muted-foreground text-xs">{at === now ? t.thisWeek : t.aWeek(monday(t, weeks[at]))}</p>
      <div className="mt-4 flex min-h-16 flex-1 items-end border-b" onMouseLeave={() => setHover(-1)}>
        {weeks.map((w, i) => (
          <button
            aria-label={`${t.aWeek(monday(t, w))}: ${show(t, key, w[key])}`}
            className="group flex h-full min-w-0 flex-1 items-end justify-center px-px outline-none"
            key={w.w}
            onBlur={() => setHover(-1)}
            onFocus={() => setHover(i)}
            onMouseEnter={() => setHover(i)}
            type="button"
          >
            <motion.span
              animate={{ scaleY: 1 }}
              className={cn("block w-full max-w-6 origin-bottom rounded-t bg-signal transition-opacity group-focus-visible:ring-2 group-focus-visible:ring-ring", at === i ? "opacity-100" : "opacity-40")}
              initial={{ scaleY: 0 }}
              style={{ height: w[key] > 0 ? `max(2px, ${(w[key] / top) * 100}%)` : 0 }}
              transition={{ duration: 0.5, delay: i * 0.02, ease: [0.2, 0.8, 0.2, 1] }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-muted-foreground text-xs"><span>{monday(t, weeks[0])}</span><span>{t.now}</span></div>
    </article>
  );
}

export function Weekly({ weeks }: { weeks: Week[] }) {
  const t = useWords();
  const [table, setTable] = useState(false);
  if (!weeks.length) return null;
  return (
    <main className="flex min-h-0 flex-1 flex-col gap-4 px-4 pb-4">
      <div className="flex items-center justify-between pl-1">
        <p className="text-muted-foreground text-sm">{t.weeklyAbout}</p>
        <SegmentedControl size="sm">
          <SegmentedControlItem data-pressed={table ? undefined : ""} aria-pressed={!table} onClick={() => setTable(false)}>{t.charts}</SegmentedControlItem>
          <SegmentedControlItem data-pressed={table ? "" : undefined} aria-pressed={table} onClick={() => setTable(true)}>{t.table}</SegmentedControlItem>
        </SegmentedControl>
      </div>
      {table ? (
        <div className="glass min-h-0 overflow-auto rounded-2xl p-2">
          <table className="selectable w-full text-sm tabular-nums">
            <thead><tr className="text-left text-muted-foreground text-xs"><th className="p-3 font-medium">{t.weekOf}</th>{MEASURES.map((m) => <th className="p-3 text-right font-medium" key={m}>{t.m[m]}</th>)}</tr></thead>
            <tbody>{[...weeks].reverse().map((w) => <tr className="border-t" key={w.w}><td className="p-3">{monday(t, w)}</td>{MEASURES.map((m) => <td className="p-3 text-right" key={m}>{show(t, m, w[m])}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div className="-mx-1 grid min-h-0 flex-1 auto-rows-[minmax(236px,1fr)] grid-cols-6 gap-4 overflow-y-auto px-1 pt-px pb-1">
          {MEASURES.map((m, i) => <Rise className={cn("grid min-h-0", i < 2 ? "col-span-3" : "col-span-2")} key={m} order={i}><Card measure={m} weeks={weeks} /></Rise>)}
        </div>
      )}
    </main>
  );
}
