"""A local page for choosing which chats must not be read.

Serves on 127.0.0.1 only, behind a random path token, and stops when the user
confirms. Chat names never leave the machine.
"""

import json
import secrets
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from . import chats

PAGE = r"""<!doctype html>
<html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>whatsapp-radar · Sohbet seçimi</title>
<style>
  :root { color-scheme: light dark; --bg:#f6f6f4; --card:#fff; --text:#1c1c1a; --dim:#6b6b66;
          --line:#e4e4df; --off:#c2362b; --off-bg:#fdeeee; --on:#1f8a4c; --accent:#1c1c1a; }
  @media (prefers-color-scheme: dark) {
    :root { --bg:#161615; --card:#1f1f1d; --text:#ececE8; --dim:#9a9a94; --line:#33332f;
            --off:#ff7b6e; --off-bg:#3a1f1d; --on:#5fd08f; --accent:#ececE8; } }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--text);
         font:15px/1.4 -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif; }
  header { position:sticky; top:0; z-index:2; background:var(--bg); border-bottom:1px solid var(--line); }
  .wrap { max-width:760px; margin:0 auto; padding:0 16px; }
  h1 { font-size:20px; margin:18px 0 4px; }
  .lead { color:var(--dim); margin:0 0 12px; }
  .bar { display:flex; gap:8px; flex-wrap:wrap; align-items:center; padding-bottom:12px; }
  input[type=search] { flex:1 1 220px; padding:9px 12px; font:inherit; border-radius:9px;
         border:1px solid var(--line); background:var(--card); color:var(--text); }
  .tabs { display:flex; border:1px solid var(--line); border-radius:9px; overflow:hidden; }
  .tabs button, .chip { font:inherit; padding:8px 12px; border:0; background:var(--card);
         color:var(--text); cursor:pointer; }
  .tabs button[aria-pressed=true], .chip[aria-pressed=true] { background:var(--accent); color:var(--bg); }
  .chip { border:1px solid var(--line); border-radius:9px; }
  ul { list-style:none; margin:12px 0 110px; padding:0; }
  li { display:flex; align-items:center; gap:12px; padding:10px 12px; margin-bottom:6px;
       background:var(--card); border:1px solid var(--line); border-radius:10px; cursor:pointer;
       user-select:none; }
  li:focus-visible { outline:2px solid var(--accent); outline-offset:1px; }
  li.off { background:var(--off-bg); border-color:var(--off); }
  .rank { width:34px; text-align:right; color:var(--dim); font-variant-numeric:tabular-nums; flex:none; }
  .main { flex:1; min-width:0; }
  .name { font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  li.off .name { text-decoration:line-through; }
  .meta { color:var(--dim); font-size:13px; }
  .state { flex:none; font-size:13px; font-weight:600; padding:4px 10px; border-radius:999px;
           border:1px solid currentColor; color:var(--on); min-width:92px; text-align:center; }
  li.off .state { color:var(--off); }
  footer { position:fixed; left:0; right:0; bottom:0; background:var(--card);
           border-top:1px solid var(--line); }
  footer .wrap { display:flex; align-items:center; gap:12px; padding-top:12px; padding-bottom:12px; }
  #summary { flex:1; }
  #saved { color:var(--dim); font-size:13px; }
  #done { font:inherit; font-weight:600; padding:10px 18px; border-radius:10px; border:0;
          background:var(--accent); color:var(--bg); cursor:pointer; }
  .empty { color:var(--dim); text-align:center; padding:40px 0; }
  .end { max-width:520px; margin:120px auto; text-align:center; padding:0 16px; }
</style></head><body>
<header><div class="wrap">
  <h1>Hangi sohbetler okunmasın?</h1>
  <p class="lead">Okunmasını istemediğin sohbete tıkla. Dokunmadıkların okunur. En çok yazıştıkların en üstte.</p>
  <div class="bar">
    <input id="q" type="search" placeholder="İsim ara…" autofocus>
    <div class="tabs" role="group" aria-label="Tür">
      <button data-kind="birebir" aria-pressed="true">Birebir</button>
      <button data-kind="grup" aria-pressed="false">Gruplar</button>
      <button data-kind="" aria-pressed="false">Hepsi</button>
    </div>
    <button class="chip" id="onlyOff" aria-pressed="false">Sadece okunmayacaklar</button>
  </div>
</div></header>
<div class="wrap"><ul id="list"></ul></div>
<footer><div class="wrap">
  <div id="summary"></div><span id="saved"></span>
  <button id="done">Onayla ve bitir</button>
</div></footer>
<script>
const chats = __DATA__;
const state = { kind: "birebir", q: "", onlyOff: false };
const list = document.getElementById("list");
const nf = new Intl.NumberFormat("tr-TR");
const fold = s => s.toLocaleLowerCase("tr-TR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i");
chats.forEach(c => c.key = fold(c.name));

function render() {
  const q = fold(state.q.trim());
  const shown = chats.filter(c => (!state.kind || c.kind === state.kind)
      && (!q || c.key.includes(q)) && (!state.onlyOff || c.off));
  list.replaceChildren();
  if (!shown.length) {
    const p = document.createElement("p"); p.className = "empty"; p.textContent = "Eşleşen sohbet yok.";
    list.append(p);
  }
  shown.forEach((c, i) => {
    const li = document.createElement("li");
    li.tabIndex = 0; li.className = c.off ? "off" : "";
    li.setAttribute("role", "switch"); li.setAttribute("aria-checked", String(!c.off));
    const rank = document.createElement("span"); rank.className = "rank"; rank.textContent = i + 1;
    const main = document.createElement("div"); main.className = "main";
    const name = document.createElement("div"); name.className = "name"; name.textContent = c.name;
    const meta = document.createElement("div"); meta.className = "meta";
    meta.textContent = nf.format(c.messages) + " mesaj · son " + c.last
        + (c.kind === "grup" ? " · grup" : "") + (c.archived ? " · arşivli" : "");
    main.append(name, meta);
    const st = document.createElement("span"); st.className = "state";
    st.textContent = c.off ? "Okunmayacak" : "Okunacak";
    li.append(rank, main, st);
    const toggle = () => { c.off = !c.off; save(); render(); };
    li.addEventListener("click", toggle);
    li.addEventListener("keydown", e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(); } });
    list.append(li);
  });
  const off = chats.filter(c => c.off).length;
  document.getElementById("summary").textContent =
      off + " sohbet okunmayacak · " + (chats.length - off) + " sohbet okunacak";
}

let timer;
function save() {
  const saved = document.getElementById("saved");
  saved.textContent = "Kaydediliyor…";
  clearTimeout(timer);
  timer = setTimeout(() => post("save").then(ok => saved.textContent = ok ? "Kaydedildi" : "Kaydedilemedi!"), 150);
}
function post(action) {
  return fetch(action, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ excluded: chats.filter(c => c.off).map(c => c.jid) }) })
    .then(r => r.ok).catch(() => false);
}

document.getElementById("q").addEventListener("input", e => { state.q = e.target.value; render(); });
document.querySelectorAll(".tabs button").forEach(b => b.addEventListener("click", () => {
  state.kind = b.dataset.kind;
  document.querySelectorAll(".tabs button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  render();
}));
document.getElementById("onlyOff").addEventListener("click", e => {
  state.onlyOff = !state.onlyOff; e.target.setAttribute("aria-pressed", String(state.onlyOff)); render();
});
document.getElementById("done").addEventListener("click", () => {
  const off = chats.filter(c => c.off).length;
  if (!confirm(off + " sohbet okunmayacak, kalan " + (chats.length - off) + " sohbet okunabilecek. Onaylıyor musun?")) return;
  clearTimeout(timer);
  post("confirm").then(ok => {
    if (!ok) { alert("Kaydedilemedi. Sayfayı kapatma, tekrar dene."); return; }
    document.body.innerHTML = '<div class="end"><h1>Tamamdır</h1><p class="lead">Seçimin kaydedildi ve onaylandı. Bu sekmeyi kapatabilirsin.</p></div>';
  });
});
render();
</script></body></html>
"""


def _payload(found: list[chats.Chat], marked: set[str]) -> str:
    rows = [
        {
            "jid": c.jid,
            "name": c.name,
            "kind": c.kind,
            "messages": c.messages,
            "last": f"{c.last:%d.%m.%Y}" if c.last else "?",
            "archived": c.archived,
            "off": c.jid in marked,
        }
        for c in sorted(found, key=lambda c: c.messages, reverse=True)
    ]
    # "<" is escaped so a chat name can never close the <script> block.
    return json.dumps(rows, ensure_ascii=False).replace("<", "\\u003c")


def serve(open_browser: bool = True, port: int = 0) -> str:
    """Run the picker until the user confirms. Returns the URL it was served on."""
    found = chats.list_chats()
    known = {c.jid for c in found}
    chats.write_chat_list(found)
    token = secrets.token_urlsafe(16)
    done = threading.Event()

    class Handler(BaseHTTPRequestHandler):
        def _allowed(self) -> bool:
            host = self.headers.get("Host", "")
            return host == f"127.0.0.1:{self.server.server_address[1]}" and self.path.startswith(f"/{token}/")

        def _reply(self, code: int, body: bytes = b"", kind: str = "text/plain") -> None:
            self.send_response(code)
            self.send_header("Content-Type", f"{kind}; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if not self._allowed() or self.path != f"/{token}/":
                return self._reply(404)
            page = PAGE.replace("__DATA__", _payload(found, chats.marked_jids()))
            self._reply(200, page.encode("utf-8"), "text/html")

        def do_POST(self):
            action = self.path.rsplit("/", 1)[-1]
            if not self._allowed() or action not in ("save", "confirm"):
                return self._reply(404)
            try:
                size = int(self.headers.get("Content-Length", "0"))
                excluded = set(json.loads(self.rfile.read(size))["excluded"]) & known
            except (ValueError, KeyError, TypeError):
                return self._reply(400)
            chats.write_chat_list(found, marked=excluded)
            if action == "confirm":
                chats.confirm()
                done.set()
            self._reply(200, b"ok")

        def log_message(self, *_args):  # request lines would put the token in logs
            pass

    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    url = f"http://127.0.0.1:{server.server_address[1]}/{token}/"
    threading.Thread(target=server.serve_forever, daemon=True).start()
    print(f"Seçim ekranı: {url}", flush=True)
    if open_browser:
        webbrowser.open(url)
    try:
        done.wait()
    except KeyboardInterrupt:
        pass
    finally:
        server.shutdown()
        server.server_close()
    return url
