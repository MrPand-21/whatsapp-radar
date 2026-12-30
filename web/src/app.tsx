import { AnimatePresence } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toastManager } from "@/components/ui/toast";
import { api, ApiError, type PickRow, type State } from "@/lib/api";
import { SpeechProvider, words, type Lang } from "@/lib/i18n";
import { listOf } from "@/lib/people";
import { boardScene, pickScene } from "@/world/layout";
import { Radar } from "@/world/radar";
import { Everything } from "./views/everything";
import { Focus } from "./views/focus";
import { Header, type View } from "./views/header";
import { Notice, Reading } from "./views/notice";
import { Picker } from "./views/picker";
import { Settings } from "./views/settings";
import { Weekly } from "./views/weekly";

const STALE_SECONDS = 180;
const DAILY_HOUR = 9;

export function App() {
  const [state, setState] = useState<State | null>(null);
  const [offline, setOffline] = useState("");
  const [weekly, setWeekly] = useState(false);
  const [chosen, setChosen] = useState("");
  const [settings, setSettings] = useState(false);
  const [chats, setChats] = useState<PickRow[] | null>(null);
  const [picking, setPicking] = useState(location.hash === "#chats");
  const [asked, setAsked] = useState(false);
  const pidBefore = useRef(0);
  const opened = useRef(false);

  const w = words[state?.lang ?? (navigator.language.startsWith("tr") ? "tr" : "en") as Lang];

  const load = useCallback(async () => {
    try {
      const next = await api.state();
      setState(next);
      setOffline("");
      return next;
    } catch (error) {
      if (error instanceof ApiError && error.code !== "busy") setOffline(error.message);
      return null;
    }
  }, []);

  const refresh = useCallback(async () => {
    const now = await load();
    if (!now?.confirmed || now.running) return;
    pidBefore.current = now.progress.pid;
    setAsked(true);
    try {
      await api.refresh();
    } catch (error) {
      setAsked(false);
      toastManager.add({ type: "error", title: w.couldNotRefresh, description: (error as Error).message });
    }
  }, [load, w]);

  const busy = asked || !!state?.running;

  const refreshing = useRef(refresh);
  refreshing.current = refresh;

  useEffect(() => {
    void load().then((first) => {
      if (opened.current || !first?.confirmed) return;
      opened.current = true;
      if (!first.board || first.now - first.board.refreshed_at > STALE_SECONDS) void refreshing.current();
    });
  }, [load]);

  useEffect(() => {
    if (!busy) return;
    const started = Date.now();
    const timer = setInterval(async () => {
      const next = await load();
      // A quick refresh can be over before the first look, so its process id is what tells it ran.
      if (next && !next.running && (next.progress.pid !== pidBefore.current || Date.now() - started > 10_000)) setAsked(false);
    }, 700);
    return () => clearInterval(timer);
  }, [busy, load]);

  useEffect(() => {
    let day = new Date().getHours() >= DAILY_HOUR ? new Date().toDateString() : "";
    const timer = setInterval(() => {
      const now = new Date();
      if (now.getHours() >= DAILY_HOUR && day !== now.toDateString()) {
        day = now.toDateString();
        void refresh();
      } else void load();
    }, 60_000);
    return () => clearInterval(timer);
  }, [load, refresh]);

  // The Mac app's menu talks to the page through these.
  useEffect(() => {
    const pick = () => setPicking(true);
    const again = () => void refresh();
    const set = () => setSettings(true);
    window.addEventListener("radar:chats", pick);
    window.addEventListener("radar:refresh", again);
    window.addEventListener("radar:settings", set);
    return () => {
      window.removeEventListener("radar:chats", pick);
      window.removeEventListener("radar:refresh", again);
      window.removeEventListener("radar:settings", set);
    };
  }, [refresh]);

  const board = state?.board ?? null;
  const choosing = !!state && (!state.confirmed || picking);
  const view: View = weekly ? "weekly" : state?.view === "focus" ? "focus" : "all";
  const first = board?.people.find((p) => listOf(p) === "open")?.id ?? "";
  // The camera waits until the reader has settled on someone.
  const [followed, setFollowed] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setFollowed(chosen || first), 160);
    return () => clearTimeout(timer);
  }, [chosen, first]);
  const scene = useMemo(() => {
    if (choosing) return chats && pickScene(chats);
    if (!board) return null;
    return boardScene(board.people, followed, view === "weekly");
  }, [board, chats, choosing, followed, view]);

  const show = (next: View) => {
    setWeekly(next === "weekly");
    if (next === "weekly" || !state || state.view === next) return;
    setState({ ...state, view: next });
    void api.set({ view: next }).catch(() => {});
  };

  const body = () => {
    if (!state) return <Reading detail={offline} key="start" still={!!offline} title={offline ? w.notAnswering : w.opening} />;
    if (choosing) return (
      <Picker
        ai={state.ai}
        first={!state.confirmed}
        key="picker"
        name={state.name}
        onChats={setChats}
        onClose={() => setPicking(false)}
        onDone={() => { setPicking(false); opened.current = true; void refresh(); }}
        onSettings={() => setSettings(true)}
      />
    );
    return (
      <div className="flex h-full flex-col" key="board">
        <Header busy={busy} onChats={() => setPicking(true)} onRefresh={refresh} onSettings={() => setSettings(true)} onView={show} state={state} view={view} />
        <Notice busy={busy} offline={offline} onRetry={refresh} onSettings={() => setSettings(true)} state={state} />
        {!board ? <Reading detail={busy ? w.fewSeconds : w.pressRefresh} still={!busy} title={busy ? w.readingChats : w.nothingYet} /> : (
          <AnimatePresence mode="wait">
            {view === "weekly" ? <Weekly key="weekly" weeks={board.weekly} />
              : view === "focus" ? <Focus board={board} chosen={chosen} key="focus" onChoose={setChosen} onSent={refresh} reload={load} />
              : <Everything board={board} chosen={chosen} key="all" onChoose={setChosen} onSent={refresh} reload={load} />}
          </AnimatePresence>
        )}
      </div>
    );
  };

  return (
    <SpeechProvider value={w}>
      <Radar busy={busy} onPick={(id) => { if (choosing) return; setWeekly(false); setChosen(id); }} scene={scene} />
      {body()}
      <Settings
        onChanged={() => { void load(); void refresh(); }}
        onChats={choosing ? undefined : () => { setSettings(false); setPicking(true); }}
        onOpen={setSettings}
        open={settings}
      />
    </SpeechProvider>
  );
}
