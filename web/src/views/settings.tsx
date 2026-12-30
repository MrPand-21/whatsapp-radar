import { KeyRoundIcon } from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/dialog";
import { InputGroup, InputGroupInput } from "@/components/ui/input-group";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { toastManager } from "@/components/ui/toast";
import { api, ApiError, type Ai, type Settings as Values } from "@/lib/api";
import { useWords, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const AIS: Ai[] = ["claude_code", "claude", "gemma"];
const LANGS: [Lang, string][] = [["en", "English"], ["tr", "Türkçe"]];

export function Settings({ open, onOpen, onChanged, onChats }: {
  open: boolean; onOpen: (open: boolean) => void; onChanged: () => void; onChats?: () => void;
}) {
  const w = useWords();
  const [values, setValues] = useState<Values | null>(null);
  const [looking, setLooking] = useState<Ai>("claude_code");
  const [key, setKey] = useState("");
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => api.settings().then((v) => { setValues(v); return v; }), []);
  useEffect(() => {
    if (!open) return;
    setKey("");
    setProblem("");
    load().then((v) => setLooking(v.ai), (e: Error) => setProblem(e.message));
  }, [load, open]);

  const change = async (what: Parameters<typeof api.set>[0], after?: () => void) => {
    setSaving(true);
    setProblem("");
    try {
      await api.set(what);
      setKey("");
      after?.();
    } catch (e) {
      const known = e instanceof ApiError ? w.problems[e.code] : undefined;
      setProblem(known ? `${known[0]}. ${known[1]}` : (e as Error).message);
    } finally {
      await load().catch(() => {});
      setSaving(false);
    }
  };

  const ready = (ai: Ai) => !!values && { claude_code: values.code_found, claude: values.claude_key, gemma: values.gemma_key }[ai];
  const has = ready(looking);
  const active = values?.ai === looking;
  const use = () => change({ ai: looking, key: key.trim() }, () => {
    toastManager.add({ type: "success", title: w.using(w.ais[looking].name) });
    onChanged();
  });

  return (
    <Dialog onOpenChange={onOpen} open={open}>
      <DialogPopup className="max-w-xl">
        <DialogHeader><DialogTitle className="font-semibold tracking-tight">{w.settings}</DialogTitle></DialogHeader>
        <DialogPanel className="flex flex-col gap-8 pt-1">
          <section>
            <h3 className="font-medium text-sm" id="ai">{w.ai}</h3>
            <div aria-labelledby="ai" className="mt-4 grid grid-cols-3 gap-3" role="radiogroup">
              {AIS.map((ai) => (
                <button aria-checked={looking === ai} className="say flex h-22 flex-col justify-between p-3.5 text-left outline-none" key={ai} onClick={() => { setLooking(ai); setKey(""); setProblem(""); }} role="radio" type="button">
                  <span className="flex w-full items-center justify-between font-medium text-sm">
                    {w.ais[ai].name}
                    <span className={cn("size-2 rounded-full transition-colors", looking === ai ? "bg-signal shadow-[0_0_10px_var(--signal)]" : "bg-foreground/12")} />
                  </span>
                  <span className="text-muted-foreground text-xs leading-4">{values?.ai === ai && ready(ai) ? w.inUse : w.ais[ai].by}</span>
                </button>
              ))}
            </div>
            <motion.div animate={{ opacity: 1, y: 0 }} className="mt-5" initial={{ opacity: 0, y: 8 }} key={looking} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}>
              <p className="text-pretty text-muted-foreground text-sm leading-5.5">{w.ais[looking].about} {w.goesTo[looking]}</p>
              {looking === "claude_code" && values && !values.code_found && <p className="mt-2 text-sm text-warning-foreground">{w.codeMissing}</p>}
              <form className="mt-3 flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); void use(); }}>
                {looking !== "claude_code" && (
                  <InputGroup className="flex-1">
                    <InputGroupInput aria-label={w.apiKey} autoComplete="off" onChange={(e) => setKey(e.target.value)} placeholder={has ? w.replaceKey : w.pasteKey} spellCheck={false} type="password" value={key} />
                  </InputGroup>
                )}
                {(!active || key) && <Button disabled={!values || (looking === "claude_code" ? !has : !has && !key.trim())} loading={saving} type="submit">{key ? w.checkKey : w.use(w.ais[looking].name)}</Button>}
              </form>
              {looking !== "claude_code" && has && (
                <p className="mt-2 flex items-center gap-1.5 text-muted-foreground text-xs">
                  <KeyRoundIcon className="size-3.5" /> {w.keySaved}
                  <Button className="ml-auto" disabled={saving} onClick={() => void change({ forget: looking })} size="xs" variant="ghost">{w.removeKey}</Button>
                </p>
              )}
              {problem && <p className="selectable mt-2 text-destructive-foreground text-sm" role="alert">{problem}</p>}
            </motion.div>
          </section>

          <section className="flex items-start justify-between gap-6">
            <div>
              <h3 className="font-medium text-sm">{w.language}</h3>
              <p className="mt-1 max-w-xs text-pretty text-muted-foreground text-xs leading-4.5">{w.languageAbout}</p>
            </div>
            <SegmentedControl>
              {LANGS.map(([lang, name]) => (
                <SegmentedControlItem aria-pressed={values?.lang === lang} data-pressed={values?.lang === lang ? "" : undefined} disabled={saving || !values} key={lang} onClick={() => { if (values?.lang !== lang) void change({ lang }, onChanged); }}>{name}</SegmentedControlItem>
              ))}
            </SegmentedControl>
          </section>

          {onChats && (
            <section className="flex items-center justify-between gap-6">
              <h3 className="font-medium text-sm">{w.neverReadChats}</h3>
              <Button onClick={onChats} variant="outline">{w.manageChats}</Button>
            </section>
          )}
        </DialogPanel>
      </DialogPopup>
    </Dialog>
  );
}
