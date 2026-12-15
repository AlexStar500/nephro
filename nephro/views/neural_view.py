"""Нейро-чат: любой OpenAI-совместимый сервер, стриминг, ASCL-промпт и картинки кодом."""
from __future__ import annotations

import os
import queue
import threading
import tkinter as tk
from tkinter import filedialog, messagebox, ttk
from typing import Any, Dict, List, Optional

from PIL import Image

from .. import ascl as ascl_mod
from ..engines import llm
from ..engines.llm import LLMConfig, LLMError
from ..theme import (
    ACCENT, ACCENT_HI, BG, BORDER, BORDER_HI, CARD, CARD2, CODE_BG, CODE_FG, CYAN, DIM, ERR, FONT_H3, FONT_MONO,
    FONT_MONO_SM, FONT_UI, FONT_UI_B, FONT_UI_SM, GOOD, MUTED, PINK, TEXT, TEXT_SOFT, WARN,
    ScrollFrame, card, get_text, make_button, make_text, set_text,
)
from .base import BaseView

IMAGE_TYPES = [("Картинки", "*.png *.jpg *.jpeg *.bmp *.gif *.webp"), ("Все файлы", "*.*")]
WELCOME = (
    "Здесь можно поговорить с нейросетью. Подключи любой OpenAI-совместимый сервер:\n"
    "  •  Ollama или LM Studio — локально, без ключа и интернета\n"
    "  •  OpenAI, OpenRouter, Groq, DeepSeek, Gemini — по API-ключу\n\n"
    "Подсказки:\n"
    "  •  «ASCL-промпт» в системном промпте — и модель начнёт рисовать картинки кодом ASCL.\n"
    "  •  «ASCL из ответа → в лабораторию» соберёт из найденного кода настоящий PNG.\n"
    "  •  «Вложить картинку как ASCL» превратит изображение в текст для модели.\n"
    "  •  Ctrl+Enter — отправить сообщение, Enter — новая строка.\n"
)


class NeuralView(BaseView):
    route = "neural"
    icon = "✹"
    title = "Нейро-чат"
    subtitle = "Чат с любой нейросетью по OpenAI-совместимому API + ASCL-режим"

    # ------------------------------------------------------------------ build
    def build(self) -> None:
        self.cfg: LLMConfig = self.app.get_llm_config()
        self.messages: List[Dict[str, str]] = []
        self.streaming = False
        self.stop_event = threading.Event()
        self._q: "queue.Queue[Any]" = queue.Queue()
        self._assistant_text = ""
        self._pending_user = ""
        self._stream_model = ""
        self._stream_stopped = False
        self._models: List[str] = []

        self.paned = tk.PanedWindow(self, orient="horizontal", bg=BORDER, sashwidth=5, bd=0,
                                    relief="flat", sashrelief="flat", opaqueresize=True)
        self.paned.pack(fill="both", expand=True, padx=16, pady=(10, 12))

        # ---------------- настройки слева ---------------- #
        self.left_sf = ScrollFrame(self.paned, bg=BG)
        self.left_sf.configure(width=352)
        self.paned.add(self.left_sf, minsize=340, stretch="never")
        L = self.left_sf.inner
        L.configure(width=340)

        s = card(L, bg=CARD)
        s.pack(fill="x", padx=(0, 8), pady=(0, 8))
        s_in = tk.Frame(s, bg=CARD)
        s_in.pack(fill="x", padx=14, pady=12)
        tk.Label(s_in, text="Подключение", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w", pady=(0, 8))

        def add_field(label: str, widget: tk.Widget, pady: tuple = (0, 8)) -> None:
            tk.Label(s_in, text=label, bg=CARD, fg=MUTED, font=FONT_UI_SM, anchor="w").pack(fill="x")
            widget.pack(fill="x", pady=(2, pady[1]))

        self.provider_var = tk.StringVar(value=self.cfg.provider)
        self.provider_combo = ttk.Combobox(s_in, textvariable=self.provider_var, state="readonly", width=22,
                                           values=list(llm.PRESETS.keys()))
        add_field("Провайдер / пресет", self.provider_combo)
        self.provider_combo.bind("<<ComboboxSelected>>", self._preset_changed)

        self.base_var = tk.StringVar(value=self.cfg.base_url)
        add_field("Base URL (адрес API)", ttk.Entry(s_in, textvariable=self.base_var))

        self.key_var = tk.StringVar(value=self.cfg.api_key)
        self.key_entry = ttk.Entry(s_in, textvariable=self.key_var, show="•")
        add_field("API-ключ (хранится только локально)", self.key_entry)

        self.model_var = tk.StringVar(value=self.cfg.model)
        mrow = tk.Frame(s_in, bg=CARD)
        mrow.pack(fill="x", pady=(2, 8))
        self.model_combo = ttk.Combobox(mrow, textvariable=self.model_var, width=18, values=self._models)
        self.model_combo.pack(side="left", fill="x", expand=True)
        self.model_combo.bind("<<ComboboxSelected>>", lambda _e: self._collect_cfg(save=False))
        make_button(mrow, "↻", self.test_connection, kind="small", width=3).pack(side="left", padx=(6, 0))

        p_row = tk.Frame(s_in, bg=CARD)
        p_row.pack(fill="x", pady=(0, 8))
        tk.Label(p_row, text="Температура", bg=CARD, fg=MUTED, font=FONT_UI_SM, width=15, anchor="w").pack(side="left")
        self.temp_var = tk.StringVar(value=str(self.cfg.temperature))
        ttk.Spinbox(p_row, from_=0.0, to=2.0, increment=0.1, textvariable=self.temp_var, width=7).pack(side="left", padx=(6, 0))
        tk.Label(p_row, text="0–2", bg=CARD, fg=DIM, font=FONT_UI_SM).pack(side="left", padx=(6, 0))

        p2_row = tk.Frame(s_in, bg=CARD)
        p2_row.pack(fill="x", pady=(0, 8))
        tk.Label(p2_row, text="Макс. токенов", bg=CARD, fg=MUTED, font=FONT_UI_SM, width=15, anchor="w").pack(side="left")
        self.tokens_var = tk.StringVar(value=str(self.cfg.max_tokens))
        ttk.Spinbox(p2_row, from_=64, to=32000, increment=128, textvariable=self.tokens_var, width=7).pack(side="left", padx=(6, 0))
        tk.Label(p2_row, text="ответа", bg=CARD, fg=DIM, font=FONT_UI_SM).pack(side="left", padx=(6, 0))

        t_row = tk.Frame(s_in, bg=CARD)
        t_row.pack(fill="x", pady=(0, 10))
        tk.Label(t_row, text="Таймаут, с", bg=CARD, fg=MUTED, font=FONT_UI_SM, width=15, anchor="w").pack(side="left")
        self.timeout_var = tk.StringVar(value=str(self.cfg.timeout))
        ttk.Spinbox(t_row, from_=10, to=600, increment=10, textvariable=self.timeout_var, width=7).pack(side="left", padx=(6, 0))

        c_row = tk.Frame(s_in, bg=CARD)
        c_row.pack(fill="x")
        make_button(c_row, "Проверить связь", self.test_connection, kind="small").pack(side="left", padx=(0, 6))
        make_button(c_row, "Сохранить", self.save_config, kind="accent_small").pack(side="left")

        self.conn_lbl = tk.Label(s_in, text="", bg=CARD, fg=MUTED, font=FONT_UI_SM, anchor="w",
                                 justify="left", wraplength=300)
        self.conn_lbl.pack(fill="x", pady=(8, 0))

        # --- системный промпт --- #
        sp = card(L, bg=CARD)
        sp.pack(fill="x", padx=(0, 8), pady=(0, 8))
        sp_in = tk.Frame(sp, bg=CARD)
        sp_in.pack(fill="x", padx=14, pady=12)
        tk.Label(sp_in, text="Системный промпт", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w", pady=(0, 6))
        self.sys_text = make_text(sp_in, height=5, wrap="word", font=FONT_UI_SM)
        self.sys_text.pack(fill="x")
        set_text(self.sys_text, self.cfg.system_prompt)
        self.sys_text.bind("<FocusOut>", lambda _e: self._collect_cfg(save=True))
        sp_row = tk.Frame(sp_in, bg=CARD)
        sp_row.pack(fill="x", pady=(8, 0))
        make_button(sp_row, "ASCL-промпт", self.inject_ascl_prompt, kind="cyan_small").pack(side="left", padx=(0, 6))
        make_button(sp_row, "Очистить", lambda: set_text(self.sys_text, ""), kind="small").pack(side="left")
        tk.Label(sp_in, text="ASCL-промпт учит модель рисовать картинки кодом: <img ...> → PNG.",
                 bg=CARD, fg=MUTED, font=FONT_UI_SM, anchor="w", justify="left", wraplength=300).pack(fill="x", pady=(8, 0))

        # ---------------- чат справа ---------------- #
        right = tk.Frame(self.paned, bg=BG)
        self.paned.add(right, minsize=440, stretch="always")
        right.rowconfigure(1, weight=1)
        right.columnconfigure(0, weight=1)

        bar = tk.Frame(right, bg=BG)
        bar.grid(row=0, column=0, sticky="ew", pady=(0, 8))
        make_button(bar, "Новый диалог", self.new_dialog, kind="small").pack(side="left", padx=(0, 6))
        make_button(bar, "Копировать ответ", self.copy_last, kind="small").pack(side="left", padx=(0, 6))
        make_button(bar, "В .md", self.save_chat, kind="small").pack(side="left", padx=(0, 6))
        make_button(bar, "◈ ASCL из ответа → в лабораторию", self.send_ascl_from_answer, kind="cyan_small").pack(
            side="left", padx=(0, 6))
        make_button(bar, "Картинка → ASCL", self.attach_image_ascl, kind="small").pack(side="left")

        tr_card = card(right, bg=CARD)
        tr_card.grid(row=1, column=0, sticky="nsew")
        tr_card.rowconfigure(0, weight=1)
        tr_card.columnconfigure(0, weight=1)
        self.transcript = make_text(tr_card, height=12, wrap="word", undo=False, font=FONT_UI)
        self.transcript.grid(row=0, column=0, sticky="nsew", padx=(8, 0), pady=8)
        ts = ttk.Scrollbar(tr_card, orient="vertical", command=self.transcript.yview, style="Card.Vertical.TScrollbar")
        ts.grid(row=0, column=1, sticky="ns", padx=(0, 6), pady=8)
        self.transcript.configure(yscrollcommand=ts.set, state="disabled", insertbackground=CARD)
        self.transcript.tag_configure("h_user", foreground=CYAN, font=FONT_UI_B, spacing1=12, spacing3=3)
        self.transcript.tag_configure("h_bot", foreground=ACCENT_HI, font=FONT_UI_B, spacing1=12, spacing3=3)
        self.transcript.tag_configure("body", foreground=TEXT, font=FONT_UI, spacing1=1, spacing3=1)
        self.transcript.tag_configure("muted", foreground=MUTED, font=FONT_UI)
        self.transcript.tag_configure("err", foreground=ERR, font=FONT_UI)
        self.transcript.tag_configure("code", foreground=CODE_FG, background="#0b1122", font=FONT_MONO_SM,
                                      lmargin1=14, lmargin2=14, spacing1=2, spacing3=2)
        self.transcript.tag_configure("welcome", foreground=TEXT_SOFT, font=FONT_UI, spacing1=2, spacing3=2)
        self.transcript.tag_configure("hint", foreground=MUTED, font=FONT_UI_SM, spacing1=8)

        inp = card(right, bg=CARD)
        inp.grid(row=2, column=0, sticky="ew", pady=(10, 0))
        inp.columnconfigure(0, weight=1)
        self.input_text = make_text(inp, height=4, wrap="word", undo=True)
        self.input_text.grid(row=0, column=0, sticky="nsew", padx=(8, 6), pady=8)
        self.input_text.bind("<Control-Return>", self._hotkey_send)
        btns = tk.Frame(inp, bg=CARD)
        btns.grid(row=0, column=1, sticky="ns", padx=(0, 8), pady=8)
        self.send_btn = make_button(btns, "Отправить", self.send_message, kind="accent")
        self.send_btn.pack(fill="x")
        self.stop_btn = make_button(btns, "■  Стоп", self.stop_stream, kind="danger")
        self.stop_btn.pack(fill="x", pady=(6, 0))
        self.stop_btn.configure(state="disabled")

        foot = tk.Frame(right, bg=BG)
        foot.grid(row=3, column=0, sticky="ew", pady=(6, 0))
        self.chat_status = tk.Label(foot, text="Готов к диалогу · Ctrl+Enter — отправить", bg=BG, fg=MUTED,
                                    font=FONT_UI_SM, anchor="w")
        self.chat_status.pack(side="left", fill="x", expand=True)
        tk.Label(foot, text="Ключ хранится локально", bg=BG, fg=DIM,
                 font=FONT_UI_SM).pack(side="right")
        self._render_transcript()
        self.after(120, self.left_sf.refresh)
        self.after(250, self._place_sash)

    def _place_sash(self) -> None:
        try:
            if self.paned.winfo_width() > 200:
                self.paned.sash_place(0, 352, 0)
        except tk.TclError:
            pass

    # ------------------------------------------------------------ настройки
    def _preset_changed(self, _e: Any = None) -> None:
        provider = self.provider_var.get()
        llm.apply_preset(self.cfg, provider, keep_key=True)
        self.base_var.set(self.cfg.base_url)
        self.model_var.set(self.cfg.model)
        self._collect_cfg(save=True)
        self.app.set_status(f"Пресет «{provider}»: {self.cfg.base_url}", "info")

    def _collect_cfg(self, save: bool = True) -> LLMConfig:
        cfg = LLMConfig(
            provider=self.provider_var.get(),
            base_url=self.base_var.get().strip(),
            model=self.model_var.get().strip(),
            api_key=self.key_var.get().strip(),
            system_prompt=get_text(self.sys_text),
            temperature=self.temp_var.get(),
            max_tokens=self.tokens_var.get(),
            timeout=self.timeout_var.get(),
        ).normalized()
        self.cfg = cfg
        if save:
            self.app.settings["llm"] = cfg.to_dict()
            self.app.save_settings(silent=True)
        return cfg

    def save_config(self) -> None:
        cfg = self._collect_cfg(save=True)
        self.app.set_status(f"Настройки нейросети сохранены: {cfg.provider} · {cfg.model or 'модель не указана'}", "good")

    def set_system_prompt(self, text: str) -> None:
        set_text(self.sys_text, text)
        self._collect_cfg(save=True)

    def inject_ascl_prompt(self) -> None:
        self.set_system_prompt(ascl_mod.ASCL_SYSTEM_PROMPT)
        self.app.set_status("ASCL-промпт установлен в системный промпт — модель будет рисовать картинки кодом", "good")

    def test_connection(self) -> None:
        cfg = self._collect_cfg(save=True)
        self.conn_lbl.configure(text="Проверяю связь…", fg=WARN)
        self.app.set_status("Проверяю связь с сервером нейросети…", "busy")

        def work() -> List[str]:
            return llm.list_models(cfg)

        def done(models: List[str]) -> None:
            self._models = models
            self.model_combo.configure(values=models)
            cur = self.model_var.get().strip()
            if models and cur not in models and (not cur or cur in ("llama3.1", "local-model", "gpt-4o-mini")):
                self.model_var.set(models[0])
            self.conn_lbl.configure(text=f"✓ Связь есть · моделей: {len(models)}", fg=GOOD)
            self._collect_cfg(save=True)
            self.app.set_status(f"Связь установлена: доступно моделей — {len(models)}", "good")
            if not models:
                self.conn_lbl.configure(text="✓ Сервер отвечает, но список моделей пуст — впиши название вручную", fg=WARN)

        def fail(exc: Exception) -> None:
            self.conn_lbl.configure(text=f"✕ {exc}", fg=ERR)
            self.app.set_status("Связь не установлена — смотри подсказку слева", "err")

        self.run_async(work, done, on_error=fail, busy_text="Проверяю связь…")

    # ------------------------------------------------------------ транскрипт
    def _text_widget_append(self, text: str, *tags: str) -> None:
        t = self.transcript
        t.configure(state="normal")
        t.insert("end", text, *tags)
        t.configure(state="disabled")
        t.see("end")

    def _render_transcript(self) -> None:
        t = self.transcript
        t.configure(state="normal")
        t.delete("1.0", "end")
        if not self.messages:
            t.insert("end", WELCOME, "welcome")
            t.insert("end", "\nПодсказка: нажми «ASCL-промпт», напиши «нарисуй домик 16×16», затем «ASCL из ответа → в лабораторию».", "hint")
        for i, m in enumerate(self.messages):
            role = m.get("role", "user")
            content = m.get("content", "")
            if role == "user":
                t.insert("end", ("\n" if i else "") + "▸ Ты\n", "h_user")
                self._insert_rich(content + "\n")
            else:
                t.insert("end", ("\n" if i else "") + f"◆ Нейросеть · {self.model_var.get() or self.cfg.model}\n", "h_bot")
                self._insert_rich(content)
                t.insert("end", "\n")
        t.configure(state="disabled")
        if self.messages:
            t.see("end")
        else:
            t.yview_moveto(0.0)

    def _insert_rich(self, content: str, base: str = "body") -> None:
        t = self.transcript
        pos = 0
        for m in llm.FENCE_RE.finditer(content):
            if m.start() > pos:
                t.insert("end", content[pos:m.start()], base)
            lang, body = m.group(1) or "", m.group(2)
            t.insert("end", f"┌─ {lang or 'код'} ─\n", "muted")
            t.insert("end", body.rstrip("\n") + "\n", "code")
            t.insert("end", "└─\n", "muted")
            pos = m.end()
        if pos < len(content):
            t.insert("end", content[pos:], base)

    def _hotkey_send(self, _e: Any = None) -> str:
        self.send_message()
        return "break"

    # ------------------------------------------------------------- отправка
    def send_message(self) -> None:
        if self.streaming:
            self.app.set_status("Нейросеть ещё отвечает — дождись конца или нажми «Стоп»", "warn")
            return
        text = get_text(self.input_text).strip()
        if not text:
            self.set_status_chat("Сообщение пустое — напиши что-нибудь.", WARN)
            return
        cfg = self._collect_cfg(save=True)
        if not cfg.base_url:
            self.set_status_chat("Укажи Base URL сервера (например, http://localhost:11434/v1).", ERR)
            return
        if not cfg.model:
            self.set_status_chat("Укажи модель: нажми ↻ для списка или впиши название вручную.", ERR)
            return
        self.messages.append({"role": "user", "content": text})
        self._pending_user = text
        set_text(self.input_text, "")
        self._render_transcript()
        # заголовок ответа
        self._stream_model = cfg.model
        self._text_widget_append(f"\n◆ Нейросеть · {cfg.model}\n", "h_bot")
        self._assistant_text = ""
        self._stream_stopped = False
        self.stop_event.clear()
        self._drain_queue()
        self.streaming = True
        self.send_btn.configure(state="disabled")
        self.stop_btn.configure(state="normal")
        self.set_status_chat(f"Нейросеть думает… ({cfg.provider} · {cfg.model})", WARN)
        self.app.set_status(f"Нейро-чат: запрос к {cfg.model}…", "busy")
        history = [dict(m) for m in self.messages]
        worker = threading.Thread(target=self._worker, args=(cfg, history), daemon=True)
        worker.start()
        self.after(30, self._poll_stream)

    def _drain_queue(self) -> None:
        while True:
            try:
                self._q.get_nowait()
            except queue.Empty:
                break

    def _worker(self, cfg: LLMConfig, history: List[Dict[str, str]]) -> None:
        try:
            for chunk in llm.stream_chat(cfg, history, self.stop_event):
                self._q.put(("delta", chunk))
                if self.stop_event.is_set():
                    break
            self._q.put(("done", None))
        except Exception as exc:  # noqa: BLE001
            self._q.put(("error", exc))

    def _poll_stream(self) -> None:
        try:
            while True:
                kind, payload = self._q.get_nowait()
                if kind == "delta":
                    self._assistant_text += payload
                    self._text_widget_append(payload, "body")
                elif kind == "done":
                    self._finish_stream(None)
                    return
                elif kind == "error":
                    self._finish_stream(payload)
                    return
        except queue.Empty:
            pass
        if self.streaming:
            self.after(35, self._poll_stream)

    def _finish_stream(self, error: Optional[Exception]) -> None:
        self.streaming = False
        try:
            self.send_btn.configure(state="normal")
            self.stop_btn.configure(state="disabled")
        except tk.TclError:
            pass
        stopped = self.stop_event.is_set()
        text = self._assistant_text.strip("\n")
        if error is not None:
            # возвращаем сообщение пользователя в поле ввода, чтобы можно было повторить
            if self.messages and self.messages[-1].get("role") == "user":
                self.messages.pop()
            if not get_text(self.input_text).strip() and self._pending_user:
                set_text(self.input_text, self._pending_user)
            self._render_transcript()
            self._text_widget_append(f"\n⚠ Ошибка: {error}\n", "err")
            self.set_status_chat(f"Ошибка: {str(error).splitlines()[0]}", ERR)
            self.app.set_status(f"Нейро-чат: ошибка — {str(error).splitlines()[0]}", "err")
            return
        if text:
            self.messages.append({"role": "assistant", "content": self._assistant_text})
            if stopped:
                self.set_status_chat(f"Остановлено · получено {len(text)} символов", WARN)
                self.app.set_status("Генерация остановлена", "warn")
            else:
                self.set_status_chat(f"Готово · {len(text)} символов", GOOD)
                self.app.set_status(f"Ответ получен: {len(text)} символов", "good")
        else:
            if stopped:
                if self.messages and self.messages[-1].get("role") == "user":
                    # оставляем вопрос в истории — пользователь может нажать «Отправить» снова
                    pass
                self.set_status_chat("Остановлено до начала ответа", WARN)
            else:
                if self.messages and self.messages[-1].get("role") == "user":
                    self.messages.pop()
                self._render_transcript()
                self._text_widget_append("\n⚠ Сервер вернул пустой ответ.\n", "err")
                self.set_status_chat("Сервер вернул пустой ответ", WARN)
        self._render_transcript()

    def stop_stream(self) -> None:
        if not self.streaming:
            return
        self.stop_event.set()
        self._stream_stopped = True
        self.set_status_chat("Останавливаю…", WARN)
        self.stop_btn.configure(state="disabled")

    def set_status_chat(self, text: str, color: str) -> None:
        try:
            self.chat_status.configure(text=text, fg=color)
        except tk.TclError:
            pass

    # ------------------------------------------------------------ действия
    def new_dialog(self) -> None:
        if self.streaming:
            self.set_status_chat("Нельзя начать новый диалог, пока идёт ответ. Нажми «Стоп».", WARN)
            return
        self.messages.clear()
        self._render_transcript()
        self.set_status_chat("Новый диалог. Ctrl+Enter — отправить.", MUTED)
        self.app.set_status("Нейро-чат: начат новый диалог", "info")

    def _last_assistant(self) -> str:
        for m in reversed(self.messages):
            if m.get("role") == "assistant":
                return m.get("content", "")
        return ""

    def copy_last(self) -> None:
        text = self._last_assistant()
        if not text:
            self.set_status_chat("Пока нет ответа, который можно скопировать.", WARN)
            return
        self.clipboard_clear()
        self.clipboard_append(text)
        self.set_status_chat("Последний ответ скопирован в буфер.", GOOD)
        self.app.set_status("Ответ нейросети скопирован", "good")

    def save_chat(self) -> None:
        if not self.messages:
            self.set_status_chat("Диалог пуст — сохранять нечего.", WARN)
            return
        path = filedialog.asksaveasfilename(
            title="Сохранить диалог", defaultextension=".md", initialfile="nephro_chat.md",
            filetypes=[("Markdown", "*.md"), ("Текст", "*.txt"), ("Все файлы", "*.*")],
            initialdir=self.app.last_dir("chat"))
        if not path:
            return
        lines = ["# Диалог с нейросетью — NEPHRO STUDIO", "",
                 f"- Провайдер: {self.cfg.provider}", f"- Модель: {self.cfg.model}", ""]
        for m in self.messages:
            who = "## ▸ Ты" if m.get("role") == "user" else "## ◆ Нейросеть"
            lines += [who, "", m.get("content", ""), ""]
        try:
            with open(path, "w", encoding="utf-8", newline="\n") as fh:
                fh.write("\n".join(lines))
        except OSError as exc:
            messagebox.showerror("NEPHRO STUDIO", f"Не удалось сохранить диалог:\n{exc}", parent=self)
            return
        self.app.remember_dir("chat", path)
        self.app.set_status(f"Диалог сохранён: {path}", "good")
        self.set_status_chat(f"Диалог сохранён: {os.path.basename(path)}", GOOD)

    def send_ascl_from_answer(self) -> None:
        last = self._last_assistant()
        blocks = llm.extract_asc_blocks(last)
        if not blocks:
            for m in reversed(self.messages):
                if m.get("role") == "assistant":
                    blocks = llm.extract_asc_blocks(m.get("content", ""))
                    if blocks:
                        break
        if not blocks:
            self.set_status_chat("В ответе нет ASCL-кода. Включи «ASCL-промпт» и попроси нарисовать картинку кодом.", WARN)
            return
        code = blocks[-1]
        try:
            ascl_view = self.app.get_view("ascl")
            self.app.show("ascl")
            ascl_view.load_code(code, "из ответа нейросети")
            self.app.set_status(f"ASCL-код из ответа открыт в лаборатории ({len(code)} символов)", "good")
        except Exception as exc:  # noqa: BLE001
            self.set_status_chat(f"Не удалось открыть ASCL-код: {exc}", ERR)

    def attach_image_ascl(self) -> None:
        if self.streaming:
            self.set_status_chat("Дождись конца ответа или нажми «Стоп».", WARN)
            return
        path = filedialog.askopenfilename(title="Вложить картинку как ASCL-код", filetypes=IMAGE_TYPES,
                                          initialdir=self.app.last_dir("images"))
        if not path:
            return
        try:
            img = Image.open(path)
            img.load()
            img = img.convert("RGBA")
        except Exception as exc:  # noqa: BLE001
            messagebox.showerror("NEPHRO STUDIO", f"Не удалось открыть картинку:\n{exc}", parent=self)
            return
        if img.width * img.height > 9_000_000:
            self.set_status_chat("Картинка слишком большая для перевода в ASCL-текст (предел 9 Мп).", WARN)
            return
        self.app.remember_dir("images", path)
        name = os.path.basename(path)
        opts = ascl_mod.Options(
            grid_mode="fit", cols=44, resample="BOX", form="custom", color_style="ascl",
            max_colors=24, out_format="png", pixel_x=8, pixel_y=8, header=False, comments=True,
        )

        def work() -> str:
            return ascl_mod.image_to_ascl(img, opts, source=name)

        def done(code: str) -> None:
            block = (f"\n[Картинка «{name}» в формате ASCL — нарисуй, опиши или улучши её]\n"
                     f"```ascl\n{code.rstrip()}\n```\n")
            cur = get_text(self.input_text)
            set_text(self.input_text, (cur + ("\n" if cur and not cur.endswith("\n") else "") + block).lstrip("\n"))
            self.input_text.see("end")
            self.set_status_chat(f"Картинка «{name}» добавлена в сообщение как ASCL-код ({len(code)} символов).", GOOD)
            self.app.set_status(f"Картинка закодирована в ASCL: {len(code)} символов", "good")

        self.run_async(work, done, on_error=lambda exc: self.set_status_chat(f"Не удалось закодировать: {exc}", ERR),
                       busy_text="Кодирую картинку в ASCL…")

    def on_hide(self) -> None:
        try:
            self._collect_cfg(save=True)
        except tk.TclError:
            pass
