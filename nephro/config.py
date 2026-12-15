"""Настройки Nephro Studio.

Файл: %LOCALAPPDATA%\\NephroStudio\\settings.json
(на других ОС — ~/.config/NephroStudio/settings.json).
Переменная окружения NEPHRO_CONFIG_DIR позволяет переопределить каталог.
Битый файл не роняет приложение: читается как пустой.
"""
from __future__ import annotations

import json
import os
import sys
from typing import Any, Dict

APP_DIR = "NephroStudio"
FILE_NAME = "settings.json"


def config_dir() -> str:
    override = os.environ.get("NEPHRO_CONFIG_DIR")
    if override:
        return override
    if sys.platform == "win32":
        base = os.environ.get("LOCALAPPDATA") or os.environ.get("APPDATA")
        if base:
            return os.path.join(base, APP_DIR)
        return os.path.join(os.path.expanduser("~"), "AppData", "Local", APP_DIR)
    base = os.environ.get("XDG_CONFIG_HOME") or os.path.join(os.path.expanduser("~"), ".config")
    return os.path.join(base, APP_DIR)


def config_path() -> str:
    return os.path.join(config_dir(), FILE_NAME)


def load() -> Dict[str, Any]:
    path = config_path()
    try:
        with open(path, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def save(data: Dict[str, Any]) -> bool:
    path = config_path()
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(data, fh, ensure_ascii=False, indent=2, sort_keys=True)
        os.replace(tmp, path)
        return True
    except OSError:
        return False


def default_dir(sub: str) -> str:
    """Папка для сохранений по умолчанию: Документы/NephroStudio/<sub>."""
    try:
        docs = os.path.join(os.path.expanduser("~"), "Documents")
        if not os.path.isdir(docs):
            docs = os.path.expanduser("~")
        return os.path.join(docs, "NephroStudio", sub)
    except Exception:  # noqa: BLE001
        return os.getcwd()
