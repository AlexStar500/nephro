"""Клиент нейросетей: любой OpenAI-совместимый API (OpenAI, OpenRouter, Ollama,
LM Studio, Groq, DeepSeek, Gemini) на стандартной библиотеке urllib.

Без внешних SDK: чат, потоковый ответ (SSE), список моделей, понятные ошибки.
"""
from __future__ import annotations

import json
import re
import socket
import urllib.error
import urllib.request
from dataclasses import asdict, dataclass
from typing import Any, Dict, Iterator, List, Optional, Tuple

PRESETS: Dict[str, Dict[str, Any]] = {
    "Ollama (локально)": {"base_url": "http://localhost:11434/v1", "model": "llama3.1", "needs_key": False},
    "LM Studio (локально)": {"base_url": "http://localhost:1234/v1", "model": "local-model", "needs_key": False},
    "OpenAI": {"base_url": "https://api.openai.com/v1", "model": "gpt-4o-mini", "needs_key": True},
    "OpenRouter": {"base_url": "https://openrouter.ai/api/v1", "model": "openai/gpt-4o-mini", "needs_key": True},
    "Groq": {"base_url": "https://api.groq.com/openai/v1", "model": "llama-3.3-70b-versatile", "needs_key": True},
    "DeepSeek": {"base_url": "https://api.deepseek.com/v1", "model": "deepseek-chat", "needs_key": True},
    "Gemini (OpenAI-совместимость)": {
        "base_url": "https://generativelanguage.googleapis.com/v1beta/openai",
        "model": "gemini-2.0-flash", "needs_key": True,
    },
    "Свой сервер": {"base_url": "http://localhost:8000/v1", "model": "local-model", "needs_key": False},
}

DEFAULT_PROVIDER = "Ollama (локально)"


class LLMError(Exception):
    """Понятная человеку ошибка связи с нейросетью."""


@dataclass
class LLMConfig:
    provider: str = DEFAULT_PROVIDER
    base_url: str = "http://localhost:11434/v1"
    model: str = "llama3.1"
    api_key: str = ""
    system_prompt: str = ""
    temperature: float = 0.7
    max_tokens: int = 1200
    timeout: int = 120

    def normalized(self) -> "LLMConfig":
        self.provider = self.provider or DEFAULT_PROVIDER
        self.base_url = (self.base_url or "").strip()
        self.model = (self.model or "").strip()
        self.api_key = (self.api_key or "").strip()
        self.system_prompt = self.system_prompt or ""
        try:
            self.temperature = max(0.0, min(2.0, float(self.temperature)))
        except (TypeError, ValueError):
            self.temperature = 0.7
        try:
            self.max_tokens = max(16, min(32000, int(self.max_tokens)))
        except (TypeError, ValueError):
            self.max_tokens = 1200
        try:
            self.timeout = max(5, min(600, int(self.timeout)))
        except (TypeError, ValueError):
            self.timeout = 120
        return self

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: Optional[Dict[str, Any]]) -> "LLMConfig":
        data = data or {}
        known = {k: v for k, v in data.items() if k in cls.__dataclass_fields__}
        try:
            return cls(**known).normalized()
        except TypeError:
            return cls()


def apply_preset(cfg: LLMConfig, provider: str, keep_key: bool = True) -> LLMConfig:
    info = PRESETS.get(provider)
    if not info:
        cfg.provider = provider
        return cfg
    cfg.provider = provider
    cfg.base_url = info["base_url"]
    cfg.model = info["model"]
    if not keep_key:
        cfg.api_key = ""
    return cfg


def chat_endpoint(cfg: LLMConfig) -> str:
    base = (cfg.base_url or "").strip().rstrip("/")
    if not base:
        raise LLMError("Не указан адрес сервера (Base URL). Например: http://localhost:11434/v1")
    if base.endswith("/chat/completions"):
        base = base[: -len("/chat/completions")]
    if not base.startswith(("http://", "https://")):
        base = "http://" + base
    return base + "/chat/completions"


def models_endpoint(cfg: LLMConfig) -> str:
    return chat_endpoint(cfg).replace("/chat/completions", "/models")


def _headers(cfg: LLMConfig, stream: bool = False) -> Dict[str, str]:
    h = {
        "Content-Type": "application/json",
        "Accept": "text/event-stream" if stream else "application/json",
        "User-Agent": "NephroStudio/1.0",
    }
    if cfg.api_key:
        h["Authorization"] = f"Bearer {cfg.api_key}"
    if "openrouter" in (cfg.base_url or "").lower():
        h["HTTP-Referer"] = "https://nephro.studio"
        h["X-Title"] = "NEPHRO STUDIO"
    return h


def _server_message(body: bytes) -> str:
    text = body.decode("utf-8", errors="replace").strip()
    try:
        obj = json.loads(text)
        err = obj.get("error", obj)
        if isinstance(err, dict):
            msg = err.get("message") or err.get("detail") or err.get("code")
            if msg:
                return str(msg)[:400]
        if isinstance(err, str):
            return err[:400]
    except (ValueError, AttributeError):
        pass
    return text[:300]


def _friendly_http_error(exc: urllib.error.HTTPError) -> LLMError:
    code = int(getattr(exc, "code", 0) or 0)
    try:
        body = exc.read()[:4000]
    except Exception:  # noqa: BLE001
        body = b""
    server = _server_message(body)
    if code in (401, 403):
        base = f"Доступ запрещён (код {code}). Проверь API-ключ и его права."
    elif code == 404:
        base = "Не найдено (404). Проверь Base URL и название модели."
    elif code == 429:
        base = "Слишком много запросов или закончилась квота (429). Попробуй позже."
    elif code == 400:
        base = "Сервер отклонил запрос (400). Проверь название модели и параметры."
    elif 500 <= code < 600:
        base = f"Ошибка на стороне сервера (код {code}). Попробуй ещё раз."
    else:
        base = f"Сервер вернул ошибку {code}."
    if server:
        base += f"\nОтвет сервера: {server}"
    return LLMError(base)


def _friendly_url_error(exc: Exception, cfg: LLMConfig) -> LLMError:
    base = cfg.base_url or "адрес"
    reason = getattr(exc, "reason", exc)
    text = str(reason).lower()
    if isinstance(reason, ConnectionRefusedError) or "refused" in text or "10061" in text:
        return LLMError(
            f"Не удалось подключиться к {base}: сервер не отвечает.\n"
            "Если это Ollama или LM Studio — запусти их и проверь адрес и порт."
        )
    if isinstance(reason, socket.gaierror) or "getaddrinfo" in text or "name or service" in text:
        return LLMError(f"Не удалось найти сервер {base}. Проверь адрес (Base URL) и интернет.")
    if isinstance(reason, (TimeoutError, socket.timeout)) or "timed out" in text:
        return LLMError(f"Сервер {base} не ответил вовремя. Увеличь таймаут или попробуй другую модель.")
    if "certificate" in text or "ssl" in text:
        return LLMError(f"Ошибка SSL-сертификата для {base}: {reason}")
    return LLMError(f"Ошибка сети при обращении к {base}: {reason}")


def _read_json(resp: Any) -> Dict[str, Any]:
    raw = resp.read()
    try:
        return json.loads(raw.decode("utf-8", errors="replace"))
    except ValueError:
        raise LLMError("Сервер вернул не JSON — возможно, это не OpenAI-совместимый API.")


def list_models(cfg: LLMConfig, timeout: Optional[int] = None) -> List[str]:
    """GET /models — список доступных моделей (проверка связи)."""
    cfg = cfg.normalized()
    req = urllib.request.Request(models_endpoint(cfg), headers=_headers(cfg), method="GET")
    try:
        with urllib.request.urlopen(req, timeout=timeout or min(cfg.timeout, 30)) as resp:
            obj = _read_json(resp)
    except urllib.error.HTTPError as exc:
        raise _friendly_http_error(exc)
    except (urllib.error.URLError, TimeoutError, socket.timeout, OSError) as exc:
        raise _friendly_url_error(exc, cfg)
    items = obj.get("data") if isinstance(obj, dict) else None
    if items is None and isinstance(obj, dict) and isinstance(obj.get("models"), list):
        items = obj["models"]
    out: List[str] = []
    for it in items or []:
        if isinstance(it, dict):
            mid = it.get("id") or it.get("name") or it.get("model")
            if mid:
                out.append(str(mid))
        elif isinstance(it, str):
            out.append(it)
    return sorted(set(out))


def _messages_with_system(cfg: LLMConfig, messages: List[Dict[str, str]]) -> List[Dict[str, str]]:
    msgs = [{"role": str(m.get("role", "user")), "content": str(m.get("content", ""))} for m in messages]
    sys_prompt = (cfg.system_prompt or "").strip()
    if sys_prompt and not (msgs and msgs[0].get("role") == "system"):
        msgs = [{"role": "system", "content": sys_prompt}] + msgs
    return msgs


def _content_text(content: Any) -> str:
    if content is None:
        return ""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts: List[str] = []
        for p in content:
            if isinstance(p, dict):
                if p.get("type") == "text" or "text" in p:
                    parts.append(str(p.get("text", "")))
                elif p.get("type") == "output_text":
                    parts.append(str(p.get("text", "")))
            elif isinstance(p, str):
                parts.append(p)
        return "".join(parts)
    return str(content)


def chat(cfg: LLMConfig, messages: List[Dict[str, str]]) -> Tuple[str, Dict[str, Any]]:
    """Обычный (не потоковый) запрос. Возвращает (текст_ответа, usage)."""
    cfg = cfg.normalized()
    if not cfg.model:
        raise LLMError("Не указана модель. Нажми «Обновить список» или впиши название вручную.")
    body = {
        "model": cfg.model,
        "messages": _messages_with_system(cfg, messages),
        "temperature": cfg.temperature,
        "max_tokens": cfg.max_tokens,
        "stream": False,
    }
    data = json.dumps(body, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(chat_endpoint(cfg), data=data, headers=_headers(cfg), method="POST")
    try:
        with urllib.request.urlopen(req, timeout=cfg.timeout) as resp:
            obj = _read_json(resp)
    except urllib.error.HTTPError as exc:
        raise _friendly_http_error(exc)
    except (urllib.error.URLError, TimeoutError, socket.timeout, OSError) as exc:
        raise _friendly_url_error(exc, cfg)
    choices = obj.get("choices") or []
    if not choices:
        err = obj.get("error")
        raise LLMError(f"Сервер не вернул ответ. {err or ''}".strip())
    msg = choices[0].get("message") or choices[0].get("delta") or {}
    text = _content_text(msg.get("content"))
    if not text and choices[0].get("text"):
        text = _content_text(choices[0].get("text"))
    return text, obj.get("usage") or {}


def stream_chat(cfg: LLMConfig, messages: List[Dict[str, str]], stop_event: Any = None) -> Iterator[str]:
    """Потоковый запрос (SSE): отдаёт кусочки текста по мере генерации."""
    cfg = cfg.normalized()
    if not cfg.model:
        raise LLMError("Не указана модель. Нажми «Обновить список» или впиши название вручную.")
    body = {
        "model": cfg.model,
        "messages": _messages_with_system(cfg, messages),
        "temperature": cfg.temperature,
        "max_tokens": cfg.max_tokens,
        "stream": True,
    }
    data = json.dumps(body, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(chat_endpoint(cfg), data=data, headers=_headers(cfg, stream=True), method="POST")
    try:
        resp = urllib.request.urlopen(req, timeout=cfg.timeout)
    except urllib.error.HTTPError as exc:
        raise _friendly_http_error(exc)
    except (urllib.error.URLError, TimeoutError, socket.timeout, OSError) as exc:
        raise _friendly_url_error(exc, cfg)
    saw_sse = False
    plain: List[str] = []
    try:
        with resp:
            for raw in resp:
                if stop_event is not None and stop_event.is_set():
                    break
                line = raw.decode("utf-8", errors="replace").strip()
                if not line:
                    continue
                if line.startswith("data:"):
                    saw_sse = True
                    payload = line[5:].strip()
                    if payload in ("[DONE]", ""):
                        if payload == "[DONE]":
                            break
                        continue
                    try:
                        obj = json.loads(payload)
                    except ValueError:
                        continue
                    if isinstance(obj, dict) and obj.get("error") and not obj.get("choices"):
                        err = obj["error"]
                        msg = err.get("message") if isinstance(err, dict) else str(err)
                        raise LLMError(f"Ошибка генерации: {msg}")
                    choices = obj.get("choices") or []
                    if not choices:
                        continue
                    choice = choices[0]
                    delta = choice.get("delta") or choice.get("message") or {}
                    content = _content_text(delta.get("content")) if isinstance(delta, dict) else ""
                    if not content and choice.get("text"):
                        content = _content_text(choice.get("text"))
                    if content:
                        yield content
                elif not saw_sse:
                    plain.append(line)
    except LLMError:
        raise
    except (TimeoutError, socket.timeout, OSError) as exc:
        raise _friendly_url_error(exc, cfg)
    if not saw_sse and plain:
        # сервер проигнорировал stream и вернул обычный JSON
        try:
            obj = json.loads("\n".join(plain))
        except ValueError:
            obj = None
        if isinstance(obj, dict):
            choices = obj.get("choices") or []
            if choices:
                msg = choices[0].get("message") or {}
                text = _content_text(msg.get("content"))
                if text:
                    yield text
                    return
            if obj.get("error"):
                err = obj["error"]
                raise LLMError(f"Ошибка генерации: {err.get('message') if isinstance(err, dict) else err}")


# --------------------------------------------------------------------------- #
#  Поиск ASCL-кода в ответах нейросети
# --------------------------------------------------------------------------- #
FENCE_RE = re.compile(r"```([A-Za-z0-9_+\-]*)[ \t]*\r?\n(.*?)```", re.S)


def extract_asc_blocks(text: str) -> List[str]:
    """Находит в тексте блоки кода, похожие на ASCL (```ascl ... ``` или любой блок с <img ...>)."""
    explicit: List[str] = []
    generic: List[str] = []
    for m in FENCE_RE.finditer(text or ""):
        lang = (m.group(1) or "").strip().lower()
        body = m.group(2).strip("\n")
        low = body.lower()
        if "<img" not in low or ">" not in body:
            continue
        if lang in ("ascl", "asc", "ascl-code", "asclcode", "script") or "ascl" in lang:
            explicit.append(body)
        elif lang in ("", "text", "txt", "plain", "plaintext", "html", "xml"):
            generic.append(body)
    out: List[str] = []
    for block in explicit + generic:
        if block not in out:
            out.append(block)
    return out


def extract_code_blocks(text: str) -> List[Tuple[str, str]]:
    """Все огороженные блоки кода: [(язык, тело), ...]."""
    return [((m.group(1) or "").strip().lower(), m.group(2).strip("\n")) for m in FENCE_RE.finditer(text or "")]
