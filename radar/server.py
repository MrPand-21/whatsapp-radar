"""The report as a local page with buttons: mark a chat handled, undo, refresh.

Serves on 127.0.0.1 only, behind a random path token kept in settings.json, so
the address stays the same between runs. The page is drawn from our own
database on every load. Nothing here talks to WhatsApp.
"""

import hashlib
import json
import plistlib
import secrets
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from . import chats, google, page, report, store
from .paths import data_dir

PORT = 8377
DAILY_HOUR = 9
LABEL = "local.whatsapp-radar"


def token() -> str:
    """The secret part of the page's address, created once."""
    settings = chats._settings()
    if not settings.get("server_token"):
        settings["server_token"] = secrets.token_urlsafe(16)
        path = chats.settings_path()
        path.write_text(json.dumps(settings, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        path.chmod(0o600)
    return settings["server_token"]


def chat_id(jid: str) -> str:
    """What the page calls a chat: a hash, so phone numbers stay out of the page."""
    return hashlib.sha256(jid.encode()).hexdigest()[:16]


def render_live() -> str:
    now = time.time()
    with closing(store.connect()) as db:
        data = report.load(db, now)
    for person in data["waiting"] + data["quiet"] + data["mine"] + data["groups"] + data["extra"]:
        person["id"] = chat_id(person["jid"])
    return page.render(data, now, live=True)


def set_resolved(wanted_id: str, on: bool) -> bool:
    """Mark a chat handled (until its next message) or undo that. False if unknown."""
    with closing(store.connect()) as db:
        for jid, last_ts in db.execute("SELECT jid, last_ts FROM chats"):
            if chat_id(jid) == wanted_id:
                if on:
                    db.execute("INSERT OR REPLACE INTO resolved VALUES (?,?,?)", (jid, last_ts, time.time()))
                else:
                    db.execute("DELETE FROM resolved WHERE chat_jid = ?", (jid,))
                db.execute("DELETE FROM items WHERE chat_jid = ?", (jid,))   # the whole chat was decided
                db.commit()
                return True
    return False


KINDS = {"todo", "promise", "plan", "owed"}
STATUSES = {"done", "later", "open", ""}   # open: "still open", against proof from mail or calendar


def set_item(wanted_id: str, kind: str, status: str, text: str) -> bool:
    """Mark one thing in a chat as done or "I will get back to it"; '' removes the mark."""
    if kind not in KINDS or status not in STATUSES:
        return False
    with closing(store.connect()) as db:
        for jid, last_ts in db.execute("SELECT jid, last_ts FROM chats WHERE excluded = 0"):
            if chat_id(jid) == wanted_id:
                if status:
                    db.execute("INSERT OR REPLACE INTO items VALUES (?,?,?,?,?,?)",
                               (jid, kind, status, text[:300], last_ts, time.time()))
                else:
                    db.execute("DELETE FROM items WHERE chat_jid = ? AND kind = ?", (jid, kind))
                db.commit()
                return True
    return False


_busy = threading.Lock()


def refresh(use_llm: bool = True) -> dict | None:
    """Read WhatsApp's database again and have Gemma look at what changed.

    Returns None if a refresh is already running.
    """
    if not _busy.acquire(blocking=False):
        return None
    try:
        store.ingest()
        _path, data = report.build(use_llm=use_llm)
        return {"asked": data.get("llm_asked", 0), "error": data.get("llm_error") or ""}
    finally:
        _busy.release()


_login = {"url": None}


def google_login(use_llm: bool = True) -> str:
    """Start renewing the Google permission; returns the consent page for the browser to open.

    A thread waits for the answer, then refreshes, which clears the warning.
    """
    if _login["url"]:
        return _login["url"]
    url, finish = google.begin()
    _login["url"] = url

    def wait():
        try:
            finish()
            with closing(store.connect()) as db:
                db.execute("DELETE FROM meta WHERE key = 'google_error'")
                db.commit()
            refresh(use_llm)
        except Exception as err:
            print(f"Google izni yenilenemedi: {err}", file=sys.stderr, flush=True)
        finally:
            _login["url"] = None

    threading.Thread(target=wait, daemon=True).start()
    return url


def google_expired() -> bool:
    with closing(store.connect()) as db:
        row = db.execute("SELECT value FROM meta WHERE key = 'google_error'").fetchone()
    return bool(row and row[0].startswith(google.EXPIRED))


def run_daily(use_llm: bool = True, stop: threading.Event | None = None) -> None:
    """Refresh once a day, at the first minute past DAILY_HOUR that the Mac is awake."""
    stop = stop or threading.Event()
    done = None
    while not stop.wait(60):
        now = datetime.now()
        if now.hour >= DAILY_HOUR and done != now.date():
            done = now.date()
            try:
                refresh(use_llm)
            except Exception as err:            # tried again tomorrow, or on the next page load
                print(f"{now:%Y-%m-%d %H:%M} günlük yenileme başarısız: {err}", file=sys.stderr, flush=True)


def running_url() -> str | None:
    """The address of a radar server already on the usual port, if there is one."""
    url = f"http://127.0.0.1:{PORT}/{token()}/"
    try:
        # /ping answers at once, also while the page is busy refreshing.
        with urllib.request.urlopen(url + "ping", timeout=5) as reply:
            return url if reply.status == 200 else None
    except (urllib.error.URLError, OSError):
        return None


def plist_path() -> Path:
    return Path.home() / "Library" / "LaunchAgents" / f"{LABEL}.plist"


def install() -> Path:
    """Have macOS keep the server running in the background, from login on."""
    log = str(data_dir() / "server.log")
    path = plist_path()
    path.parent.mkdir(exist_ok=True)
    path.write_bytes(plistlib.dumps({
        "Label": LABEL,
        "ProgramArguments": [sys.executable, "-m", "radar", "serve"],
        "WorkingDirectory": str(Path(__file__).resolve().parent.parent),
        "RunAtLoad": True, "KeepAlive": True, "ThrottleInterval": 30,
        "StandardOutPath": log, "StandardErrorPath": log,
    }))
    uninstall(keep_file=True)
    subprocess.run(["launchctl", "load", "-w", str(path)], check=True)
    return path


def uninstall(keep_file: bool = False) -> None:
    path = plist_path()
    if path.exists():
        subprocess.run(["launchctl", "unload", str(path)], capture_output=True)
        if not keep_file:
            path.unlink()


def make_server(port: int = PORT, use_llm: bool = True) -> tuple[ThreadingHTTPServer, str]:
    secret = token()

    class Handler(BaseHTTPRequestHandler):
        def _allowed(self) -> bool:
            host = self.headers.get("Host", "")
            return host == f"127.0.0.1:{self.server.server_address[1]}" and self.path.startswith(f"/{secret}/")

        def _reply(self, code: int, body: bytes = b"", kind: str = "text/plain") -> None:
            self.send_response(code)
            self.send_header("Content-Type", f"{kind}; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self._allowed() and self.path == f"/{secret}/ping":
                return self._reply(200, b"ok")
            if not self._allowed() or self.path != f"/{secret}/":
                return self._reply(404)
            self._reply(200, render_live().encode("utf-8"), "text/html")

        def do_POST(self):
            action = self.path.rsplit("/", 1)[-1]
            # The custom header keeps other web pages from posting here.
            if not self._allowed() or self.headers.get("X-Radar") != "1":
                return self._reply(404)
            try:
                size = int(self.headers.get("Content-Length", "0"))
                body = json.loads(self.rfile.read(size) or b"{}")
            except ValueError:
                return self._reply(400)
            if action == "resolve":
                ok = set_resolved(str(body.get("id", "")), bool(body.get("on")))
                return self._reply(200 if ok else 404, b"ok" if ok else b"")
            if action == "google-login":
                try:
                    return self._reply(200, json.dumps({"url": google_login(use_llm)}).encode(), "application/json")
                except google.GoogleError as err:
                    return self._reply(500, str(err).encode("utf-8"))
            if action == "google-state":
                return self._reply(200, json.dumps({"expired": google_expired()}).encode(), "application/json")
            if action == "item":
                ok = set_item(str(body.get("id", "")), str(body.get("kind", "")), str(body.get("status", "")),
                              str(body.get("text", "")))
                return self._reply(200 if ok else 404, b"ok" if ok else b"")
            if action == "refresh":
                try:
                    result = refresh(use_llm)
                except Exception as err:   # shown on the page instead of killing the server
                    return self._reply(500, str(err).encode("utf-8"))
                if result is None:
                    return self._reply(409, "zaten yenileniyor".encode())
                return self._reply(200, json.dumps(result).encode(), "application/json")
            self._reply(404)

        def log_message(self, *_args):  # request lines would put the token in logs
            pass

    try:
        server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    except OSError:
        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)   # the usual port is taken
    return server, f"http://127.0.0.1:{server.server_address[1]}/{secret}/"
