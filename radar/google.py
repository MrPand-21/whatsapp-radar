"""Read-only access to my Gmail and Google Calendar.

Two scopes, both read-only: the radar cannot send, change or delete anything.
The OAuth client file (made once in Google Cloud) sits in the data folder,
outside the repo; the refresh token is kept in the macOS Keychain. Only two
things are ever fetched: mail I sent (who to, subject, the short snippet Gmail
shows in the list) and calendar events (title, time, guests).
"""

import base64
import hashlib
import json
import secrets
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer

from .llm import _context
from .paths import data_dir

SCOPES = "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.readonly"
KEYCHAIN_SERVICE = "whatsapp-radar-google"
MAX_MAILS = 400


class GoogleError(RuntimeError):
    pass


def client_path():
    return data_dir() / "google_client.json"


def _client() -> dict:
    try:
        raw = json.loads(client_path().read_text())
        return raw.get("installed") or raw["web"]
    except (OSError, ValueError, KeyError) as err:
        raise GoogleError("Google istemci dosyası yok ya da bozuk; `python3 -m radar google <dosya>` çalıştır.") from err


def _refresh_token() -> str:
    found = subprocess.run(["security", "find-generic-password", "-s", KEYCHAIN_SERVICE, "-w"],
                           capture_output=True, text=True)
    return found.stdout.strip() if found.returncode == 0 else ""


def connected() -> bool:
    return client_path().exists() and bool(_refresh_token())


def _post(url: str, fields: dict) -> dict:
    request = urllib.request.Request(url, data=urllib.parse.urlencode(fields).encode())
    try:
        with urllib.request.urlopen(request, timeout=30, context=_context()) as reply:
            return json.load(reply)
    except urllib.error.HTTPError as err:
        raise GoogleError(f"Google hatası {err.code}: {err.read()[:200]!r}") from err
    except (urllib.error.URLError, TimeoutError, ValueError) as err:
        raise GoogleError(f"Google'a ulaşılamadı: {err}") from err


EXPIRED = "Google izninin süresi dolmuş"


def connect(client_file: str | None = None) -> None:
    """Open Google's consent page and keep the refresh token.

    With a client file, that file is stored first; without one, the stored
    file is used again (to renew a permission that ran out).
    """
    if client_file:
        target = client_path()
        target.write_text(open(client_file, encoding="utf-8").read())
        target.chmod(0o600)
    url, finish = begin()
    webbrowser.open(url)
    finish()


def begin():
    """Start a login: returns (the consent page's address, a function that waits for the answer).

    The function blocks for up to five minutes, then stores the refresh token
    or raises GoogleError.
    """
    client = _client()

    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    state = secrets.token_urlsafe(16)
    got = {}

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            query = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            if query.get("state", [""])[0] == state:
                got.update(code=query.get("code", [""])[0], error=query.get("error", [""])[0])
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write("Tamam, izin alındı. Bu sekmeyi kapatabilirsin; pano kendini yeniler.".encode())

        def log_message(self, *_args):
            pass

    httpd = HTTPServer(("127.0.0.1", 0), Handler)
    httpd.timeout = 5
    deadline = time.time() + 300
    redirect = f"http://127.0.0.1:{httpd.server_address[1]}"
    url = client.get("auth_uri", "https://accounts.google.com/o/oauth2/auth") + "?" + urllib.parse.urlencode({
        "client_id": client["client_id"], "redirect_uri": redirect, "response_type": "code", "scope": SCOPES,
        "access_type": "offline", "prompt": "consent", "state": state,
        "code_challenge": challenge, "code_challenge_method": "S256",
    })

    def finish() -> None:
        try:
            while not got and time.time() < deadline:
                httpd.handle_request()
        finally:
            httpd.server_close()
        if not got.get("code"):
            raise GoogleError(f"İzin alınamadı: {got.get('error') or 'yanıt gelmedi'}")
        tokens = _post(client.get("token_uri", "https://oauth2.googleapis.com/token"), {
            "client_id": client["client_id"], "client_secret": client.get("client_secret", ""), "code": got["code"],
            "code_verifier": verifier, "grant_type": "authorization_code", "redirect_uri": redirect,
        })
        if not tokens.get("refresh_token"):
            raise GoogleError("Google kalıcı izin vermedi (refresh token yok).")
        subprocess.run(["security", "add-generic-password", "-U", "-s", KEYCHAIN_SERVICE, "-a", "whatsapp-radar",
                        "-w", tokens["refresh_token"]], check=True, capture_output=True)

    return url, finish


def disconnect() -> None:
    subprocess.run(["security", "delete-generic-password", "-s", KEYCHAIN_SERVICE], capture_output=True)
    client_path().unlink(missing_ok=True)


def access_token() -> str:
    client, refresh = _client(), _refresh_token()
    if not refresh:
        raise GoogleError("Google bağlı değil.")
    try:
        return _post(client.get("token_uri", "https://oauth2.googleapis.com/token"), {
            "client_id": client["client_id"], "client_secret": client.get("client_secret", ""),
            "refresh_token": refresh, "grant_type": "refresh_token",
        })["access_token"]
    except GoogleError as err:
        if "invalid_grant" in str(err):
            raise GoogleError(EXPIRED + "; panodaki düğmeyle ya da `python3 -m radar google --login` ile yenile.") from err
        raise


def _get(token: str, url: str, params: dict | None = None) -> dict:
    if params:
        url += "?" + urllib.parse.urlencode(params, doseq=True)
    request = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
    try:
        with urllib.request.urlopen(request, timeout=30, context=_context()) as reply:
            return json.load(reply)
    except urllib.error.HTTPError as err:
        raise GoogleError(f"Google hatası {err.code}: {err.read()[:200]!r}") from err
    except (urllib.error.URLError, TimeoutError, ValueError) as err:
        raise GoogleError(f"Google'a ulaşılamadı: {err}") from err


def sent_mail(token: str, since: float, known: set[str]) -> list[dict]:
    """Mail I sent after `since` that is not in `known`: id, ts, to, subject, snippet."""
    base = "https://gmail.googleapis.com/gmail/v1/users/me/messages"
    ids, page = [], None
    while len(ids) < MAX_MAILS:
        reply = _get(token, base, {"q": f"in:sent after:{int(since)}", "maxResults": 100,
                                   **({"pageToken": page} if page else {})})
        ids += [m["id"] for m in reply.get("messages", [])]
        page = reply.get("nextPageToken")
        if not page:
            break

    def one(mail_id):
        m = _get(token, f"{base}/{mail_id}", {"format": "metadata", "metadataHeaders": ["To", "Cc", "Subject", "Date"]})
        head = {h["name"].lower(): h["value"] for h in m.get("payload", {}).get("headers", [])}
        return {"id": mail_id, "ts": int(m.get("internalDate", 0)) / 1000,
                "to": ", ".join(x for x in (head.get("to"), head.get("cc")) if x)[:300],
                "subject": head.get("subject", "")[:200], "snippet": m.get("snippet", "")[:250]}

    with ThreadPoolExecutor(max_workers=6) as pool:
        return list(pool.map(one, [i for i in ids if i not in known]))


def _when(point: dict) -> float:
    if "dateTime" in point:
        return datetime.fromisoformat(point["dateTime"].replace("Z", "+00:00")).timestamp()
    return datetime.fromisoformat(point.get("date", "1970-01-01")).replace(tzinfo=timezone.utc).timestamp()


def events(token: str, start: float, end: float) -> list[dict]:
    """Events of my own calendars between two moments: id, ts, created, title, people."""
    base = "https://www.googleapis.com/calendar/v3"
    iso = lambda ts: datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")  # noqa: E731
    out = []
    for cal in _get(token, f"{base}/users/me/calendarList", {"minAccessRole": "writer"}).get("items", []):
        page = None
        while True:
            reply = _get(token, f"{base}/calendars/{urllib.parse.quote(cal['id'], safe='')}/events", {
                "timeMin": iso(start), "timeMax": iso(end), "singleEvents": "true", "maxResults": 250,
                **({"pageToken": page} if page else {})})
            for e in reply.get("items", []):
                if e.get("status") == "cancelled" or "start" not in e:
                    continue
                people = ", ".join(a.get("displayName") or a.get("email", "") for a in e.get("attendees", [])
                                   if not a.get("self"))
                created = e.get("created")
                out.append({"id": e["id"], "ts": _when(e["start"]), "title": e.get("summary", "")[:200],
                            "people": people[:300],
                            "created": datetime.fromisoformat(created.replace("Z", "+00:00")).timestamp() if created else 0})
            page = reply.get("nextPageToken")
            if not page:
                break
    return out
