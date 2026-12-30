"""Runs the old Python engine and the Blood engine on the same made-up WhatsApp database and compares them.

    python3 backend/tests/parity.py build/radar
Never touches real WhatsApp data or a real model: `claude` is replaced by a script with canned answers.
"""
import json, os, random, re, sqlite3, stat, subprocess, sys, tempfile, time
from contextlib import closing
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(REPO), str(REPO / "tests")]
BIN = str(Path(sys.argv.pop(1)).resolve())
os.umask(0o077)   # as the Mac app does
root = Path(tempfile.mkdtemp(prefix="radar-parity-"))
src, py, bl = root / "src", root / "py", root / "blood"
src.mkdir()
os.environ["WA_RADAR_SOURCE"] = str(src)

DDL = """
PRAGMA journal_mode = WAL;
CREATE TABLE ZWACHATSESSION (Z_PK INTEGER PRIMARY KEY, ZCONTACTJID VARCHAR, ZPARTNERNAME VARCHAR, ZSESSIONTYPE INTEGER,
  ZARCHIVED INTEGER, ZREMOVED INTEGER, ZUNREADCOUNT INTEGER);
CREATE TABLE ZWAMESSAGE (Z_PK INTEGER PRIMARY KEY, ZCHATSESSION INTEGER, ZMESSAGEDATE TIMESTAMP, ZTEXT VARCHAR,
  ZISFROMME INTEGER DEFAULT 0, ZMESSAGETYPE INTEGER DEFAULT 0, ZGROUPMEMBER INTEGER, ZMEDIAITEM INTEGER);
CREATE INDEX a ON ZWAMESSAGE (ZCHATSESSION);
CREATE TABLE ZWAGROUPMEMBER (Z_PK INTEGER PRIMARY KEY, ZMEMBERJID VARCHAR, ZFIRSTNAME VARCHAR);
CREATE TABLE ZWAMEDIAITEM (Z_PK INTEGER PRIMARY KEY, ZTITLE VARCHAR, ZMETADATA BLOB);
CREATE TABLE ZWAPROFILEPUSHNAME (ZJID VARCHAR, ZPUSHNAME VARCHAR);
CREATE TABLE ZWAMESSAGEINFO (Z_PK INTEGER PRIMARY KEY, ZMESSAGE INTEGER, ZRECEIPTINFO BLOB);
CREATE INDEX b ON ZWAMESSAGEINFO (ZMESSAGE);
"""

def varint(n):
    out = b""
    while n > 127: out += bytes([n & 127 | 128]); n >>= 7
    return out + bytes([n])
def f(n, v):
    return varint(n << 3) + varint(v) if isinstance(v, int) else varint(n << 3 | 2) + varint(len(v)) + v

rnd = random.Random(int(os.environ.get("SEED", "7")))
now = time.time()
apple = now - 978307200
names = ["Ayşe Yılmaz", "Bob <b>", "Çağrı Öz", "Işıl Şen 🚀", "+90 555 000 11 22", "Deniz `x`", "", None, "Ali Kemal Demirci", "Ali Demirci",
         "Zoë Müller", "‪+44 7700 900123‬", "Mert Can", "Pia", "Quinn Fox"]
wa = sqlite3.connect(src / "ChatStorage.sqlite")
wa.executescript(DDL)
pk = 0
sessions = []
for i in range(1, 91):
    group = i % 4 == 0
    jid = f"90000{i:05d}" + ("-1@g.us" if group else "@s.whatsapp.net")
    sessions.append((i, jid, group))
    wa.execute("INSERT INTO ZWACHATSESSION VALUES (?,?,?,?,?,?,?)",
               (i, jid, f"{names[i % len(names)] or ''} {i}".strip() if i % 9 else names[i % len(names)], rnd.choice([1, 4]) if group else 0,
                int(i % 17 == 0), int(i % 23 == 0), rnd.randint(0, 5)))
    if i % 5 == 0: wa.execute("INSERT INTO ZWAPROFILEPUSHNAME VALUES (?,?)", (jid, f"Push {i}"))
    wa.execute("INSERT INTO ZWAGROUPMEMBER VALUES (?,?,?)", (i, jid, "First" if i % 2 else ""))
    age = rnd.choice([0.2, 1.5, 3, 5, 10, 20, 35, 50, 70, 100]) * 86400 + rnd.random() * 9999
    for k in range(rnd.choice([1, 3, 8, 45, 130])):
        pk += 1
        kind = rnd.choice([0] * 12 + [1, 2, 3, 6, 7, 8, 15, 46, 59, 59])
        media = None
        if kind in (1, 2, 8, 59):
            media = pk
            meta = f(87, f(1, f(1, rnd.randint(0, 1)) + f(2, rnd.choice([0, 1, 4, 5])) + f(3, rnd.choice([0, 0, 20, 90, 150, 4000])))) if kind == 59 else None
            wa.execute("INSERT INTO ZWAMEDIAITEM VALUES (?,?,?)", (pk, rnd.choice([None, "caption  é"]), meta))
        when = apple - age - k * rnd.choice([1, 60, 5000, 90000])
        wa.execute("INSERT INTO ZWAMESSAGE VALUES (?,?,?,?,?,?,?,?)",
                   (pk, i, round(when) if k % 7 == 0 else when, rnd.choice(["hi", " çok  iyi\nmi?", "x" * 300, "", None, "ok 👍"]), rnd.randint(0, 1), kind,
                    rnd.randint(1, 95) if group else None, media))
        if rnd.random() < 0.3:
            parts = b"".join(f(1, f(1, b"id") + (f(2, b"who") if rnd.random() < .6 else b"") + f(3, rnd.choice(["❤️", "👍", ""]).encode())) for _ in range(2))
            wa.execute("INSERT INTO ZWAMESSAGEINFO (ZMESSAGE, ZRECEIPTINFO) VALUES (?,?)", (pk, rnd.choice([f(7, parts), f(7, f(2, f(2, "🙏".encode()))), b"\xff\xff"])))
wa.commit()

def answer(prompt):
    """The same canned verdict for both engines, chosen by the chat's name."""
    name = re.search(r'"([^"]*)"\) son mesajları|messages of a WhatsApp group \("(.*?)"\)|diğerleri (.*?) adlı|others are from (.*?)\.\n', prompt)
    name = next(x for x in name.groups() if x is not None)
    name = name.replace('(isimsiz)', '(no name)')
    r = random.Random(name)
    if "grubunun" in prompt or "WhatsApp group" in prompt:
        return {"bana_soruldu": r.choice(["evet", "hayir"]), "kim": "Dana", "ne": "come", "konu": "t"}
    return {"durum": r.choice(["cevap_bekliyor", "kapanmis", "belirsiz", "odd"]), "konu": "topic " + name, "beklenen": r.choice(["", "write " * 80]),
            "oncelik": r.choice(["yuksek", "orta", "dusuk", None]), "ilgili_kisi": r.choice(["", "Mert Can 12", "Ali Demirci"]), "telefon": r.choice(["", "90000 00001 0"]),
            "soz": r.choice(["", "", "promised"]), "plan": r.choice(["", "", "plan"]), "onlarin_sozu": r.choice(["", "owes"]), "isim": r.choice(["", "Veli", "Ben", "A1"])}

fake = root / "claude"
fake.write_text(f"#!{sys.executable}\nimport sys, re, json, random, os\n" + __import__("inspect").getsource(answer) + f"""
p = sys.stdin.read()
open({str(root / 'log')!r}, 'a').write(json.dumps({{"argv": sys.argv[1:], "prompt": p, "env": sorted(os.environ)}}) + "\\n")
print(json.dumps({{"is_error": False, "result": "Sure:\\n```json\\n" + json.dumps(answer(p)) + "\\n```"}}))
""")
fake.chmod(0o755)

off = {j for i, j, _ in sessions if i % 7 == 0}
from radar import chats, page, report, server, store
os.environ["WA_RADAR_DATA"] = str(py)
chats.write_chat_list(chats.list_chats(), marked=off)
chats.confirm(); chats.set_my_name("Onur")
chats.set_label(sessions[0][1], name="Labelled", bot=True)
settings = json.dumps({**json.loads((py / "settings.json").read_text()), "claude_agreed_at": "yes"}); listing = (py / "chats.md").read_text()
os.environ["WA_RADAR_DATA"] = str(bl)
bl.mkdir(mode=0o700); (bl / "settings.json").write_text(settings); (bl / "chats.md").write_text(listing)

os.environ["WA_RADAR_DATA"] = str(py)
asked = []
t = time.time(); store.ingest()
report.build(now, ask=lambda p: asked.append(p) or json.dumps(answer(p)))
print(f"python {time.time() - t:.1f}s, asked {len(asked)}")
env = {**os.environ, "WA_RADAR_DATA": str(bl), "WA_RADAR_CLAUDE": str(fake), "ANTHROPIC_API_KEY": "must-not-leak"}
t = time.time(); r = subprocess.run([BIN, "refresh"], env=env, capture_output=True, text=True)
print(f"blood {time.time() - t:.1f}s, exit {r.returncode} {r.stderr[-300:]}")
print((bl / "progress.json").read_text())
log = [json.loads(x) for x in (root / "log").read_text().splitlines()]

# The same marks on both sides.
for d in (py, bl):
    with closing(sqlite3.connect(d / "radar.db")) as db:
        rows = db.execute("SELECT jid, last_ts FROM chats WHERE excluded = 0 ORDER BY jid").fetchall()
        for n, (jid, last) in enumerate(rows[:40]):
            if n % 5 == 0: db.execute("INSERT INTO resolved VALUES (?,?,?)", (jid, last, now))
            elif n % 2: db.execute("INSERT INTO items VALUES (?,?,?,?,?,?)", (jid, ["todo", "promise", "plan", "owed"][n % 4], ["later", "done", "later"][n % 3], "mark", last - (n % 11 == 0) * 50, now - (n % 4) * 100))
        db.commit()

with closing(store.connect()) as db:
    data = report.load(db, now)
    for p in data["waiting"] + data["quiet"] + data["mine"] + data["groups"] + data["extra"]: p["id"] = server.chat_id(p["jid"])
    old = page.people(data)
    weekly = data["weekly"]
new = json.loads(subprocess.run([BIN, "state"], env=env, capture_output=True, text=True, check=True).stdout)

PH = {"fotoğraf": "photo", "sesli mesaj": "voice message", "belge": "document", "çıkartma": "sticker", "anket": "poll"}
def text(x, call):
    if call: return "call"
    m = re.match(r"\[(.*?)\]", x)
    return x.replace(m[1], PH.get(m[1], m[1]), 1) if m else x
def key_old(p):
    return (p["group"], p["name"].replace("(isimsiz)", "(no name)"), p["topic"].replace("(isimsiz)", "(no name)"), p["todo"].strip(), p["promise"] if "promise" in p else "", p.get("plan", ""), p.get("owed", ""),
            p["excluded"], p.get("resolved", False), p["level"], tuple(sorted((p.get("items") or {}).items())),
            tuple((m["t"], m["me"], text(m["x"], m["call"]), m["r"], m.get("s", "").replace("(isimsiz)", "(no name)")) for m in p["preview"]))
def key_new(p):
    return (p["group"], p["name"], p["topic"], p["todo"].strip(), p["promise"], p["plan"], p["owed"], p["excluded"], p["resolved"], p["level"],
            tuple(sorted((k, v) for k, v in p["marks"].items() if v)),
            tuple((time.strftime("%H:%M", time.localtime(m["ts"])), m["me"], text(m["text"], m["call"]), m["reaction"], m["sender"]) for m in p["preview"]))
a, b = [key_old(p) for p in old], [key_new(p) for p in new["people"]]
bad = 0
for x, y in zip(sorted(a, key=str), sorted(b, key=str)):
    if x == y: continue
    bad += 1
    if bad < 9:
        for i, (l, r) in enumerate(zip(x, y)):
            if l == r: continue
            if i < 11: print(x[1], "field", i, repr(l)[:80], "|", repr(r)[:80])
            else: print(x[1], "messages", len(l), len(r), [(q, w) for q, w in zip(l, r) if q != w][:2])
order = [x[1] for x in a if x in b] == [x[1] for x in b if x in a]
wk = [(w["people"], w["new"], w["sent"], w["recv"], w["reply"] if w["reply"] is not None else -1) for w in weekly] == [(w["people"], w["fresh"], w["sent"], w["received"], w["reply"]) for w in new["weekly"]]
sent = " ".join(x["prompt"] for x in log)
checks = {
    "same people": bad == 0 and len(a) == len(b), "same order": order, "same weekly numbers": wk, "same number asked": len(asked) == len(log),
    "no api key passed on": all("ANTHROPIC_API_KEY" not in x["env"] for x in log), "no chat text in arguments": all("WhatsApp chat." not in " ".join(x["argv"]) for x in log),
    "no copy left": not list(bl.glob("snap-*")), "private files": all(stat.S_IMODE(p.stat().st_mode) & 0o077 == 0 for p in bl.iterdir()),
    "database sound": sqlite3.connect(bl / "radar.db").execute("PRAGMA integrity_check").fetchone()[0] == "ok",
    "excluded text not stored": sqlite3.connect(bl / "radar.db").execute(f"SELECT count(*) FROM messages WHERE chat_jid IN ({','.join('?' * len(off))})", list(off)).fetchone()[0] == 0,
}

import urllib.error, urllib.request
web = root / "web"; (web / "assets").mkdir(parents=True); (web / "index.html").write_text("<title>x</title>"); (web / "assets/a.js").write_text("1")
(root / "secret.txt").write_text("no")
(bl / "settings.json").write_text(json.dumps({"labels": {"x": {"name": "kept"}}}))
vault = root / "vault.json"; vault.write_text("{}")
(root / "security").write_text(f"""#!{sys.executable}
import sys, json, shlex
p = {str(vault)!r}; v = json.load(open(p)); a = sys.argv[1:]
open({str(root / 'argv')!r}, 'a').write(json.dumps(a) + "\\n")
if a == ["-i"]: a = shlex.split(sys.stdin.read())
s = a[a.index("-s") + 1]
if a[0].startswith("add"): v[s] = a[a.index("-w") + 1]
elif a[0].startswith("delete"): v.pop(s, None)
elif s in v: print(v[s])
else: sys.exit(44)
json.dump(v, open(p, "w"))
""")
(root / "curl").write_text(f"#!{sys.executable}\nimport sys, re, json, random, os\n" + __import__("inspect").getsource(answer) + f"""
raw = sys.stdin.read(); c = {{}}
for line in raw.splitlines():
    k, v = line.split(" = ", 1); c.setdefault(k, []).append(re.sub(r"\\\\(.)", r"\\1", v[1:-1]))
open({str(root / 'argv')!r}, 'a').write(json.dumps(sys.argv[1:]) + "\\n"); open({str(root / 'config')!r}, 'w').write(raw)
b = json.loads(c["data-raw"][0]); p = b["messages"][0]["content"]; url = c["url"][0]
open({str(root / 'calls')!r}, 'a').write(json.dumps({{"url": url, "headers": c["header"], "model": b["model"], "prompt": p}}) + "\\n")
if "badbadbad" in raw: print(json.dumps({{"error": {{"message": "invalid key"}}}}) + "\\n401", end=""); sys.exit()
t = json.dumps(answer(p)) if "connection test" not in p else '{{"ok": true}}'
print(json.dumps({{"choices": [{{"message": {{"content": "```json\\n" + t + "```"}}}}]}} if "bedrock" in url else {{"stop_reason": "end_turn", "content": [{{"type": "thinking", "thinking": ""}}, {{"type": "text", "text": t}}]}}) + "\\n200", end="")
""")
for x in ("security", "curl"): (root / x).chmod(0o755)
env |= {"WA_RADAR_SECURITY": str(root / "security"), "WA_RADAR_CURL": str(root / "curl")}
srv = subprocess.Popen([BIN, "serve", str(web)], env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
url = srv.stdout.readline().strip()
def call(path, body=None, headers=None, base=None):
    req = urllib.request.Request((base or url) + path, data=None if body is None else json.dumps(body).encode(), headers=headers if headers is not None else ({"X-Radar": "1"} if body is not None else {}))
    try:
        with urllib.request.urlopen(req, timeout=20) as r: return r.status, r.read().decode()
    except urllib.error.HTTPError as e: return e.code, e.read().decode()
state = lambda: json.loads(call("api/state")[1])
first = state()
rows = json.loads(call("api/chats")[1])
ids = {server.chat_id(j) for j in off}
import inspect
checks["server: page and assets"] = call("")[0] == 200 and call("assets/a.js") == (200, "1") and call("ping")[1] == "ok"
strangers = [call("", base=re.sub(r"/[^/]+/$", "/wrong/", url))[0], call("api/state", headers={"Host": "evil.example"})[0], call("api/refresh", {}, headers={})[0], call("assets/..%2f..%2fsecret.txt")[0], call("assets/%2e%2e")[0]]
checks[f"server: strangers are refused {strangers}"] = all(c in (400, 404) for c in strangers)
checks["server: nothing read before consent"] = not first["confirmed"] and first["board"] is None and call("api/refresh", {})[0] == 409
checks["server: numbers never on the page"] = "@s.whatsapp" not in json.dumps(rows) + json.dumps(first)
checks["server: never-read list carried over"] = {r["id"] for r in rows if r["off"]} == ids - {server.chat_id(j) for j in off if server.chat_id(j) not in {r["id"] for r in rows}}
extra = next(r["id"] for r in rows if not r["off"])
call("api/chats", {"off": [r["id"] for r in rows if r["off"]] + [extra], "confirm": True, "name": "Onur"})
now_state = state()
kept = json.loads((bl / "settings.json").read_text())
checks["server: consent saved, other settings kept"] = now_state["confirmed"] and now_state["name"] == "Onur" and kept["labels"]["x"]["name"] == "kept"
jid = next(j for _, j, _ in sessions if server.chat_id(j) == extra)
gone = lambda: sqlite3.connect(bl / "radar.db").execute("SELECT count(*) FROM messages WHERE chat_jid = ?", (jid,)).fetchone()[0]
checks["server: excluding deletes stored text at once"] = gone() == 0 and call("api/refresh", {})[0] == 200
for _ in range(100):
    st = state(); saw = st["progress"]["pid"] != first["progress"]["pid"] and not st["running"]
    if saw: break
    time.sleep(0.05)
checks["server: refresh runs beside the page"] = saw and st["progress"]["code"] == "" and st["board"] is not None and gone() == 0
who = next(p for p in st["board"]["people"] if p["group"] == "open")
call("api/item", {"id": who["id"], "kind": "todo", "status": "later", "text": "x"})
m1 = next(p for p in state()["board"]["people"] if p["id"] == who["id"])["marks"]["todo"]
call("api/resolve", {"id": who["id"], "on": True})
m2 = next(p for p in state()["board"]["people"] if p["id"] == who["id"])
checks["server: marks"] = m1 == "later" and m2["group"] == "closed" and m2["marks"]["todo"] == "" and call("api/item", {"id": who["id"], "kind": "odd", "status": "done", "text": ""})[0] == 404 and call("api/item", [1])[0] == 400
with closing(sqlite3.connect(src / "ChatStorage.sqlite")) as db:
    db.execute("ALTER TABLE ZWACHATSESSION ADD COLUMN ZCONTACTIDENTIFIER VARCHAR"); db.commit()
    top = db.execute("SELECT max(Z_PK) FROM ZWAMESSAGE").fetchone()[0]
    with closing(sqlite3.connect(bl / "radar.db")) as own:
        one, two, group = (own.execute(f"SELECT jid FROM chats WHERE excluded = 0 AND jid LIKE '%{k}' ORDER BY jid LIMIT 1 OFFSET {n}").fetchone()[0] for k, n in (("@s.whatsapp.net", 0), ("@s.whatsapp.net", 1), ("@g.us", 0)))
        hidden = "77700011122233" + "@lid"
        own.execute("UPDATE chats SET jid = ? WHERE jid = ?", (hidden, two)); own.commit()
    db.execute("UPDATE ZWACHATSESSION SET ZCONTACTJID = ?, ZCONTACTIDENTIFIER = ? WHERE ZCONTACTJID = ?", (hidden, two, two)); db.commit()
    to = {k: call("api/reply", {"id": server.chat_id(k)}) for k in (one, hidden, group, jid)}
    said = lambda k, text="ok then", after=top: json.loads(call("api/sent", {"id": server.chat_id(k), "after": after, "text": text})[1] or "null")
    before_it = said(one)
    db.execute("INSERT INTO ZWAMESSAGE (Z_PK, ZCHATSESSION, ZMESSAGEDATE, ZTEXT, ZISFROMME, ZMESSAGETYPE) SELECT ?, Z_PK, ?, 'ok then', 1, 0 FROM ZWACHATSESSION WHERE ZCONTACTJID = ?", (top + 1, apple, one)); db.commit()
    checks["reply: right number, none for groups, excluded chats refused"] = [json.loads(to[k][1]).get("phone") for k in (one, hidden, group)] == [one.split("@")[0], two.split("@")[0], ""] and to[jid][0] == 404
    checks["reply: only said to be sent when WhatsApp has it"] = [before_it, said(one), said(one, "other"), said(one, after=top + 1), said(hidden)] == [False, True, False, False, False] and not list(bl.glob("snap-*"))
    db.execute("DELETE FROM ZWAMESSAGE WHERE Z_PK > ?", (top,)); db.commit()
def settled(before):
    for _ in range(200):
        s = state()
        if s["progress"]["pid"] != before and not s["running"]: return s
        time.sleep(0.05)
def forget_answers():
    with closing(sqlite3.connect(bl / "radar.db")) as db: db.execute("DELETE FROM analysis"); db.execute("DELETE FROM group_analysis"); db.commit()
judged = lambda: sqlite3.connect(bl / "radar.db").execute("SELECT * FROM analysis ORDER BY chat_jid").fetchall()
want = judged(); good = {"claude": "sk-ant" + "-api03-goodgoodgoodgood", "gemma": "ABSKgoodgoodgoodgood+/=="}
for ai, host, model in (("claude", "https://api.anthropic.com/v1/messages", "claude-sonnet-5-6"), ("gemma", "https://bedrock-mantle.eu-central-1.api.aws/openai/v1/chat/completions", "google.gemma-4-31b")):
    none = call("api/settings", {"ai": ai}); bad = call("api/settings", {"ai": ai, "key": good[ai].replace("goodgoodgood", "badbadbadbad")})
    held = state()["ai"]; kept_bad = json.loads(vault.read_text())
    yes = call("api/settings", {"ai": ai, "key": good[ai]}); seen = json.loads(call("api/settings")[1])
    (root / "calls").write_text(""); forget_answers(); before = state()["progress"]["pid"]; call("api/refresh", {}); s = settled(before)
    calls = [json.loads(x) for x in (root / "calls").read_text().splitlines()]
    checks[f"{ai}: key asked for, bad key refused and not kept"] = json.loads(none[1])["code"] == "no_key" and json.loads(bad[1])["code"] == "bad_key" and held != ai and not any("badbad" in x for x in kept_bad.values())
    checks[f"{ai}: key kept, never shown"] = yes[0] == 200 and seen["ai"] == ai and seen[ai + "_key"] and good[ai] not in json.dumps(seen) + (root / "argv").read_text() + (bl / "settings.json").read_text()
    checks[f"{ai}: same answers as Claude Code"] = s["progress"]["code"] == "" and set(judged()) <= set(want) and len(judged()) > 10 and len(calls) > 10 and all(x["url"] == host and x["model"] == model for x in calls)
(root / "calls").write_text(""); before = state()["progress"]["pid"]
call("api/settings", {"lang": "tr"}); cleared = judged() == []; call("api/refresh", {}); s = settled(before)
checks["language: summaries are asked for again in Turkish"] = cleared and s["lang"] == "tr" and len(judged()) > 10 and all("in Turkish" in json.loads(x)["prompt"] for x in (root / "calls").read_text().splitlines())
call("api/settings", {"view": "focus", "ai": "claude_code", "forget": "gemma", "lang": "en"}); s = state()
checks["settings: view kept, key forgotten"] = s["view"] == "focus" and s["ai"] == "claude_code" and not json.loads(call("api/settings")[1])["gemma_key"]
fake.write_text("#!/bin/sh\ncat >/dev/null\necho '{\"is_error\":true,\"result\":\"Not logged in. Please run /login\"}'\n")
with closing(sqlite3.connect(bl / "radar.db")) as db: db.execute("DELETE FROM analysis"); db.commit()
subprocess.run([BIN, "refresh"], env=env); st = state()
checks["signed out is said, board stays"] = st["progress"]["code"] == "signed_out" and len(st["board"]["people"]) > 5
fake.write_text("#!/bin/sh\nexec sleep 30\n")
call("api/refresh", {}); time.sleep(1); t = time.time(); srv.stdin.close(); code = srv.wait(20)
time.sleep(0.3)
checks["stops with the app, no refresh or copy left"] = code == 0 and time.time() - t < 5 and not list(bl.glob("snap-*")) and subprocess.run(["pgrep", "-f", BIN + " refresh"], capture_output=True).returncode == 1
print(len(a), "people in python,", len(b), "in blood;", {g: sum(x[0] == g for x in b) for g in {x[0] for x in b}})
for k, v in checks.items(): print("ok  " if v else "FAIL", k)
__import__("shutil").rmtree(root)
sys.exit(not all(checks.values()))
