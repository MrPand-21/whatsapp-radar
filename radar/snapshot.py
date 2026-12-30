"""Read-only access to WhatsApp desktop's database.

The live files are never opened by SQLite: we copy the database together with
its -wal and -shm files (the newest messages live in the WAL) into a private
temporary folder, open the copy read-only, and delete the copy afterwards.
There is no network code here and nothing that drives the WhatsApp app.
"""

import shutil
import sqlite3
import tempfile
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import quote

from .paths import data_dir, source_dir

# Seconds between the Unix epoch and Apple's Core Data epoch (2001-01-01).
APPLE_EPOCH = 978307200


class SourceError(RuntimeError):
    """The WhatsApp database is missing, unreadable, or has an unexpected schema."""


@contextmanager
def snapshot(name: str = "ChatStorage.sqlite"):
    """Yield a read-only connection to a throwaway copy of a WhatsApp database."""
    src = source_dir() / name
    if not src.exists():
        raise SourceError(
            f"WhatsApp veritabanı bulunamadı: {src}\n"
            "WhatsApp masaüstü uygulaması kurulu ve giriş yapılmış olmalı."
        )
    tmp = Path(tempfile.mkdtemp(prefix="snap-", dir=data_dir()))
    conn = None
    try:
        for suffix in ("", "-wal", "-shm"):
            part = source_dir() / (name + suffix)
            if not part.exists():
                continue
            try:
                shutil.copyfile(part, tmp / part.name)
            except PermissionError as err:
                raise SourceError(
                    f"{part.name} okunamadı (izin yok). Bu programı çalıştıran uygulamaya "
                    "Sistem Ayarları > Gizlilik ve Güvenlik > Tam Disk Erişimi verilmeli."
                ) from err
        conn = sqlite3.connect(f"file:{quote(str(tmp / name))}?mode=ro", uri=True)
        conn.execute("PRAGMA query_only = ON")
        yield conn
    finally:
        if conn is not None:
            conn.close()
        shutil.rmtree(tmp, ignore_errors=True)


def require_columns(conn: sqlite3.Connection, needed: dict[str, set[str]]) -> None:
    """Fail loudly if WhatsApp changed its (undocumented) schema."""
    problems = []
    for table, columns in needed.items():
        have = {row[1] for row in conn.execute(f"PRAGMA table_info('{table}')")}
        if not have:
            problems.append(f"{table} tablosu yok")
        elif columns - have:
            problems.append(f"{table}: eksik sütun {sorted(columns - have)}")
    if problems:
        raise SourceError(
            "WhatsApp veritabanı şeması beklenenden farklı (uygulama güncellenmiş olabilir): "
            + "; ".join(problems)
        )
