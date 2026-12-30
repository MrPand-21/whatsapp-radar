import { ArrowUpIcon, CopyIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toastManager } from "@/components/ui/toast";
import type { Person } from "@/lib/api";
import { useWords } from "@/lib/i18n";
import { arrived, mayPress, reply } from "@/lib/whatsapp";
import { radar } from "@/world/radar";

/** What was typed stays with its person, also while somebody else is shown. */
const drafts = new Map<string, string>();
type Step = "" | "sending" | "filled" | "copied" | "unsure" | "missing" | "failed";

export function Reply({ person: p, onCompose, onSent }: { person: Person; onCompose?: () => void; onSent: () => void }) {
  const w = useWords();
  const [text, setText] = useState(() => drafts.get(p.id) ?? "");
  const [step, setStep] = useState<Step>("");
  const [direct, setDirect] = useState(true);
  const field = useRef<HTMLTextAreaElement>(null);
  const here = useRef(true);
  const turn = useRef(0);

  useEffect(() => {
    here.current = true;
    void mayPress().then(setDirect);
    return () => { here.current = false; };
  }, []);

  // It may be confirmed after a look at somebody else, when this is a new box holding the old draft.
  useEffect(() => {
    const clear = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== p.id) return;
      setText("");
      setStep("");
    };
    addEventListener("radar:sent", clear);
    return () => removeEventListener("radar:sent", clear);
  }, [p.id]);

  useEffect(() => {
    const el = field.current!;
    el.style.height = "0";
    el.style.height = `${Math.min(132, el.scrollHeight)}px`;
  }, [text]);

  const write = (next: string) => {
    drafts.set(p.id, next);
    setText(next);
    if (step !== "sending") setStep("");
    turn.current++;
    radar("typing");
  };

  const send = useCallback(async () => {
    const said = text.trim();
    if (!said || step === "sending") return;
    const mine = ++turn.current;
    setStep("sending");
    try {
      const { outcome, after } = await reply(p.id, said);
      if (outcome === "missing" || outcome === "copied") return setStep(outcome);
      if (outcome === "filled") setStep("filled");
      // Only WhatsApp's own data says that it was sent. By hand it takes as long as the person takes.
      const ok = await arrived(p.id, said, after, outcome === "pressed" ? 12 : 90, () => mine === turn.current);
      if (mine !== turn.current) return;
      if (!ok) return setStep(outcome === "pressed" ? "unsure" : "filled");
      // Unless something new has been written since.
      if (drafts.get(p.id)?.trim() === said) {
        drafts.delete(p.id);
        dispatchEvent(new CustomEvent("radar:sent", { detail: p.id }));
      }
      if (here.current) radar("reply");
      toastManager.add({ type: "success", title: w.sentTo_(p.name), timeout: 4000 });
      onSent();
    } catch {
      if (mine === turn.current) setStep("failed");
    }
  }, [onSent, p.id, p.name, step, text, w]);

  const note = step && step !== "sending" ? w.replySteps[step] : "";
  const allow = step === "filled" && !direct;
  return (
    <div className="shrink-0 border-t px-4 py-3">
      {note && (
        <div className="mb-2 flex items-center gap-3 px-2 text-sm" role="status">
          <span className="min-w-0 flex-1 text-pretty text-muted-foreground">{note}</span>
          {allow && <Button onClick={() => void mayPress(true).then(setDirect)} size="sm" variant="outline">{w.allowSend}</Button>}
        </div>
      )}
      <form className="flex items-end gap-2 rounded-2xl rounded-br-md bg-foreground/5 py-1.5 pr-1.5 pl-3.5 ring-1 ring-border transition-shadow focus-within:ring-2 focus-within:ring-signal/60" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <textarea
          aria-label={w.replyTo(p.name)}
          className="selectable my-1 min-h-6 flex-1 resize-none bg-transparent text-sm leading-6 outline-none placeholder:text-muted-foreground"
          data-reply
          disabled={step === "sending"}
          onChange={(e) => write(e.target.value)}
          onFocus={onCompose}
          onKeyDown={(e) => {
            if (e.key === "Escape") e.currentTarget.blur();
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            void send();
          }}
          placeholder={w.replyTo(p.name)}
          ref={field}
          rows={1}
          value={text}
        />
        <button aria-label={p.is_group ? w.copyOpen : w.send} className="say say-mine grid size-8 shrink-0 place-items-center outline-none disabled:opacity-40" disabled={!text.trim() || step === "sending"} title={p.is_group ? w.copyOpen : w.send} type="submit">
          {step === "sending" ? <Spinner className="size-4" /> : p.is_group ? <CopyIcon className="size-4" /> : <ArrowUpIcon className="size-4" />}
        </button>
      </form>
    </div>
  );
}
