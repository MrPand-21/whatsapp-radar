import { TriangleAlertIcon } from "lucide-react";
import ShinyText from "@/components/ShinyText";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { State } from "@/lib/api";
import { useWords } from "@/lib/i18n";

const IN_SETTINGS = ["missing", "no_key", "bad_key", "no_credit"];

export function Notice({ state, offline, busy, onRetry, onSettings }: { state: State; offline: string; busy: boolean; onRetry: () => void; onSettings: () => void }) {
  const w = useWords();
  const { code, message, failed } = state.progress;
  if (!offline && (busy || !code)) return null;
  const [title, detail] = offline ? [w.notAnswering, offline] : w.problems[code] ?? [failed ? w.someFailed(failed) : w.notFinished, message];
  return (
    <div className="px-4 pb-3">
      <Alert className="backdrop-blur-xl" variant="warning">
        <TriangleAlertIcon />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription className="selectable">{detail}</AlertDescription>
        <AlertAction>
          {!offline && IN_SETTINGS.includes(code) && <Button onClick={onSettings} size="sm" variant="ghost">{w.openSettings}</Button>}
          <Button onClick={onRetry} size="sm" variant="outline">{w.tryAgain}</Button>
        </AlertAction>
      </Alert>
    </div>
  );
}

export function Reading({ title, detail, still }: { title: string; detail?: string; still?: boolean }) {
  return (
    <div className="grid h-full flex-1 place-content-center gap-2 p-8 pb-[30vh] text-center">
      <h1 className="font-semibold text-2xl tracking-tight">
        {still ? title : <ShinyText color="var(--muted-foreground)" shineColor="var(--foreground)" speed={2.4} text={title} />}
      </h1>
      {detail && <p className="max-w-md text-muted-foreground text-sm">{detail}</p>}
    </div>
  );
}
