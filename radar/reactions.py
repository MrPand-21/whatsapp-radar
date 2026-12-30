"""Reactions (emoji on a message), read from ZWAMESSAGEINFO.ZRECEIPTINFO.

That column is an undocumented protobuf. What was observed (WhatsApp 26.49):
field 7 holds the reactions of a message:
- 7.1 = a reaction: 2 = sender JID (absent when it is mine), 3 = emoji
  (empty when the reaction was removed), 4 = time in ms.
- 7.2 = my own reaction in a second form: 2 = emoji.
Anything that does not parse is treated as "no reactions", never as an error.
"""


def _varint(data: bytes, pos: int) -> tuple[int, int]:
    value = shift = 0
    while True:
        byte = data[pos]
        pos += 1
        value |= (byte & 0x7F) << shift
        shift += 7
        if not byte & 0x80:
            return value, pos


def _fields(data: bytes) -> list[tuple[int, object]]:
    """(field number, value) pairs of one protobuf message; bytes for length-delimited."""
    out, pos = [], 0
    while pos < len(data):
        key, pos = _varint(data, pos)
        number, wire = key >> 3, key & 7
        if wire == 0:
            value, pos = _varint(data, pos)
        elif wire == 2:
            size, pos = _varint(data, pos)
            value = data[pos:pos + size]
            if len(value) != size:
                raise ValueError("truncated")
            pos += size
        elif wire == 1:
            value, pos = None, pos + 8
        elif wire == 5:
            value, pos = None, pos + 4
        else:
            raise ValueError("unknown wire type")
        out.append((number, value))
    return out


def _text(value) -> str:
    return value.decode("utf-8", "replace") if isinstance(value, bytes) else ""


def parse(blob) -> tuple[str, list[str]]:
    """(my emoji or "", other people's emoji) for one message's receipt blob."""
    if not blob:
        return "", []
    mine, others = "", []
    try:
        for number, value in _fields(bytes(blob)):
            if number != 7 or not isinstance(value, bytes):
                continue
            for form, raw in _fields(value):
                if not isinstance(raw, bytes):
                    continue
                parts = dict(_fields(raw))
                if form == 2:
                    mine = _text(parts.get(2)) or mine
                elif form == 1:
                    emoji = _text(parts.get(3))
                    if not emoji:
                        continue
                    if parts.get(2):
                        others.append(emoji)
                    else:
                        mine = emoji
    except (ValueError, IndexError):
        return "", []
    return mine, others
