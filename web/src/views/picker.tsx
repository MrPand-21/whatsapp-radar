import { SearchIcon, Settings2Icon, UsersIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import BlurText from "@/components/BlurText";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Switch } from "@/components/ui/switch";
import { api, type Ai, type PickRow } from "@/lib/api";
import { Rise } from "@/components/rise";
import { useWords } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Reading } from "./notice";

const FILTERS = ["people", "groups", "neverRead"] as const;
const fold = (s: string) => s.toLocaleLowerCase("tr").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i");
const date = (locale: string, ts: number) => new Date(ts * 1000).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });

export function Picker({ first, name: known, ai, onClose, onDone, onChats, onSettings }: {
  first: boolean; name: string; ai: Ai; onClose: () => void; onDone: () => void; onChats: (chats: PickRow[]) => void; onSettings: () => void;
}) {
  const w = useWords();
  const [chats, setChats] = useState<PickRow[] | null>(null);
  const [error, setError] = useState("");
  const [name, setName] = useState(known);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("people");
  const [saving, setSaving] = useState(false);

  useEffect(() => { api.chats().then(setChats, (e: Error) => setError(e.message)); }, []);

  useEffect(() => { if (chats) onChats(chats); }, [chats, onChats]);

  const shown = useMemo(() => {
    const q = fold(query.trim());
    return (chats ?? []).filter((c) => (q ? fold(c.name).includes(q) : filter === "neverRead" ? c.off : c.group === (filter === "groups")));
  }, [chats, filter, query]);

  if (error) return <Reading detail={error} still title={w.notReadable} />;
  if (!chats) return <Reading title={w.listing} />;

  const off = chats.filter((c) => c.off).length;
  const toggle = (id: string) => setChats(chats.map((c) => (c.id === id ? { ...c, off: !c.off } : c)));
  const save = async () => {
    setSaving(true);
    try {
      await api.choose(chats.filter((c) => c.off).map((c) => c.id), true, name);
      onDone();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="grid h-full grid-cols-[minmax(300px,5fr)_minmax(0,7fr)] gap-4 p-4" data-drag>
      <Rise className="flex flex-col justify-between pt-12">
        <div className="glass rounded-2xl rounded-bl-md p-6">
          <h1 className="text-balance font-semibold text-3xl tracking-tight">
            {first ? <BlurText animateBy="words" delay={60} text={w.pickTitle} /> : w.neverReadChats}
          </h1>
          <p className="mt-4 text-pretty text-muted-foreground text-sm leading-6">
            {w.sentTo[ai]} {w.pickAbout}
          </p>
          <label className="mt-8 block font-medium text-sm" htmlFor="name">{w.firstName}</label>
          <InputGroup className="mt-2 max-w-64">
            <InputGroupInput autoComplete="off" id="name" onChange={(e) => setName(e.target.value)} value={name} />
          </InputGroup>
          <p className="mt-2 text-muted-foreground text-xs">{w.firstNameWhy}</p>
          <p className="mt-6 mb-2 font-medium text-sm">{w.ai}</p>
          <Button onClick={onSettings} variant="outline"><Settings2Icon /> {w.ais[ai].name}</Button>
          <p aria-live="polite" className="mt-6 text-muted-foreground text-sm tabular-nums">{w.counts(off, chats.length - off)}</p>
        </div>
        <div className="min-h-0 flex-1" data-opening />
        <div className="flex items-center gap-3 px-2 pt-2 pb-2">
            <button className="say say-mine h-10 px-5 font-medium text-sm outline-none disabled:opacity-60" disabled={saving} onClick={save} type="button">{first ? w.agree : w.save}</button>
            {!first && <Button onClick={onClose} size="lg" variant="outline">{w.cancel}</Button>}
        </div>
      </Rise>

      <Rise className="grid min-h-0" order={1}>
      <section className="glass flex min-h-0 flex-col overflow-hidden rounded-2xl">
        <div className="flex items-center gap-3 p-3">
          <InputGroup className="flex-1">
            <InputGroupAddon><SearchIcon /></InputGroupAddon>
            <InputGroupInput aria-label={w.search} onChange={(e) => setQuery(e.target.value)} placeholder={w.search} type="search" value={query} />
          </InputGroup>
          <SegmentedControl>
            {FILTERS.map((f) => (
              <SegmentedControlItem aria-pressed={!query && filter === f} data-pressed={!query && filter === f ? "" : undefined} key={f} onClick={() => { setFilter(f); setQuery(""); }}>{w[f]}</SegmentedControlItem>
            ))}
          </SegmentedControl>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto border-t">
          <ul className="p-1.5">
            {shown.map((c) => (
              <li key={c.id}>
                <label className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-foreground/3">
                  <span className={cn("min-w-0 flex-1 transition-opacity", c.off && "opacity-50")}>
                    <span className="flex items-center gap-1.5 font-medium text-sm">
                      <span className="truncate">{c.name}</span>
                      {c.group && <UsersIcon aria-label={w.group} className="size-3.5 shrink-0 text-muted-foreground" />}
                    </span>
                    <span className="text-muted-foreground text-xs tabular-nums">{w.row(c.messages.toLocaleString(w.locale), date(w.locale, c.last), c.archived)}</span>
                  </span>
                  <span className="text-muted-foreground text-xs">{c.off ? w.neverRead : w.canRead}</span>
                  <Switch aria-label={w.canReadChat(c.name)} checked={!c.off} onCheckedChange={() => toggle(c.id)} />
                </label>
              </li>
            ))}
            {!shown.length && <li className="py-16 text-center text-muted-foreground text-sm">{query ? w.noMatch : w.noChats}</li>}
          </ul>
        </div>
      </section>
      </Rise>
    </div>
  );
}
