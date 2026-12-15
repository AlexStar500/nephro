"""Тема NEPHRO STUDIO: палитра, шрифты, ttk-стили, логотип и общие виджеты."""
from __future__ import annotations

import math
import os
import tkinter as tk
from tkinter import ttk
from typing import Any, Callable, Dict, Optional, Tuple

from PIL import Image, ImageDraw, ImageFilter, ImageTk

# --------------------------------------------------------------------------- #
#  Палитра «неоновая кора»
# --------------------------------------------------------------------------- #
BG = "#080b14"
BG_SOFT = "#0b1020"
PANEL = "#0f1424"
CARD = "#131a2d"
CARD2 = "#1a2339"
CARD_HI = "#222e4c"
BORDER = "#243050"
BORDER_HI = "#36466f"
TEXT = "#eef1ff"
TEXT_SOFT = "#c7cee9"
MUTED = "#8b95b8"
DIM = "#5f6a8f"
ACCENT = "#8b5cf6"
ACCENT_HI = "#a78bfa"
ACCENT_DK = "#6d3fe0"
ACCENT_SOFT = "#241c47"
CYAN = "#22d3ee"
CYAN_DK = "#0e7490"
PINK = "#f472b6"
GOOD = "#34d399"
WARN = "#fbbf24"
ERR = "#fb7185"
CODE_BG = "#070a13"
CODE_FG = "#dbe4ff"
SEL = "#33427a"
CHECKER_A, CHECKER_B = "#262d46", "#1c2236"

_NT = os.name == "nt"
_UI = "Segoe UI" if _NT else "DejaVu Sans"
_MONO = "Consolas" if _NT else "DejaVu Sans Mono"

FONT_UI = (_UI, 10)
FONT_UI_SM = (_UI, 9)
FONT_UI_B = (_UI, 10, "bold")
FONT_UI_SM_B = (_UI, 9, "bold")
FONT_H1 = (_UI, 22, "bold")
FONT_H2 = (_UI, 14, "bold")
FONT_H3 = (_UI, 11, "bold")
FONT_BRAND = (_UI, 15, "bold")
FONT_BRAND_SM = (_UI, 13, "bold")
FONT_HERO = (_UI, 30, "bold")
FONT_MONO = (_MONO, 10)
FONT_MONO_SM = (_MONO, 9)
FONT_MONO_B = (_MONO, 10, "bold")

_NAVY = "#0d1428"


# --------------------------------------------------------------------------- #
#  ttk-стили
# --------------------------------------------------------------------------- #
def apply_theme(root: tk.Misc) -> ttk.Style:
    root.configure(bg=BG)
    for pattern, value in (
        ("*TCombobox*Listbox.background", CODE_BG),
        ("*TCombobox*Listbox.foreground", TEXT),
        ("*TCombobox*Listbox.selectBackground", ACCENT),
        ("*TCombobox*Listbox.selectForeground", "#ffffff"),
        ("*TCombobox*Listbox.font", FONT_UI),
        ("*Menu.background", CARD2),
        ("*Menu.foreground", TEXT),
        ("*Menu.activeBackground", ACCENT),
        ("*Menu.activeForeground", "#ffffff"),
        ("*Menu.font", FONT_UI),
        ("*Menu.borderWidth", 0),
        ("*Menu.activeBorderWidth", 0),
    ):
        try:
            root.option_add(pattern, value)
        except tk.TclError:
            pass

    st = ttk.Style(root)
    try:
        st.theme_use("clam")
    except tk.TclError:
        pass

    st.configure(
        ".", background=BG, foreground=TEXT, font=FONT_UI, borderwidth=0,
        focuscolor=BG, troughcolor=CARD, selectbackground=SEL, selectforeground=TEXT,
    )

    # --- фоны ------------------------------------------------------------- #
    for name, color in (("TFrame", BG), ("Bg.TFrame", BG), ("Soft.TFrame", BG_SOFT),
                        ("Panel.TFrame", PANEL), ("Card.TFrame", CARD), ("Card2.TFrame", CARD2),
                        ("Side.TFrame", PANEL), ("Top.TFrame", BG)):
        st.configure(name, background=color)

    # --- подписи ---------------------------------------------------------- #
    labels = {
        "TLabel": (BG, TEXT, FONT_UI),
        "Bg.TLabel": (BG, TEXT, FONT_UI),
        "Muted.TLabel": (BG, MUTED, FONT_UI),
        "Dim.TLabel": (BG, DIM, FONT_UI_SM),
        "Panel.TLabel": (PANEL, TEXT, FONT_UI),
        "PanelMuted.TLabel": (PANEL, MUTED, FONT_UI),
        "Card.TLabel": (CARD, TEXT, FONT_UI),
        "CardMuted.TLabel": (CARD, MUTED, FONT_UI),
        "CardDim.TLabel": (CARD, DIM, FONT_UI_SM),
        "Card2.TLabel": (CARD2, TEXT, FONT_UI),
        "Card2Muted.TLabel": (CARD2, MUTED, FONT_UI),
        "CardH3.TLabel": (CARD, TEXT, FONT_H3),
        "CardH2.TLabel": (CARD, TEXT, FONT_H2),
        "Card2H3.TLabel": (CARD2, TEXT, FONT_H3),
        "BgH3.TLabel": (BG, TEXT, FONT_H3),
        "BgH2.TLabel": (BG, TEXT, FONT_H2),
        "Accent.TLabel": (BG, ACCENT_HI, FONT_UI_B),
        "Cyan.TLabel": (BG, CYAN, FONT_UI_B),
        "Good.TLabel": (BG, GOOD, FONT_UI),
        "Warn.TLabel": (BG, WARN, FONT_UI),
        "Err.TLabel": (BG, ERR, FONT_UI),
        "GoodCard.TLabel": (CARD, GOOD, FONT_UI_SM),
        "WarnCard.TLabel": (CARD, WARN, FONT_UI_SM),
        "ErrCard.TLabel": (CARD, ERR, FONT_UI_SM),
        "MutedCard.TLabel": (CARD, MUTED, FONT_UI_SM),
        "Mono.TLabel": (CODE_BG, CODE_FG, FONT_MONO),
        "MonoMuted.TLabel": (CARD, MUTED, FONT_MONO_SM),
        "Monodef.TLabel": (BG, CYAN, FONT_MONO),
    }
    for name, (bg, fg, font) in labels.items():
        st.configure(name, background=bg, foreground=fg, font=font)

    # --- кнопки ----------------------------------------------------------- #
    st.configure(
        "TButton", background=CARD2, foreground=TEXT, bordercolor=BORDER_HI,
        lightcolor=CARD2, darkcolor=CARD2, padding=(12, 7), relief="flat",
        font=FONT_UI, anchor="center", focuscolor=CARD2,
    )
    st.map(
        "TButton",
        background=[("disabled", CARD), ("pressed", ACCENT_DK), ("active", CARD_HI)],
        foreground=[("disabled", DIM), ("active", "#ffffff")],
        bordercolor=[("disabled", BORDER), ("active", ACCENT)],
        lightcolor=[("pressed", ACCENT_DK), ("active", CARD_HI), ("disabled", CARD)],
        darkcolor=[("pressed", ACCENT_DK), ("active", CARD_HI), ("disabled", CARD)],
    )
    st.configure(
        "Accent.TButton", background=ACCENT, foreground="#ffffff", bordercolor=ACCENT_HI,
        lightcolor=ACCENT, darkcolor=ACCENT, padding=(14, 7), font=FONT_UI_B, focuscolor=ACCENT,
    )
    st.map(
        "Accent.TButton",
        background=[("disabled", "#3b3363"), ("pressed", ACCENT_DK), ("active", ACCENT_HI)],
        foreground=[("disabled", "#8a84ad"), ("active", "#ffffff")],
        bordercolor=[("active", "#c4b5fd"), ("disabled", "#4a417a")],
        lightcolor=[("pressed", ACCENT_DK), ("active", ACCENT_HI), ("disabled", "#3b3363")],
        darkcolor=[("pressed", ACCENT_DK), ("active", ACCENT_HI), ("disabled", "#3b3363")],
    )
    st.configure(
        "Small.TButton", background=CARD2, foreground=TEXT, bordercolor=BORDER_HI,
        lightcolor=CARD2, darkcolor=CARD2, padding=(8, 4), font=FONT_UI_SM, focuscolor=CARD2,
    )
    st.map(
        "Small.TButton",
        background=[("disabled", CARD), ("pressed", ACCENT_DK), ("active", CARD_HI)],
        foreground=[("disabled", DIM), ("active", "#ffffff")],
        bordercolor=[("active", ACCENT), ("disabled", BORDER)],
        lightcolor=[("pressed", ACCENT_DK), ("active", CARD_HI), ("disabled", CARD)],
        darkcolor=[("pressed", ACCENT_DK), ("active", CARD_HI), ("disabled", CARD)],
    )
    st.configure(
        "AccentSmall.TButton", background=ACCENT, foreground="#ffffff", bordercolor=ACCENT_HI,
        lightcolor=ACCENT, darkcolor=ACCENT, padding=(9, 4), font=FONT_UI_SM_B, focuscolor=ACCENT,
    )
    st.map(
        "AccentSmall.TButton",
        background=[("disabled", "#3b3363"), ("pressed", ACCENT_DK), ("active", ACCENT_HI)],
        foreground=[("disabled", "#8a84ad"), ("active", "#ffffff")],
        lightcolor=[("pressed", ACCENT_DK), ("active", ACCENT_HI), ("disabled", "#3b3363")],
        darkcolor=[("pressed", ACCENT_DK), ("active", ACCENT_HI), ("disabled", "#3b3363")],
    )
    st.configure(
        "Danger.TButton", background="#351a2a", foreground="#ffc2cd", bordercolor="#6e2a48",
        lightcolor="#351a2a", darkcolor="#351a2a", padding=(12, 7), font=FONT_UI, focuscolor="#351a2a",
    )
    st.map(
        "Danger.TButton",
        background=[("disabled", CARD), ("pressed", "#5d1f3a"), ("active", "#4a2138")],
        foreground=[("disabled", DIM), ("active", "#ffffff")],
        bordercolor=[("active", ERR), ("disabled", BORDER)],
        lightcolor=[("active", "#4a2138"), ("pressed", "#5d1f3a"), ("disabled", CARD)],
        darkcolor=[("active", "#4a2138"), ("pressed", "#5d1f3a"), ("disabled", CARD)],
    )
    st.configure(
        "CyanSmall.TButton", background="#0e3a4a", foreground="#d7fbff", bordercolor="#1d7f97",
        lightcolor="#0e3a4a", darkcolor="#0e3a4a", padding=(8, 4), font=FONT_UI_SM_B, focuscolor="#0e3a4a",
    )
    st.map(
        "CyanSmall.TButton",
        background=[("disabled", CARD), ("pressed", CYAN_DK), ("active", "#15566b")],
        foreground=[("disabled", DIM), ("active", "#ffffff")],
        bordercolor=[("active", CYAN), ("disabled", BORDER)],
        lightcolor=[("active", "#15566b"), ("disabled", CARD)],
        darkcolor=[("active", "#15566b"), ("disabled", CARD)],
    )

    # --- поля ввода ------------------------------------------------------- #
    field_opts = dict(
        fieldbackground=CODE_BG, foreground=TEXT, bordercolor=BORDER,
        lightcolor=BORDER, darkcolor=BORDER, insertcolor=TEXT,
    )
    st.configure("TEntry", padding=(7, 6), **field_opts)
    st.map("TEntry",
           bordercolor=[("focus", ACCENT), ("disabled", BORDER)],
           lightcolor=[("focus", ACCENT), ("disabled", BORDER)],
           darkcolor=[("focus", ACCENT), ("disabled", BORDER)],
           fieldbackground=[("disabled", PANEL), ("readonly", CARD)])
    st.configure("TCombobox", padding=(7, 5), arrowcolor=TEXT_SOFT, selectbackground=CODE_BG,
                 selectforeground=TEXT, **field_opts)
    st.map("TCombobox",
           fieldbackground=[("readonly", CODE_BG), ("disabled", PANEL)],
           foreground=[("readonly", TEXT), ("disabled", DIM)],
           arrowcolor=[("active", CYAN), ("disabled", DIM)],
           bordercolor=[("focus", ACCENT), ("active", BORDER_HI)],
           lightcolor=[("focus", ACCENT), ("active", BORDER_HI)],
           darkcolor=[("focus", ACCENT), ("active", BORDER_HI)],
           selectbackground=[("readonly", CODE_BG)], selectforeground=[("readonly", TEXT)])
    st.configure("TSpinbox", padding=(6, 5), arrowcolor=TEXT_SOFT, format="%0.0f",
                 selectbackground=CODE_BG, selectforeground=TEXT, **field_opts)
    st.map("TSpinbox",
           fieldbackground=[("disabled", PANEL), ("readonly", CARD)],
           foreground=[("disabled", DIM)],
           arrowcolor=[("active", CYAN)],
           bordercolor=[("focus", ACCENT), ("active", BORDER_HI)],
           lightcolor=[("focus", ACCENT), ("active", BORDER_HI)],
           darkcolor=[("focus", ACCENT), ("active", BORDER_HI)])

    # --- флажки и переключатели ------------------------------------------- #
    for style_name, bg, fg in (("TCheckbutton", BG, TEXT), ("Card.TCheckbutton", CARD, TEXT),
                               ("Card2.TCheckbutton", CARD2, TEXT), ("Panel.TCheckbutton", PANEL, TEXT),
                               ("TRadiobutton", BG, TEXT), ("Card.TRadiobutton", CARD, TEXT)):
        st.configure(style_name, background=bg, foreground=fg, font=FONT_UI, focuscolor=bg,
                     indicatorbackground=CODE_BG, indicatorforeground=ACCENT, indicatorcolor=CODE_BG,
                     upperbordercolor=BORDER_HI, lowerbordercolor=BORDER_HI, padding=(2, 3))
        st.map(style_name,
               background=[("active", bg)],
               foreground=[("disabled", DIM), ("active", TEXT)],
               indicatorbackground=[("selected", ACCENT), ("pressed", ACCENT_DK), ("disabled", PANEL)],
               indicatorforeground=[("selected", "#ffffff")],
               upperbordercolor=[("selected", ACCENT_HI), ("active", ACCENT)],
               lowerbordercolor=[("selected", ACCENT_DK), ("active", ACCENT)])

    # --- вкладки ---------------------------------------------------------- #
    st.configure("TNotebook", background=BG, bordercolor=BORDER, lightcolor=BG, darkcolor=BG,
                 tabmargins=(0, 0, 0, 0))
    st.configure("TNotebook.Tab", background=PANEL, foreground=MUTED, padding=(16, 8),
                 font=FONT_UI, bordercolor=BORDER, lightcolor=PANEL, darkcolor=PANEL, focuscolor=PANEL)
    st.map("TNotebook.Tab",
           background=[("selected", CARD), ("active", CARD2)],
           foreground=[("selected", TEXT), ("active", TEXT)],
           lightcolor=[("selected", CARD), ("active", CARD2)],
           darkcolor=[("selected", CARD), ("active", CARD2)],
           expand=[("selected", (1, 1, 1, 0))])

    # --- прочее ----------------------------------------------------------- #
    st.configure("TProgressbar", troughcolor=CODE_BG, background=ACCENT, bordercolor=BORDER,
                 lightcolor=ACCENT, darkcolor=ACCENT, thickness=8)
    st.configure("TScrollbar", background=CARD2, troughcolor=BG, bordercolor=BG,
                 arrowcolor=MUTED, lightcolor=CARD2, darkcolor=CARD2, arrowsize=11, gripcount=0)
    st.map("TScrollbar", background=[("active", BORDER_HI), ("pressed", ACCENT)],
           arrowcolor=[("active", CYAN)])
    st.configure("Card.Vertical.TScrollbar", background=CARD2, troughcolor=CARD, bordercolor=CARD,
                 arrowcolor=MUTED, lightcolor=CARD2, darkcolor=CARD2, arrowsize=11, gripcount=0)
    st.map("Card.Vertical.TScrollbar", background=[("active", BORDER_HI)],
           arrowcolor=[("active", CYAN)])
    st.configure("Card.Horizontal.TScrollbar", background=CARD2, troughcolor=CARD, bordercolor=CARD,
                 arrowcolor=MUTED, lightcolor=CARD2, darkcolor=CARD2, arrowsize=9, gripcount=0, width=10)
    st.map("Card.Horizontal.TScrollbar", background=[("active", BORDER_HI)],
           arrowcolor=[("active", CYAN)])
    st.configure("TSeparator", background=BORDER)
    st.configure("Sash", sashthickness=6, gripcount=0, background=BORDER)
    st.configure("TPanedwindow", background=BG)
    return st


# --------------------------------------------------------------------------- #
#  Общие помощники
# --------------------------------------------------------------------------- #
def make_text(master: tk.Misc, *, mono: bool = False, height: int = 8, width: int = 20,
              wrap: str = "word", undo: bool = True, **kw: Any) -> tk.Text:
    """Тёмное текстовое поле в едином стиле."""
    opts: Dict[str, Any] = dict(
        height=height, width=width, wrap=wrap, undo=undo, bd=0, relief="flat",
        bg=CODE_BG, fg=CODE_FG, insertbackground=CYAN, insertwidth=2,
        selectbackground=SEL, selectforeground="#ffffff",
        highlightthickness=1, highlightbackground=BORDER, highlightcolor=ACCENT,
        padx=10, pady=8, font=FONT_MONO if mono else FONT_UI,
    )
    opts.update(kw)
    return tk.Text(master, **opts)


def make_button(master: tk.Misc, text: str, command: Callable[[], Any], *, kind: str = "ghost",
                **kw: Any) -> ttk.Button:
    style = {
        "ghost": "TButton", "accent": "Accent.TButton", "small": "Small.TButton",
        "accent_small": "AccentSmall.TButton", "danger": "Danger.TButton", "cyan_small": "CyanSmall.TButton",
    }.get(kind, kind)
    return ttk.Button(master, text=text, command=command, style=style, **kw)


def section_label(master: tk.Misc, text: str, *, bg: str = CARD, fg: str = TEXT, font: Any = FONT_H3,
                  pady: Tuple[int, int] = (0, 4), **kw: Any) -> tk.Label:
    return tk.Label(master, text=text, bg=bg, fg=fg, font=font, anchor="w", justify="left", **kw)


def hint_label(master: tk.Misc, text: str, *, bg: str = CARD, fg: str = MUTED, wraplength: int = 300,
               **kw: Any) -> tk.Label:
    return tk.Label(master, text=text, bg=bg, fg=fg, font=FONT_UI_SM, anchor="w", justify="left",
                    wraplength=wraplength, **kw)


def card(master: tk.Misc, *, bg: str = CARD, border: str = BORDER, **kw: Any) -> tk.Frame:
    return tk.Frame(master, bg=bg, bd=0, highlightthickness=1, highlightbackground=border,
                    highlightcolor=border, **kw)


def hline(master: tk.Misc, bg: str = BORDER, **kw: Any) -> tk.Frame:
    return tk.Frame(master, bg=bg, height=1, **kw)


def set_text(widget: tk.Text, text: str, *, readonly: Optional[bool] = None) -> None:
    """Безопасно заменяет содержимое Text (с сохранением состояния)."""
    state = str(widget.cget("state"))
    widget.configure(state="normal")
    widget.delete("1.0", "end")
    if text:
        widget.insert("1.0", text)
    if readonly is True or (readonly is None and state == "disabled"):
        widget.configure(state="disabled")


def get_text(widget: tk.Text) -> str:
    return widget.get("1.0", "end-1c")


def dpi_awareness() -> None:
    """Чтобы интерфейс не мылило на масштабе 125%/150% в Windows."""
    if os.name != "nt":
        return
    try:
        import ctypes
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(1)
        except Exception:  # noqa: BLE001
            ctypes.windll.user32.SetProcessDPIAware()
    except Exception:  # noqa: BLE001
        pass


def center_window(win: tk.Misc, width: int, height: int, *, parent: Optional[tk.Misc] = None) -> None:
    win.update_idletasks()
    sw = win.winfo_screenwidth()
    sh = win.winfo_screenheight()
    x = max(0, (sw - width) // 2)
    y = max(0, (sh - height) // 2)
    if parent is not None:
        try:
            px, py = parent.winfo_rootx(), parent.winfo_rooty()
            pw, ph = parent.winfo_width(), parent.winfo_height()
            x = max(0, min(sw - width, px + (pw - width) // 2))
            y = max(0, min(sh - height, py + (ph - height) // 2))
        except tk.TclError:
            pass
    win.geometry(f"{width}x{height}+{x}+{y}")


# --------------------------------------------------------------------------- #
#  Логотип (рисуется программно, без внешних файлов)
# --------------------------------------------------------------------------- #
_LOGO_CACHE: Dict[int, Image.Image] = {}
_PHOTO_CACHE: Dict[int, ImageTk.PhotoImage] = {}


def _render_logo(px: int = 512) -> Image.Image:
    s = px
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    # фон: градиент по диагонали в скруглённом квадрате
    bg = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    px_bg = bg.load()
    c1 = (36, 24, 92)
    c2 = (8, 20, 46)
    c3 = (8, 55, 82)
    for y in range(s):
        for x in range(s):
            t = (x + y) / (2.0 * s)
            if t < 0.55:
                k = t / 0.55
                col = tuple(int(c1[i] + (c2[i] - c1[i]) * k) for i in range(3))
            else:
                k = (t - 0.55) / 0.45
                col = tuple(int(c2[i] + (c3[i] - c2[i]) * k) for i in range(3))
            px_bg[x, y] = col + (255,)
    mask = Image.new("L", (s, s), 0)
    ImageDraw.Draw(mask).rounded_rectangle([8, 8, s - 8, s - 8], radius=int(s * 0.23), fill=255)
    img.paste(bg, (0, 0), mask)

    # сеть «нейронов»
    nodes = [
        (0.24, 0.34), (0.46, 0.22), (0.45, 0.50), (0.70, 0.36),
        (0.30, 0.68), (0.56, 0.72), (0.76, 0.60), (0.50, 0.88),
    ]
    links = [(0, 1), (0, 2), (1, 2), (1, 3), (2, 3), (2, 4), (2, 5), (3, 6), (4, 5), (5, 6), (4, 7), (5, 7), (2, 5), (1, 7)]
    pts = [(x * s, y * s) for x, y in nodes]
    glow = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    ld = ImageDraw.Draw(img)
    for i, (a, b) in enumerate(links):
        t = i / max(1, len(links) - 1)
        col = (int(139 + (34 - 139) * t), int(92 + (211 - 92) * t), int(246 + (238 - 246) * t))
        ld.line([pts[a], pts[b]], fill=col + (235,), width=int(s * 0.026))
        gd.line([pts[a], pts[b]], fill=col + (110,), width=int(s * 0.07))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=s * 0.035))
    img = Image.alpha_composite(img, glow)
    d = ImageDraw.Draw(img)
    line_d = ImageDraw.Draw(img)
    for i, (a, b) in enumerate(links):
        t = i / max(1, len(links) - 1)
        col = (int(139 + (34 - 139) * t), int(92 + (211 - 92) * t), int(246 + (238 - 246) * t))
        line_d.line([pts[a], pts[b]], fill=col + (255,), width=max(2, int(s * 0.024)))
    for i, (x, y) in enumerate(pts):
        r = s * (0.060 if i == 2 else 0.048)
        if i == 5:
            r = s * 0.072
        d.ellipse([x - r * 1.9, y - r * 1.9, x + r * 1.9, y + r * 1.9], fill=(20, 16, 50, 140))
        if i == 2:
            fill = (244, 114, 182, 255)
        elif i == 5:
            fill = (34, 211, 238, 255)
        else:
            fill = (238, 241, 255, 255)
        d.ellipse([x - r, y - r, x + r, y + r], fill=fill)
        if i in (2, 5):
            d.ellipse([x - r * 0.38, y - r * 0.38, x + r * 0.38, y + r * 0.38], fill=(255, 255, 255, 235))
    # рамка
    d.rounded_rectangle([8, 8, s - 8, s - 8], radius=int(s * 0.23), outline=(167, 139, 250, 150), width=max(2, int(s * 0.012)))
    return img


def logo_image(size: int = 64) -> Image.Image:
    key = int(size)
    if key not in _LOGO_CACHE:
        base = _render_logo(512)
        _LOGO_CACHE[key] = base.resize((key, key), Image.Resampling.LANCZOS)
    return _LOGO_CACHE[key]


def logo_photo(size: int = 64, master: Optional[tk.Misc] = None) -> ImageTk.PhotoImage:
    """PhotoImage логотипа; держите ссылку (кэш уже держит)."""
    key = int(size)
    if key not in _PHOTO_CACHE:
        _PHOTO_CACHE[key] = ImageTk.PhotoImage(logo_image(key), master=master)
    return _PHOTO_CACHE[key]


# --------------------------------------------------------------------------- #
#  Прокручиваемая область и подсказки
# --------------------------------------------------------------------------- #
class ScrollFrame(tk.Frame):
    """Вертикально прокручиваемая область. Контент кладите в .inner."""

    def __init__(self, master: tk.Misc, *, bg: str = CARD, scrollbar_bg: Optional[str] = None, **kw: Any):
        super().__init__(master, bg=bg, **kw)
        self._bg = bg
        self.canvas = tk.Canvas(self, bg=bg, bd=0, highlightthickness=0, yscrollincrement=24)
        sb_style = "Card.Vertical.TScrollbar" if scrollbar_bg == "card" else "Vertical.TScrollbar"
        self.vs = ttk.Scrollbar(self, orient="vertical", command=self.canvas.yview, style=sb_style)
        self.canvas.configure(yscrollcommand=self.vs.set)
        self.vs.pack(side="right", fill="y")
        self.canvas.pack(side="left", fill="both", expand=True)
        self.inner = tk.Frame(self.canvas, bg=bg)
        self._win = self.canvas.create_window((0, 0), window=self.inner, anchor="nw")
        self.inner.bind("<Configure>", self._on_inner)
        self.canvas.bind("<Configure>", self._on_canvas)

    def _on_inner(self, _e: Any = None) -> None:
        try:
            self.canvas.configure(scrollregion=self.canvas.bbox("all"))
            # прячем скроллбар, если всё влезает
            need = self.inner.winfo_reqheight() > self.canvas.winfo_height() + 2
            if need and not self.vs.winfo_ismapped():
                self.vs.pack(side="right", fill="y")
                self.canvas.pack_forget()
                self.canvas.pack(side="left", fill="both", expand=True)
            elif not need and self.vs.winfo_ismapped():
                self.vs.pack_forget()
        except tk.TclError:
            pass

    def _on_canvas(self, e: Any) -> None:
        try:
            self.canvas.itemconfigure(self._win, width=e.width)
            self._on_inner()
        except tk.TclError:
            pass

    def scroll_to_top(self) -> None:
        try:
            self.canvas.yview_moveto(0.0)
        except tk.TclError:
            pass

    def refresh(self) -> None:
        self.canvas.after_idle(self._on_inner)


class Tooltip:
    """Всплывающая подсказка при наведении."""

    def __init__(self, widget: tk.Misc, text: str, delay: int = 450):
        self.widget = widget
        self.text = text
        self.delay = delay
        self._after: Optional[str] = None
        self._tip: Optional[tk.Toplevel] = None
        widget.bind("<Enter>", self._schedule, add="+")
        widget.bind("<Leave>", self._hide, add="+")
        widget.bind("<ButtonPress>", self._hide, add="+")

    def _schedule(self, _e: Any = None) -> None:
        self._cancel()
        try:
            self._after = self.widget.after(self.delay, self._show)
        except tk.TclError:
            pass

    def _cancel(self) -> None:
        if self._after is not None:
            try:
                self.widget.after_cancel(self._after)
            except tk.TclError:
                pass
            self._after = None

    def _show(self) -> None:
        if self._tip is not None or not self.text:
            return
        try:
            x = self.widget.winfo_rootx() + 12
            y = self.widget.winfo_rooty() + self.widget.winfo_height() + 8
        except tk.TclError:
            return
        tip = tk.Toplevel(self.widget)
        tip.wm_overrideredirect(True)
        tip.configure(bg=BORDER_HI)
        lbl = tk.Label(tip, text=self.text, bg=CARD2, fg=TEXT, font=FONT_UI_SM,
                       padx=8, pady=4, justify="left", wraplength=320)
        lbl.pack(padx=1, pady=1)
        tip.update_idletasks()
        sw, sh = tip.winfo_screenwidth(), tip.winfo_screenheight()
        tw, th = tip.winfo_reqwidth(), tip.winfo_reqheight()
        x = min(x, sw - tw - 8)
        y = min(y, sh - th - 8)
        tip.geometry(f"+{x}+{y}")
        self._tip = tip

    def _hide(self, _e: Any = None) -> None:
        self._cancel()
        if self._tip is not None:
            try:
                self._tip.destroy()
            except tk.TclError:
                pass
            self._tip = None
