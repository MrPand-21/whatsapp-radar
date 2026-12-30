"""Did I already do what a chat asked, somewhere else?

Some messages ask me to get in touch with a third person (an introduction, a
weekly match, "call X"). Looking at that one chat, the request never looks
answered. So when Gemma names such a person, we look for my chat with them: if
anything happened there after the request, the request counts as handled.
Only names, numbers and dates of chats are used here, no message text.
"""

import re
import unicodedata

FOLD = str.maketrans("ıİ", "iI")


def tokens(name: str) -> set[str]:
    """Lower-case words of a name without accents, emoji or punctuation."""
    plain = unicodedata.normalize("NFKD", name.translate(FOLD))
    plain = "".join(c for c in plain if not unicodedata.combining(c)).casefold()
    return {word for word in re.findall(r"[a-z0-9]+", plain) if len(word) > 1}


def same_person(wanted: str, chat_name: str) -> bool:
    """True when one name's words are all in the other's and at least two words match.

    "Ali Kemal Demirci" matches "Ali Demirci" and "ali kemal demirci 🚀", but a
    bare first name matches nobody: too many people share one.
    """
    a, b = tokens(wanted), tokens(chat_name)
    common = a & b
    return len(common) >= 2 and (common == a or common == b)


def find_chat(db, person: str, phone: str, not_jid: str):
    """(jid, name) of my one-to-one chat with that person, or None if unsure."""
    digits = re.sub(r"\D", "", phone or "")
    rows = db.execute(
        "SELECT jid, name FROM chats WHERE kind = 'birebir' AND jid <> ?", (not_jid,)
    ).fetchall()
    if len(digits) >= 10:
        for jid, name in rows:
            if jid.split("@")[0] == digits:
                return jid, name
    matches = [(jid, name) for jid, name in rows if person and same_person(person, name)]
    return matches[0] if len(matches) == 1 else None     # two candidates: do not guess


def contacted_after(db, jid: str, since: float) -> bool:
    """Was there a message in that chat, or a call I made or took, after `since`?"""
    last_ts = db.execute("SELECT last_ts FROM chats WHERE jid = ?", (jid,)).fetchone()[0]
    call = db.execute(
        "SELECT max(ts) FROM calls WHERE chat_jid = ? AND (from_me = 1 OR connected = 1)", (jid,)
    ).fetchone()[0] or 0
    return max(last_ts or 0, call) > since
