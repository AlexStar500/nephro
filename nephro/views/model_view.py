"""3D-лаборатория: процедурные модели, интерактивный предпросмотр и экспорт."""
from __future__ import annotations

import os
import random
import tkinter as tk
from tkinter import filedialog, messagebox, ttk
from typing import Any, Dict, List, Optional

from PIL import Image, ImageTk

from ..engines import mesh3d
from ..engines.imglab import demo_pixel_art
from ..theme import (
    ACCENT, BG, BORDER, BORDER_HI, CARD, CARD2, CODE_BG, CYAN, ERR, FONT_H2, FONT_H3, FONT_MONO_SM,
    FONT_UI, FONT_UI_B, FONT_UI_SM, GOOD, MUTED, PINK, TEXT, TEXT_SOFT, WARN,
    ScrollFrame, card, make_button,
)
from .base import BaseView, ParamEditor

IMAGE_TYPES = [("Картинки", "*.png *.jpg *.jpeg *.bmp *.gif *.webp"), ("Все файлы", "*.*")]
EXPORT_BUTTONS = [("OBJ", "obj"), ("STL", "stl"), ("PLY", "ply"), ("GLTF", "gltf")]
EXPORT_TITLES = {"obj": "Экспорт в OBJ", "stl": "Экспорт в STL (двоичный)", "ply": "Экспорт в PLY",
                 "gltf": "Экспорт в glTF 2.0"}
EXPORT_TYPES = {
    "obj": [("Wavefront OBJ", "*.obj"), ("Все файлы", "*.*")],
    "stl": [("STL двоичный", "*.stl"), ("Все файлы", "*.*")],
    "ply": [("Stanford PLY", "*.ply"), ("Все файлы", "*.*")],
    "gltf": [("glTF 2.0", "*.gltf"), ("Все файлы", "*.*")],
}


class ModelView(BaseView):
    route = "model"
    icon = "⬢"
    title = "3D-лаборатория"
    subtitle = "Процедурные модели, рельеф из картинки, экспорт OBJ / STL / PLY / GLTF"

    def build(self) -> None:
        self.mesh: Optional[mesh3d.Mesh] = None
        self.relief_img: Optional[Image.Image] = None
        self.relief_name: str = ""
        self.gen_key = "torus_knot"
        self.label_to_key: Dict[str, str] = {}
        self.yaw = 35.0
        self.pitch = 24.0
        self.zoom = 1.0
        self._photo: Optional[ImageTk.PhotoImage] = None
        self._render_job: Optional[str] = None
        self._anim_job: Optional[str] = None
        self._redraw_job: Optional[str] = None
        self._visible = True
        self._drag_last: Optional[tuple] = None
        self._drag_moved = False

        self.paned = tk.PanedWindow(self, orient="horizontal", bg=BORDER, sashwidth=5, bd=0,
                                    relief="flat", sashrelief="flat", opaqueresize=True)
        self.paned.pack(fill="both", expand=True, padx=16, pady=(10, 12))

        # ---------------- левая панель ---------------- #
        self.left_sf = ScrollFrame(self.paned, bg=BG)
        self.left_sf.configure(width=372)
        self.paned.add(self.left_sf, minsize=344, stretch="never")
        L = self.left_sf.inner
        L.configure(width=360)

        # --- генератор --- #
        g = card(L, bg=CARD)
        g.pack(fill="x", padx=(0, 8), pady=(0, 8))
        g_in = tk.Frame(g, bg=CARD)
        g_in.pack(fill="x", padx=14, pady=12)
        tk.Label(g_in, text="Генератор формы", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w")
        labels: List[str] = []
        for key, spec in mesh3d.GENERATORS.items():
            self.label_to_key[spec["label"]] = key
            labels.append(spec["label"])
        self.gen_var = tk.StringVar(value=mesh3d.GENERATORS[self.gen_key]["label"])
        self.gen_combo = ttk.Combobox(g_in, textvariable=self.gen_var, values=labels, state="readonly", width=34)
        self.gen_combo.pack(fill="x", pady=(8, 4))
        self.gen_combo.bind("<<ComboboxSelected>>", self._gen_changed)
        self.gen_desc = tk.Label(g_in, text="", bg=CARD, fg=MUTED, font=FONT_UI_SM, anchor="w", justify="left",
                                 wraplength=310)
        self.gen_desc.pack(fill="x", pady=(0, 8))
        self.gen_params = ParamEditor(g_in, [], bg=CARD, check_style="Card.TCheckbutton")
        self.gen_params.pack(fill="x")

        # --- картинка для рельефа --- #
        self.relief_row = tk.Frame(g_in, bg=CARD)
        self.relief_btn = make_button(self.relief_row, "Картинка для рельефа…", self.choose_relief_image, kind="small")
        self.relief_btn.pack(side="left", padx=(0, 8))
        self.relief_lbl = tk.Label(self.relief_row, text="демо-пейзаж", bg=CARD, fg=MUTED, font=FONT_UI_SM, anchor="w")
        self.relief_lbl.pack(side="left", fill="x", expand=True)

        brow = tk.Frame(g_in, bg=CARD)
        brow.pack(fill="x", pady=(10, 0))
        make_button(brow, "⬢  Сгенерировать", self.generate, kind="accent").pack(side="left", fill="x", expand=True, padx=(0, 6))
        make_button(brow, "Случайно", self.randomize, kind="small").pack(side="left")

        # --- статистика --- #
        st = card(L, bg=CARD)
        st.pack(fill="x", padx=(0, 8), pady=(0, 8))
        s_in = tk.Frame(st, bg=CARD)
        s_in.pack(fill="x", padx=14, pady=12)
        tk.Label(s_in, text="Модель", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w", pady=(0, 6))
        self.stat_vars: Dict[str, tk.StringVar] = {}
        for key, label in (("verts", "Вершин"), ("faces", "Граней"), ("tris", "Треугольников"), ("size", "Габариты")):
            row = tk.Frame(s_in, bg=CARD)
            row.pack(fill="x", pady=2)
            tk.Label(row, text=label, bg=CARD, fg=MUTED, font=FONT_UI_SM, width=16, anchor="w").pack(side="left")
            var = tk.StringVar(value="—")
            self.stat_vars[key] = var
            tk.Label(row, textvariable=var, bg=CARD, fg=TEXT_SOFT, font=FONT_MONO_SM, anchor="w").pack(
                side="left", fill="x", expand=True)

        # --- вид --- #
        v = card(L, bg=CARD)
        v.pack(fill="x", padx=(0, 8), pady=(0, 8))
        v_in = tk.Frame(v, bg=CARD)
        v_in.pack(fill="x", padx=14, pady=12)
        tk.Label(v_in, text="Камера и вид", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w", pady=(0, 6))
        self.wire_var = tk.BooleanVar(value=False)
        self.rotate_var = tk.BooleanVar(value=False)
        c_row = tk.Frame(v_in, bg=CARD)
        c_row.pack(fill="x")
        ttk.Checkbutton(c_row, text="Каркас", variable=self.wire_var, style="Card.TCheckbutton",
                        command=lambda: self._schedule_render(fast=False)).pack(side="left")
        ttk.Checkbutton(c_row, text="Автоповорот", variable=self.rotate_var, style="Card.TCheckbutton",
                        command=self._toggle_rotate).pack(side="left", padx=(14, 0))
        make_button(v_in, "Сбросить камеру", self.reset_camera, kind="small").pack(anchor="w", pady=(8, 0))
        tk.Label(v_in, text="ЛКМ — вращать · колесо мыши — зум", bg=CARD, fg=MUTED,
                 font=FONT_UI_SM, anchor="w").pack(fill="x", pady=(8, 0))

        # --- экспорт --- #
        ex = card(L, bg=CARD)
        ex.pack(fill="x", padx=(0, 8), pady=(0, 8))
        e_in = tk.Frame(ex, bg=CARD)
        e_in.pack(fill="x", padx=14, pady=12)
        tk.Label(e_in, text="Экспорт", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w", pady=(0, 8))
        er = tk.Frame(e_in, bg=CARD)
        er.pack(fill="x")
        for label, fmt in EXPORT_BUTTONS:
            make_button(er, label, lambda f=fmt: self.export_dialog(f), kind="small").pack(side="left", padx=(0, 6))
        make_button(e_in, "Сохранить PNG-рендер", self.save_render, kind="cyan_small").pack(anchor="w", fill="x", pady=(8, 0))
        tk.Label(e_in, text="OBJ — универсальный, STL — для 3D-печати, PLY — с цветами вершин, GLTF — для браузера и движков.",
                 bg=CARD, fg=MUTED, font=FONT_UI_SM, anchor="w", justify="left", wraplength=310).pack(fill="x", pady=(8, 0))

        # ---------------- превью ---------------- #
        right = tk.Frame(self.paned, bg=CARD, highlightthickness=1, highlightbackground=BORDER)
        self.paned.add(right, minsize=440, stretch="always")
        head = tk.Frame(right, bg=CARD)
        head.pack(fill="x", padx=14, pady=(10, 6))
        tk.Label(head, text="3D-предпросмотр", bg=CARD, fg=TEXT, font=FONT_H3).pack(side="left")
        self.cam_lbl = tk.Label(head, text="", bg=CARD, fg=CYAN, font=FONT_MONO_SM)
        self.cam_lbl.pack(side="right")
        self.canvas = tk.Canvas(right, bg=CODE_BG, highlightthickness=0, bd=0, cursor="fleur")
        self.canvas.pack(fill="both", expand=True, padx=10, pady=(0, 10))
        self.canvas.bind("<Configure>", self._on_canvas_configure)
        self.canvas.bind("<ButtonPress-1>", self._on_drag_start)
        self.canvas.bind("<B1-Motion>", self._on_drag)
        self.canvas.bind("<ButtonRelease-1>", self._on_drag_end)
        self.canvas.bind("<MouseWheel>", self._on_wheel)
        self.canvas.bind("<Double-Button-1>", lambda _e: self.reset_camera())

        self._gen_changed()
        self.after(150, self.left_sf.refresh)

    # ------------------------------------------------------------- генератор
    def _gen_changed(self, _e: Any = None) -> None:
        key = self.label_to_key.get(self.gen_var.get(), "torus_knot")
        changed = key != self.gen_key
        self.gen_key = key
        spec = mesh3d.GENERATORS[key]
        self.gen_desc.configure(text=spec["desc"])
        self.gen_params.build(spec["params"])
        for w in self.gen_params.widgets.values():
            try:
                w.bind("<Return>", lambda _e: self.generate(), add="+")
            except tk.TclError:
                pass
        if key == "relief":
            self.relief_row.pack(fill="x", pady=(8, 0))
        else:
            self.relief_row.pack_forget()
        if changed:
            self.yaw, self.pitch, self.zoom = 35.0, 24.0, 1.0
        self.generate()

    def randomize(self) -> None:
        params = mesh3d.random_params(self.gen_key, seed=random.randrange(1_000_000))
        self.gen_params.set_values(params)
        self.generate()

    def choose_relief_image(self) -> None:
        path = filedialog.askopenfilename(title="Картинка для рельефа", filetypes=IMAGE_TYPES,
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
        if img.width * img.height > 30_000_000:
            messagebox.showwarning("NEPHRO STUDIO", "Картинка слишком большая для рельефа (больше 30 Мп).", parent=self)
            return
        self.app.remember_dir("images", path)
        self.relief_img = img
        self.relief_name = os.path.basename(path)
        self.relief_lbl.configure(text=f"{self.relief_name} · {img.width}×{img.height}")
        if self.gen_key == "relief":
            self.generate()

    def generate(self) -> None:
        key = self.gen_key
        params = self.gen_params.values()
        try:
            if key == "relief":
                img = self.relief_img if self.relief_img is not None else demo_pixel_art()
                mesh = mesh3d.relief_from_image(
                    img, resolution=int(params.get("resolution", 56)), height=float(params.get("height", 0.9)),
                    invert=bool(params.get("invert", False)))
            else:
                mesh = mesh3d.make_mesh(key, params)
        except Exception as exc:  # noqa: BLE001
            messagebox.showerror("NEPHRO STUDIO", f"Не удалось построить модель:\n{exc}", parent=self)
            return
        self.mesh = mesh
        self._update_stats()
        self._schedule_render(fast=False, delay=10)
        self.app.set_status(
            f"3D: {mesh.name} — {mesh.vertex_count} вершин, {len(mesh.triangles())} треугольников", "good")

    def _update_stats(self) -> None:
        if self.mesh is None:
            return
        st = self.mesh.stats()
        self.stat_vars["verts"].set(str(st["vertices"]))
        self.stat_vars["faces"].set(str(st["faces"]))
        self.stat_vars["tris"].set(str(st["triangles"]))
        sx, sy, sz = st["size"]
        self.stat_vars["size"].set(f"{sx:.2f} × {sy:.2f} × {sz:.2f}")

    # --------------------------------------------------------------- камера
    def _on_canvas_configure(self, _e: Any = None) -> None:
        self._schedule_render(fast=True, delay=90)

    def _on_drag_start(self, e: Any) -> None:
        self._drag_last = (e.x, e.y)
        self._drag_moved = False

    def _on_drag(self, e: Any) -> None:
        if self._drag_last is None:
            return
        dx = e.x - self._drag_last[0]
        dy = e.y - self._drag_last[1]
        self._drag_last = (e.x, e.y)
        if dx == 0 and dy == 0:
            return
        self._drag_moved = True
        self.yaw = (self.yaw + dx * 0.55) % 360.0
        self.pitch = max(-88.0, min(88.0, self.pitch + dy * 0.45))
        self._update_cam_lbl()
        self._schedule_render(fast=True, delay=10)

    def _on_drag_end(self, _e: Any = None) -> None:
        self._drag_last = None
        if self._drag_moved:
            self._schedule_render(fast=False, delay=60)

    def _on_wheel(self, e: Any) -> None:
        delta = getattr(e, "delta", 0)
        factor = 1.12 if delta > 0 else 1 / 1.12
        self.zoom = max(0.35, min(3.5, self.zoom * factor))
        self._update_cam_lbl()
        self._schedule_render(fast=True, delay=10)
        self._schedule_hq()

    def reset_camera(self) -> None:
        self.yaw, self.pitch, self.zoom = 35.0, 24.0, 1.0
        self._update_cam_lbl()
        self._schedule_render(fast=False, delay=10)

    def _update_cam_lbl(self) -> None:
        self.cam_lbl.configure(text=f"yaw {self.yaw:5.1f}°  pitch {self.pitch:5.1f}°  zoom {self.zoom:.2f}×")

    # ---------------------------------------------------------------- рендер
    def _schedule_hq(self) -> None:
        if self._hq_job is not None:
            try:
                self.after_cancel(self._hq_job)
            except tk.TclError:
                pass
        self._hq_job = self.after(240, lambda: self._do_render(fast=False))

    _hq_job: Optional[str] = None

    def _schedule_render(self, fast: bool = False, delay: int = 15, key: str = "main") -> None:
        if self._render_job is not None:
            try:
                self.after_cancel(self._render_job)
            except tk.TclError:
                pass
        self._render_job = self.after(delay, lambda: self._do_render(fast=fast))

    def _do_render(self, fast: bool = False) -> None:
        self._render_job = None
        c = self.canvas
        try:
            cw, ch = c.winfo_width(), c.winfo_height()
        except tk.TclError:
            return
        if cw < 30 or ch < 30:
            return
        if self.mesh is None:
            c.delete("all")
            c.create_text(cw // 2, ch // 2, text="Выбери форму слева и нажми «Сгенерировать»",
                          fill=MUTED, font=FONT_UI)
            return
        tris = len(self.mesh.triangles())
        ss = 1 if (fast or tris > 9000) else 2
        try:
            img = mesh3d.render_mesh(
                self.mesh, (cw, ch), yaw=self.yaw, pitch=self.pitch, zoom=self.zoom,
                wireframe=bool(self.wire_var.get()), supersample=ss)
        except Exception as exc:  # noqa: BLE001
            c.delete("all")
            c.create_text(cw // 2, ch // 2, text=f"Ошибка рендера:\n{exc}", fill=ERR, font=FONT_UI_SM,
                          justify="center")
            return
        self._photo = ImageTk.PhotoImage(img, master=c)
        c.delete("all")
        c.create_image(cw // 2, ch // 2, image=self._photo, anchor="center")

    # ---------------------------------------------------------- автоповорот
    def _toggle_rotate(self) -> None:
        if self.rotate_var.get():
            self._start_rotate()
        else:
            if self._anim_job is not None:
                try:
                    self.after_cancel(self._anim_job)
                except tk.TclError:
                    pass
                self._anim_job = None
            self._schedule_hq()

    def _start_rotate(self) -> None:
        if self._anim_job is not None:
            return
        self._tick_rotate()

    def _tick_rotate(self) -> None:
        self._anim_job = None
        if not self.rotate_var.get() or not self._visible or not self.winfo_ismapped():
            return
        if self.mesh is not None and self._drag_last is None:
            self.yaw = (self.yaw + 1.6) % 360.0
            self._update_cam_lbl()
            self._do_render(fast=True)
        self._anim_job = self.after(50, self._tick_rotate)

    # ---------------------------------------------------------------- экспорт
    def _require_mesh(self) -> bool:
        if self.mesh is None:
            self.app.set_status("Сначала сгенерируй модель", "warn")
            return False
        return True

    def export_dialog(self, fmt: str) -> None:
        if not self._require_mesh():
            return
        assert self.mesh is not None
        default_name = f"{self.mesh.name}.{fmt}"
        path = filedialog.asksaveasfilename(
            title=EXPORT_TITLES.get(fmt, "Экспорт модели"), defaultextension=f".{fmt}",
            initialfile=default_name, filetypes=EXPORT_TYPES[fmt], initialdir=self.app.last_dir("models"))
        if not path:
            return
        try:
            mesh3d.export_mesh(self.mesh, path, fmt=fmt)
            size = os.path.getsize(path)
        except Exception as exc:  # noqa: BLE001
            messagebox.showerror("NEPHRO STUDIO", f"Не удалось экспортировать модель:\n{exc}", parent=self)
            return
        self.app.remember_dir("models", path)
        self.app.set_status(f"Модель экспортирована: {path} ({size:,} байт)".replace(",", " "), "good")

    def save_render(self, path: Optional[str] = None) -> None:
        if not self._require_mesh():
            return
        assert self.mesh is not None
        if not path:
            path = filedialog.asksaveasfilename(
                title="Сохранить PNG-рендер", defaultextension=".png",
                initialfile=f"{self.mesh.name}_render.png", filetypes=[("PNG", "*.png"), ("Все файлы", "*.*")],
                initialdir=self.app.last_dir("models"))
        if not path:
            return
        try:
            img = mesh3d.render_mesh(
                self.mesh, (1280, 960), yaw=self.yaw, pitch=self.pitch, zoom=self.zoom,
                wireframe=bool(self.wire_var.get()), supersample=2)
            img.save(path, "PNG", optimize=True)
        except Exception as exc:  # noqa: BLE001
            messagebox.showerror("NEPHRO STUDIO", f"Не удалось сохранить рендер:\n{exc}", parent=self)
            return
        self.app.remember_dir("models", path)
        self.app.set_status(f"PNG-рендер сохранён: {path}", "good")

    # ---------------------------------------------------------------- жизнь
    def on_show(self) -> None:
        self._visible = True
        self._update_cam_lbl()
        self._schedule_render(fast=False, delay=60)
        if self.rotate_var.get():
            self._start_rotate()

    def on_hide(self) -> None:
        self._visible = False
