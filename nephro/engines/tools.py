"""Мелкие полезные утилиты: кодировки, хеши, JSON, пароли, числа, транслит."""
from __future__ import annotations

import base64
import binascii
import hashlib
import json
import re
import secrets
import string
import urllib.parse
import uuid
from typing import Dict, List, Tuple

TRANSLIT_MAP = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e", "ж": "zh",
    "з": "z", "и": "i", "й": "y", "к": "k", "л": "l", "м": "m", "н": "n", "о": "o",
    "п": "p", "р": "r", "с": "s", "т": "t", "у": "u", "ф": "f", "х": "kh", "ц": "ts",
    "ч": "ch", "ш": "sh", "щ": "shch", "ъ": "", "ы": "y", "ь": "", "э": "e", "ю": "yu",
    "я": "ya",
}


def transliterate(text: str) -> str:
    """Русский текст -> латиница; не-буквенные символы становятся пробелами."""
    out: List[str] = []
    for ch in (text or "").lower():
        if ch in TRANSLIT_MAP:
            out.append(TRANSLIT_MAP[ch])
        elif ch.isascii() and ch.isalnum():
            out.append(ch)
        else:
            out.append(" ")
    return re.sub(r"\s+", " ", "".join(out)).strip()


def slugify(text: str) -> str:
    return "-".join(w.lower() for w in transliterate(text).split())


# --------------------------------------------------------------------------- #
#  Base64 / URL
# --------------------------------------------------------------------------- #
def b64_encode(text: str) -> str:
    return base64.b64encode(text.encode("utf-8")).decode("ascii")


def b64_decode(text: str) -> str:
    clean = re.sub(r"\s+", "", text or "").strip()
    if not clean:
        return ""
    pad = "=" * (-len(clean) % 4)
    try:
        raw = base64.b64decode(clean + pad, validate=True)
    except (binascii.Error, ValueError):
        try:
            raw = base64.b64decode(clean.replace("-", "+").replace("_", "/") + pad, validate=True)
        except (binascii.Error, ValueError) as exc:
            raise ValueError(f"это не похоже на Base64: {exc}")
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:
        return raw.decode("utf-8", errors="replace")


def url_encode(text: str) -> str:
    return urllib.parse.quote(text or "", safe="")


def url_decode(text: str) -> str:
    return urllib.parse.unquote(text or "")


# --------------------------------------------------------------------------- #
#  Хеши / JSON
# --------------------------------------------------------------------------- #
def hash_text(text: str) -> Dict[str, str]:
    data = (text or "").encode("utf-8")
    return {
        "md5": hashlib.md5(data).hexdigest(),
        "sha1": hashlib.sha1(data).hexdigest(),
        "sha256": hashlib.sha256(data).hexdigest(),
        "sha512": hashlib.sha512(data).hexdigest(),
    }


def json_parse(text: str):
    """Строгий разбор JSON с понятной ошибкой (строка и колонка)."""
    try:
        return json.loads(text)
    except json.JSONDecodeError as exc:
        raise ValueError(f"JSON сломан: строка {exc.lineno}, колонка {exc.colno} — {exc.msg}")


def json_pretty(text: str, indent: int = 2, sort_keys: bool = False) -> str:
    obj = json_parse(text)
    return json.dumps(obj, ensure_ascii=False, indent=indent, sort_keys=sort_keys)


def json_minify(text: str) -> str:
    obj = json_parse(text)
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


# --------------------------------------------------------------------------- #
#  Пароли, UUID, числа
# --------------------------------------------------------------------------- #
def generate_password(length: int = 20, *, digits: bool = True, symbols: bool = True, upper: bool = True) -> str:
    length = max(4, min(256, int(length)))
    alphabet = string.ascii_lowercase
    required: List[str] = [secrets.choice(alphabet)]
    if upper:
        alphabet += string.ascii_uppercase
        required.append(secrets.choice(string.ascii_uppercase))
    if digits:
        alphabet += string.digits
        required.append(secrets.choice(string.digits))
    if symbols:
        sym = "!@#$%^&*()-_=+[]{}:,.?/|~"
        alphabet += sym
        required.append(secrets.choice(sym))
    rest = [secrets.choice(alphabet) for _ in range(max(0, length - len(required)))]
    chars = required + rest
    for i in range(len(chars) - 1, 0, -1):
        j = secrets.randbelow(i + 1)
        chars[i], chars[j] = chars[j], chars[i]
    return "".join(chars)


def password_strength(password: str) -> Tuple[int, str]:
    """Оценка 0..4 и подпись."""
    p = password or ""
    pool = 0
    if re.search(r"[a-z]", p):
        pool += 26
    if re.search(r"[A-Z]", p):
        pool += 26
    if re.search(r"\d", p):
        pool += 10
    if re.search(r"[^\w\s]", p):
        pool += 32
    import math
    bits = len(p) * math.log2(pool) if pool else 0
    if bits < 30:
        return 0, "очень слабый"
    if bits < 50:
        return 1, "слабый"
    if bits < 70:
        return 2, "средний"
    if bits < 100:
        return 3, "крепкий"
    return 4, "очень крепкий"


def new_uuid() -> str:
    return str(uuid.uuid4())


def parse_int_auto(text: str) -> int:
    s = (text or "").strip().replace("_", "").replace(" ", "")
    if not s:
        raise ValueError("введи число")
    sign = 1
    if s[0] in "+-":
        if s[0] == "-":
            sign = -1
        s = s[1:]
    low = s.lower()
    try:
        if low.startswith(("0x", "hex:")):
            return sign * int(s[3:] if low.startswith("hex:") else s[2:] or "0", 16)
        if low.startswith(("0b", "bin:")):
            return sign * int(s[3:] if low.startswith("bin:") else s[2:] or "0", 2)
        if low.startswith(("0o", "oct:")):
            return sign * int(s[3:] if low.startswith("oct:") else s[2:] or "0", 8)
        return sign * int(s, 10)
    except ValueError:
        raise ValueError(f"не получается прочитать число: {text!r}")


def number_bases(value: int) -> Dict[str, str]:
    return {
        "DEC": str(value),
        "HEX": ("-" if value < 0 else "") + format(abs(value), "X"),
        "BIN": ("-" if value < 0 else "") + format(abs(value), "b"),
        "OCT": ("-" if value < 0 else "") + format(abs(value), "o"),
    }
