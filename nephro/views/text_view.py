"""Текст-лаборатория: генератор на цепи Маркова, промпт-кузница, текст-инструменты."""
from __future__ import annotations

import os
import tkinter as tk
from tkinter import filedialog, messagebox, ttk
from typing import Any, Dict, List, Optional

from ..config import default_dir
from ..engines import textgen
from ..theme import (
    ACCENT, ACCENT_HI, BG, BORDER, BORDER_HI, CARD, CARD2, CYAN, ERR, FONT_H3, FONT_MONO_SM,
    FONT_UI, FONT_UI_B, FONT_UI_SM, GOOD, MUTED, PINK, TEXT, TEXT_SOFT, WARN,
    get_text, make_button, make_text, set_text,
)
from .base import BaseView


class TextView(BaseView):
    route = "text"
    icon = "✦"
    title = "Текст-лаборатория"
    subtitle = "Генератор текста, кузница промптов и 20+ операций"

    def build(self) -> None:
        self.nb = ttk.Notebook(self)
        self.nb.pack(fill="both", expand=True, padx=16, pady=(10, 12))

        self.tab_gen = ttk.Frame(self.nb, style="Bg.TFrame")
        self.tab_prompt = ttk.Frame(self.nb, style="Bg.TFrame")
        self.tab_tools = ttk.Frame(self.nb, style="Bg.TFrame")
        self.nb.add(self.tab_gen, text="  ✦  Генератор текста  ")
        self.nb.add(self.tab_prompt, text="  ✎  Промпт-кузница  ")
        self.nb.add(self.tab_tools, text="  ⚙  Текст-инструменты  ")

        self._build_generator()
        self._build_prompt_forge()
        self._build_tools()

    # ====================================================================== #
    #  Вкладка 1: генератор
    # ====================================================================== #
    def _build_generator(self) -> None:
        root = self.tab_gen
        bar = tk.Frame(root, bg=BG)
        bar.pack(fill="x", padx=4, pady=(12, 8))

        def field(label: str, widget: tk.Widget) -> None:
            tk.Label(bar, text=label, bg=BG, fg=MUTED, font=FONT_UI_SM).pack(side="left", padx=(0, 4))
            widget.pack(side="left", padx=(0, 12))

        self.gen_order = tk.StringVar(value="2")
        self.gen_words = tk.StringVar(value="80")
        self.gen_sentences = tk.StringVar(value="2")
        self.gen_seed = tk.StringVar(value="")
        self.gen_builtin = tk.BooleanVar(value=True)

        make_button(bar, "✦  Сгенерировать текст", self.generate, kind="accent").pack(side="right")
        field("Порядок цепи", ttk.Spinbox(bar, from_=1, to=5, textvariable=self.gen_order, width=5))
        field("Слов", ttk.Spinbox(bar, from_=20, to=800, increment=10, textvariable=self.gen_words, width=6))
        field("Предложений", ttk.Spinbox(bar, from_=1, to=10, textvariable=self.gen_sentences, width=5))
        field("Seed", ttk.Entry(bar, textvariable=self.gen_seed, width=8))

        panes = tk.PanedWindow(root, orient="horizontal", bg=BORDER, sashwidth=5, bd=0,
                               relief="flat", sashrelief="flat", opaqueresize=True)
        panes.pack(fill="both", expand=True, padx=4, pady=(0, 4))

        # --- корпус --- #
        left = tk.Frame(panes, bg=BG)
        panes.add(left, minsize=300, stretch="always")
        head = tk.Frame(left, bg=BG)
        head.pack(fill="x", pady=(0, 4))
        tk.Label(head, text="Корпус (текст для обучения)", bg=BG, fg=TEXT, font=FONT_H3).pack(side="left")
        ttk.Checkbutton(head, text="Встроенный корпус", variable=self.gen_builtin,
                        style="TCheckbutton").pack(side="right")
        self.corpus_text = make_text(left, height=10, wrap="word")
        self.corpus_text.pack(fill="both", expand=True)
        crow = tk.Frame(left, bg=BG)
        crow.pack(fill="x", pady=(6, 0))
        make_button(crow, "Загрузить .txt", self.load_corpus, kind="small").pack(side="left", padx=(0, 6))
        make_button(crow, "Вставить встроенный", self.fill_corpus_builtin, kind="small").pack(side="left", padx=(0, 6))
        make_button(crow, "Очистить", lambda: set_text(self.corpus_text, ""), kind="small").pack(side="left")
        self.corpus_info = tk.Label(crow, text="", bg=BG, fg=MUTED, font=FONT_UI_SM)
        self.corpus_info.pack(side="right")

        # --- результат --- #
        right = tk.Frame(panes, bg=BG)
        panes.add(right, minsize=300, stretch="always")
        rhead = tk.Frame(right, bg=BG)
        rhead.pack(fill="x", pady=(0, 4))
        tk.Label(rhead, text="Результат", bg=BG, fg=TEXT, font=FONT_H3).pack(side="left")
        self.seed_lbl = tk.Label(rhead, text="seed появится здесь", bg=BG, fg=CYAN, font=FONT_MONO_SM)
        self.seed_lbl.pack(side="left", padx=10)
        self.gen_result = make_text(right, height=10, wrap="word")
        self.gen_result.pack(fill="both", expand=True)
        rrow = tk.Frame(right, bg=BG)
        rrow.pack(fill="x", pady=(6, 0))
        make_button(rrow, "Скопировать", lambda: self._copy(get_text(self.gen_result), "Текст скопирован"),
                    kind="small").pack(side="left", padx=(0, 6))
        make_button(rrow, "Сохранить .txt", lambda: self._save_text(get_text(self.gen_result), "text.txt"),
                    kind="small").pack(side="left", padx=(0, 6))
        make_button(rrow, "Очистить", lambda: set_text(self.gen_result, ""), kind="small").pack(side="left")

        self.gen_stats = tk.Label(root, text="Генератор использует цепь Маркова: слова подбираются по вероятностям из корпуса.",
                                  bg=BG, fg=MUTED, font=FONT_UI_SM, anchor="w", justify="left")
        self.gen_stats.pack(fill="x", padx=6, pady=(2, 8))
        self.corpus_text.bind("<KeyRelease>", lambda _e: self._update_corpus_info())
        self._update_corpus_info()

    def _update_corpus_info(self) -> None:
        words = len(textgen.tokenize(get_text(self.corpus_text)))
        self.corpus_info.configure(text=f"{words} слов" if words else "пусто — возьмём встроенный")

    def fill_corpus_builtin(self) -> None:
        set_text(self.corpus_text, textgen.BUILTIN_CORPUS)
        self._update_corpus_info()
        self.app.set_status("Встроенный корпус вставлен в поле корпуса", "info")

    def load_corpus(self) -> None:
        path = filedialog.askopenfilename(title="Открыть текст-корпус",
                                          filetypes=[("Текст", "*.txt *.md *.asc *.csv"), ("Все файлы", "*.*")],
                                          initialdir=self.app.last_dir("text"))
        if not path:
            return
        try:
            data = open(path, "rb").read()
            text = None
            for enc in ("utf-8-sig", "cp1251", "latin-1"):
                try:
                    text = data.decode(enc)
                    break
                except UnicodeDecodeError:
                    continue
            text = text if text is not None else data.decode("utf-8", errors="replace")
        except OSError as exc:
            messagebox.showerror("NEPHRO STUDIO", f"Не удалось открыть файл:\n{exc}", parent=self)
            return
        if len(text) > 400_000:
            if not messagebox.askyesno("NEPHRO STUDIO",
                                       f"Файл большой ({len(text)} символов). Загрузить только первые 400 000?",
                                       parent=self):
                return
            text = text[:400_000]
        set_text(self.corpus_text, text)
        self._update_corpus_info()
        self.app.remember_dir("text", path)
        self.app.set_status(f"Корпус загружен: {os.path.basename(path)} ({len(textgen.tokenize(text))} слов)", "good")

    def generate(self) -> None:
        try:
            order = max(1, min(5, int(float(self.gen_order.get()))))
            words = max(20, min(800, int(float(self.gen_words.get()))))
            sentences = max(1, min(10, int(float(self.gen_sentences.get()))))
        except ValueError:
            self.app.set_status("Проверь числовые поля: порядок, слова, предложения", "warn")
            return
        seed_raw = self.gen_seed.get().strip()
        seed: Optional[int]
        if seed_raw:
            try:
                seed = int(seed_raw)
            except ValueError:
                self.app.set_status("Seed должен быть целым числом (или оставь поле пустым)", "warn")
                return
        else:
            seed = None
        corpus = get_text(self.corpus_text)
        result, used = textgen.generate_text(
            corpus, words=words, order=order, seed=seed, sentences=sentences,
            include_builtin=bool(self.gen_builtin.get()),
        )
        set_text(self.gen_result, result)
        self.seed_lbl.configure(text=f"seed: {used}")
        st = textgen.text_stats(result)
        self.gen_stats.configure(
            text=f"Готово: {st['words']} слов · {st['sentences']} предл. · порядок {order} · seed {used}  "
                 f"(впиши seed в поле и нажми ещё раз, чтобы повторить)")
        self.app.set_status(f"Текст сгенерирован: {st['words']} слов, seed {used}", "good")

    # ====================================================================== #
    #  Вкладка 2: промпт-кузница
    # ====================================================================== #
    def _build_prompt_forge(self) -> None:
        root = self.tab_prompt
        top = tk.Frame(root, bg=BG)
        top.pack(fill="x", padx=4, pady=(12, 8))
        tk.Label(top, text="Шаблон", bg=BG, fg=MUTED, font=FONT_UI_SM).pack(side="left", padx=(0, 6))
        self.tpl_var = tk.StringVar(value=str(textgen.PROMPT_TEMPLATES[0]["title"]))
        self.tpl_combo = ttk.Combobox(top, textvariable=self.tpl_var, state="readonly", width=30,
                                      values=[str(t["title"]) for t in textgen.PROMPT_TEMPLATES])
        self.tpl_combo.pack(side="left", padx=(0, 12))
        self.tpl_combo.bind("<<ComboboxSelected>>", self._template_changed)
        self.tpl_hint = tk.Label(top, text="", bg=BG, fg=MUTED, font=FONT_UI_SM, anchor="w")
        self.tpl_hint.pack(side="left", fill="x", expand=True)
        make_button(top, "Собрать промпт", self.build_prompt, kind="accent").pack(side="right")

        panes = tk.PanedWindow(root, orient="horizontal", bg=BORDER, sashwidth=5, bd=0,
                               relief="flat", sashrelief="flat", opaqueresize=True)
        panes.pack(fill="both", expand=True, padx=4, pady=(0, 4))

        left = tk.Frame(panes, bg=BG)
        panes.add(left, minsize=320, stretch="always")
        self.prompt_fields: Dict[str, tk.Text] = {}
        heights = {"role": 2, "task": 2, "context": 3, "constraints": 2, "format": 2, "style": 2, "examples": 3}
        for key, label in textgen.PROMPT_FIELDS:
            row = tk.Frame(left, bg=BG)
            row.pack(fill="x", pady=(0, 6))
            tk.Label(row, text=label, bg=BG, fg=TEXT_SOFT, font=FONT_UI_SM, width=13, anchor="nw").pack(
                side="left", anchor="n", pady=(6, 0))
            t = make_text(row, height=heights.get(key, 2), wrap="word", undo=True, padx=6, pady=4)
            t.pack(side="left", fill="x", expand=True)
            t.configure(font=(FONT_UI_SM[0], 8))
            self.prompt_fields[key] = t

        right = tk.Frame(panes, bg=BG)
        panes.add(right, minsize=320, stretch="always")
        rhead = tk.Frame(right, bg=BG)
        rhead.pack(fill="x", pady=(0, 4))
        tk.Label(rhead, text="Готовый промпт (Markdown — можно править)", bg=BG, fg=TEXT, font=FONT_H3).pack(side="left")
        self.prompt_out = make_text(right, height=10, wrap="word")
        self.prompt_out.pack(fill="both", expand=True)
        rrow = tk.Frame(right, bg=BG)
        rrow.pack(fill="x", pady=(6, 4))
        make_button(rrow, "Скопировать", lambda: self._copy(get_text(self.prompt_out), "Промпт скопирован"),
                    kind="small").pack(side="left", padx=(0, 6))
        make_button(rrow, "Сохранить .md", lambda: self._save_text(get_text(self.prompt_out), "prompt.md", "md"),
                    kind="small").pack(side="left", padx=(0, 6))
        make_button(rrow, "Очистить поля", self._clear_prompt_fields, kind="small").pack(side="left")
        tk.Label(root, text="Промпт состоит из разделов: роль → задача → контекст → ограничения → формат → стиль → примеры. Пустые поля не попадут в текст.",
                 bg=BG, fg=MUTED, font=FONT_UI_SM, anchor="w").pack(fill="x", padx=6, pady=(2, 8))
        self._template_changed()

    def _current_template(self) -> Dict[str, Any]:
        title = self.tpl_var.get()
        for t in textgen.PROMPT_TEMPLATES:
            if t["title"] == title:
                return t
        return textgen.PROMPT_TEMPLATES[0]

    def _template_changed(self, _e: Any = None) -> None:
        t = self._current_template()
        self.tpl_hint.configure(text=str(t.get("hint", "")))
        fields = t.get("fields", {})
        for key, widget in self.prompt_fields.items():
            set_text(widget, str(fields.get(key, "") or ""))
        self.build_prompt()

    def _clear_prompt_fields(self) -> None:
        for widget in self.prompt_fields.values():
            set_text(widget, "")
        set_text(self.prompt_out, "")
        self.app.set_status("Поля промпта очищены", "info")

    def build_prompt(self) -> None:
        data = {key: get_text(w) for key, w in self.prompt_fields.items()}
        prompt = textgen.build_prompt(data)
        set_text(self.prompt_out, prompt)
        self.app.set_status(f"Промпт собран: {len(prompt)} символов, {len(prompt.splitlines())} строк", "good")

    # ====================================================================== #
    #  Вкладка 3: текст-инструменты
    # ====================================================================== #
    def _build_tools(self) -> None:
        root = self.tab_tools
        ops = tk.Frame(root, bg=BG)
        ops.pack(fill="x", padx=4, pady=(12, 8))
        for group, items in textgen.TEXT_OPS:
            row = tk.Frame(ops, bg=BG)
            row.pack(fill="x", pady=2)
            tk.Label(row, text=group, bg=BG, fg=MUTED, font=FONT_UI_SM, width=18, anchor="w").pack(side="left")
            for op, label in items:
                make_button(row, label, lambda o=op: self.apply_text_op(o), kind="small").pack(side="left", padx=(0, 5))
        row = tk.Frame(ops, bg=BG)
        row.pack(fill="x", pady=2)
        tk.Label(row, text="Анализ", bg=BG, fg=MUTED, font=FONT_UI_SM, width=18, anchor="w").pack(side="left")
        make_button(row, "Частоты слов", lambda: self.apply_text_op("wordfreq"), kind="small").pack(side="left", padx=(0, 5))
        make_button(row, "Lorem ipsum", self.insert_lorem, kind="small").pack(side="left", padx=(0, 5))
        make_button(row, "Случайные имена", self.random_names, kind="small").pack(side="left", padx=(0, 5))

        panes = tk.PanedWindow(root, orient="horizontal", bg=BORDER, sashwidth=5, bd=0,
                               relief="flat", sashrelief="flat", opaqueresize=True)
        panes.pack(fill="both", expand=True, padx=4, pady=(0, 4))
        left = tk.Frame(panes, bg=BG)
        panes.add(left, minsize=300, stretch="always")
        tk.Label(left, text="Входной текст", bg=BG, fg=TEXT, font=FONT_H3, anchor="w").pack(fill="x", pady=(0, 4))
        self.tools_in = make_text(left, height=10, wrap="word")
        self.tools_in.pack(fill="both", expand=True)
        right = tk.Frame(panes, bg=BG)
        panes.add(right, minsize=300, stretch="always")
        tk.Label(right, text="Результат", bg=BG, fg=TEXT, font=FONT_H3, anchor="w").pack(fill="x", pady=(0, 4))
        self.tools_out = make_text(right, height=10, wrap="word")
        self.tools_out.pack(fill="both", expand=True)

        bottom = tk.Frame(root, bg=BG)
        bottom.pack(fill="x", padx=4, pady=(4, 8))
        make_button(bottom, "Скопировать результат", lambda: self._copy(get_text(self.tools_out), "Результат скопирован"),
                    kind="small").pack(side="left", padx=(0, 6))
        make_button(bottom, "Результат → во вход", self._out_to_in, kind="small").pack(side="left", padx=(0, 6))
        make_button(bottom, "Очистить всё", self._clear_tools, kind="small").pack(side="left", padx=(0, 6))
        self.tools_stats = tk.Label(root, text="", bg=BG, fg=MUTED, font=FONT_UI_SM, anchor="w")
        self.tools_stats.pack(fill="x", padx=6, pady=(0, 8))
        self._stats_job: Optional[str] = None
        self.tools_in.bind("<KeyRelease>", lambda _e: self._schedule_tools_stats())
        self._update_tools_stats()

    def _schedule_tools_stats(self) -> None:
        if self._stats_job is not None:
            try:
                self.after_cancel(self._stats_job)
            except tk.TclError:
                pass
        self._stats_job = self.after(300, self._update_tools_stats)

    def _update_tools_stats(self) -> None:
        self._stats_job = None
        st = textgen.text_stats(get_text(self.tools_in))
        read = st["reading_min"]
        read_txt = f"{read:.1f} мин" if read >= 1 else f"{max(1, round(read * 60))} сек"
        self.tools_stats.configure(
            text=f"Символов: {st['chars']} · слов: {st['words']} · уникальных: {st['unique_words']} · "
                 f"предложений: {st['sentences']} · абзацев: {st['paragraphs']} · строк: {st['lines']} · "
                 f"чтение: {read_txt} · ~токенов: {st['tokens_est']}")

    def apply_text_op(self, op: str) -> None:
        src = get_text(self.tools_in)
        if not src.strip():
            self.app.set_status("Сначала введи текст во входное поле", "warn")
            return
        try:
            if op == "wordfreq":
                freq = textgen.word_frequency(src, 20)
                if not freq:
                    res = "В тексте не найдено слов длиннее 2 символов."
                else:
                    top = max(c for _, c in freq)
                    res = "Частота слов (без служебных):\n\n" + "\n".join(
                        f"{w:<18} {c:>4}  {'█' * max(1, int(c / top * 24))}" for w, c in freq)
            else:
                res = textgen.transform_text(src, op)
        except Exception as exc:  # noqa: BLE001
            messagebox.showerror("NEPHRO STUDIO", f"Операция не удалась:\n{exc}", parent=self)
            return
        set_text(self.tools_out, res)
        self.app.set_status(f"Операция «{op}» применена: {len(src)} → {len(res)} символов", "good")

    def insert_lorem(self) -> None:
        text = textgen.lorem_ipsum(3, 3)
        set_text(self.tools_in, text)
        self._update_tools_stats()
        self.app.set_status("Lorem ipsum вставлен во входное поле", "info")

    def random_names(self) -> None:
        names = textgen.random_names(12)
        res = "Случайные имена для моделей, проектов и персонажей:\n\n" + "\n".join(f"• {n}" for n in names)
        set_text(self.tools_out, res)
        self.app.set_status("Сгенерировано 12 случайных имён", "good")

    def _out_to_in(self) -> None:
        out = get_text(self.tools_out)
        if not out.strip():
            return
        set_text(self.tools_in, out)
        self._update_tools_stats()

    def _clear_tools(self) -> None:
        set_text(self.tools_in, "")
        set_text(self.tools_out, "")
        self._update_tools_stats()

    # ------------------------------------------------------------ помощники
    def _copy(self, text: str, msg: str = "Скопировано") -> None:
        if not text:
            self.app.set_status("Нечего копировать", "warn")
            return
        self.clipboard_clear()
        self.clipboard_append(text)
        self.app.set_status(msg, "good")

    def _save_text(self, text: str, default_name: str, kind: str = "txt") -> None:
        if not text.strip():
            self.app.set_status("Нечего сохранять", "warn")
            return
        if kind == "md":
            ftypes = [("Markdown", "*.md"), ("Текст", "*.txt"), ("Все файлы", "*.*")]
            ext = ".md"
        else:
            ftypes = [("Текст", "*.txt"), ("Markdown", "*.md"), ("Все файлы", "*.*")]
            ext = ".txt"
        path = filedialog.asksaveasfilename(title="Сохранить текст", defaultextension=ext,
                                            initialfile=default_name, filetypes=ftypes,
                                            initialdir=self.app.last_dir("text"))
        if not path:
            return
        try:
            with open(path, "w", encoding="utf-8", newline="\n") as fh:
                fh.write(text)
        except OSError as exc:
            messagebox.showerror("NEPHRO STUDIO", f"Не удалось сохранить:\n{exc}", parent=self)
            return
        self.app.remember_dir("text", path)
        self.app.set_status(f"Сохранено: {path}", "good")
