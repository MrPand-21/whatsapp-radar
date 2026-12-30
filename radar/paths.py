"""Where things live. Nothing sensitive is ever written inside the repo."""

import os
from pathlib import Path


def source_dir() -> Path:
    """WhatsApp desktop's own data folder. We only ever copy files out of it."""
    return Path(
        os.environ.get(
            "WA_RADAR_SOURCE",
            "~/Library/Group Containers/group.net.whatsapp.WhatsApp.shared",
        )
    ).expanduser()


def data_dir() -> Path:
    """Our private folder (0700): chat list, settings, later our database and reports."""
    path = Path(
        os.environ.get("WA_RADAR_DATA", "~/Library/Application Support/whatsapp-radar")
    ).expanduser()
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    path.chmod(0o700)
    return path


def chat_list_path() -> Path:
    return data_dir() / "chats.md"


def settings_path() -> Path:
    return data_dir() / "settings.json"
