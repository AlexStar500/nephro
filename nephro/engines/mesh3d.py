"""3D-лаборатория Nephro Studio.

Процедурные меши (примитивы, торический узел, суперформа, ландшафт, рельеф из
картинки), экспорт в OBJ / STL / PLY / GLTF 2.0 и программный рендер (PIL).
Требуется NumPy (для остальных модулей он необязателен).
"""
from __future__ import annotations

import base64
import json
import math
import random
import struct
from collections import OrderedDict
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np
from PIL import Image, ImageDraw, ImageOps


# --------------------------------------------------------------------------- #
#  Меш
# --------------------------------------------------------------------------- #
@dataclass
class Mesh:
    vertices: np.ndarray
    faces: List[Tuple[int, ...]]
    name: str = "mesh"
    colors: Optional[np.ndarray] = None  # (N, 3) uint8, необязательно

    def __post_init__(self) -> None:
        self.vertices = np.asarray(self.vertices, dtype=np.float64).reshape(-1, 3)
        self.faces = [tuple(int(i) for i in f) for f in self.faces]
        if self.colors is not None:
            c = np.asarray(self.colors)
            if c.ndim == 1:
                c = c.reshape(-1, 3)
            self.colors = np.clip(c, 0, 255).astype(np.uint8)

    # --- свойства ---------------------------------------------------------- #
    @property
    def vertex_count(self) -> int:
        return int(self.vertices.shape[0])

    @property
    def face_count(self) -> int:
        return len(self.faces)

    def bounds(self) -> Tuple[np.ndarray, np.ndarray]:
        return self.vertices.min(axis=0), self.vertices.max(axis=0)

    def center(self) -> np.ndarray:
        lo, hi = self.bounds()
        return (lo + hi) / 2.0

    def size(self) -> np.ndarray:
        lo, hi = self.bounds()
        return hi - lo

    def triangles(self) -> List[Tuple[int, int, int]]:
        tris: List[Tuple[int, int, int]] = []
        for f in self.faces:
            if len(f) == 3:
                tris.append((f[0], f[1], f[2]))
            elif len(f) > 3:
                for i in range(1, len(f) - 1):
                    tris.append((f[0], f[i], f[i + 1]))
        return tris

    def triangle_array(self) -> np.ndarray:
        tris = self.triangles()
        if not tris:
            return np.zeros((0, 3), dtype=np.int64)
        return np.asarray(tris, dtype=np.int64)

    def triangle_colors(self, default: Sequence[int] = (139, 92, 246)) -> Optional[np.ndarray]:
        """Средние цвета вершин для каждого треугольника (N_tri, 3) uint8."""
        if self.colors is None or len(self.colors) != self.vertex_count:
            return None
        tris = self.triangle_array()
        if len(tris) == 0:
            return None
        c = self.colors[tris].astype(np.float64).mean(axis=1)
        return np.clip(c, 0, 255).astype(np.uint8)

    # --- преобразования (на месте, возвращают self) ------------------------ #
    def copy(self) -> "Mesh":
        return Mesh(self.vertices.copy(), list(self.faces), self.name,
                    None if self.colors is None else self.colors.copy())

    def translate(self, vec: Sequence[float]) -> "Mesh":
        self.vertices = self.vertices + np.asarray(vec, dtype=np.float64)
        return self

    def scale(self, factor: Any) -> "Mesh":
        s = np.asarray(factor, dtype=np.float64)
        self.vertices = self.vertices * s
        return self

    def rotate_x(self, deg: float) -> "Mesh":
        a = math.radians(deg)
        c, s = math.cos(a), math.sin(a)
        m = np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
        self.vertices = self.vertices @ m.T
        return self

    def rotate_y(self, deg: float) -> "Mesh":
        a = math.radians(deg)
        c, s = math.cos(a), math.sin(a)
        m = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
        self.vertices = self.vertices @ m.T
        return self

    def rotate_z(self, deg: float) -> "Mesh":
        a = math.radians(deg)
        c, s = math.cos(a), math.sin(a)
        m = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
        self.vertices = self.vertices @ m.T
        return self

    def centered(self) -> "Mesh":
        return self.translate(-self.center())

    def normalized(self, target: float = 2.0) -> "Mesh":
        """Центрирует и масштабирует так, чтобы максимальный габарит был target."""
        self.centered()
        sz = self.size()
        mx = float(sz.max())
        if mx > 1e-12:
            self.vertices = self.vertices * (target / mx)
        return self

    def stats(self) -> Dict[str, Any]:
        lo, hi = self.bounds()
        sz = hi - lo
        return {
            "vertices": self.vertex_count,
            "faces": self.face_count,
            "triangles": len(self.triangles()),
            "size": (float(sz[0]), float(sz[1]), float(sz[2])),
            "min": (float(lo[0]), float(lo[1]), float(lo[2])),
            "max": (float(hi[0]), float(hi[1]), float(hi[2])),
        }


# --------------------------------------------------------------------------- #
#  Генераторы
# --------------------------------------------------------------------------- #
def cube(size: float = 1.4) -> Mesh:
    h = float(size) / 2.0
    verts = [(-h, -h, -h), (h, -h, -h), (h, h, -h), (-h, h, -h),
             (-h, -h, h), (h, -h, h), (h, h, h), (-h, h, h)]
    faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return Mesh(np.array(verts), faces, "cube")


def uv_sphere(radius: float = 1.0, segs: int = 32, rings: int = 18) -> Mesh:
    segs = max(6, min(96, int(segs)))
    rings = max(4, min(64, int(rings)))
    r = float(radius)
    verts: List[Tuple[float, float, float]] = [(0.0, 0.0, r)]
    for i in range(1, rings):
        phi = math.pi * i / rings
        z = r * math.cos(phi)
        rr = r * math.sin(phi)
        for j in range(0, segs):
            th = 2 * math.pi * j / segs
            verts.append((rr * math.cos(th), rr * math.sin(th), z))
    south = len(verts)
    verts.append((0.0, 0.0, -r))
    faces: List[Tuple[int, ...]] = []
    for j in range(segs):
        jn = (j + 1) % segs
        faces.append((0, 1 + j, 1 + jn))
    for i in range(rings - 2):
        a = 1 + i * segs
        b = a + segs
        for j in range(segs):
            jn = (j + 1) % segs
            faces.append((a + j, b + j, b + jn, a + jn))
    last = 1 + (rings - 2) * segs
    for j in range(segs):
        jn = (j + 1) % segs
        faces.append((last + j, south, last + jn))
    return Mesh(np.array(verts), faces, "sphere")


def icosphere(radius: float = 1.0, subdivisions: int = 2) -> Mesh:
    subdivisions = max(0, min(5, int(subdivisions)))
    t = (1.0 + math.sqrt(5.0)) / 2.0
    verts = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t),
             (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    faces: List[Tuple[int, int, int]] = [
        (0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11),
        (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8),
        (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9),
        (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1),
    ]
    v = [np.asarray(p, dtype=np.float64) / np.linalg.norm(p) for p in verts]
    for _ in range(subdivisions):
        cache: Dict[Tuple[int, int], int] = {}
        new_faces: List[Tuple[int, int, int]] = []

        def midpoint(a: int, b: int) -> int:
            key = (a, b) if a < b else (b, a)
            if key in cache:
                return cache[key]
            m = v[a] + v[b]
            m = m / np.linalg.norm(m)
            v.append(m)
            idx = len(v) - 1
            cache[key] = idx
            return idx

        for a, b, c in faces:
            ab, bc, ca = midpoint(a, b), midpoint(b, c), midpoint(c, a)
            new_faces += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        faces = new_faces
    verts_arr = np.asarray(v) * float(radius)
    return Mesh(verts_arr, faces, "icosphere")


def torus(R: float = 1.0, r: float = 0.35, seg_major: int = 36, seg_minor: int = 18) -> Mesh:
    seg_major = max(8, min(96, int(seg_major)))
    seg_minor = max(5, min(48, int(seg_minor)))
    R, r = float(R), float(r)
    verts: List[Tuple[float, float, float]] = []
    for i in range(seg_major):
        u = 2 * math.pi * i / seg_major
        cu, su = math.cos(u), math.sin(u)
        for j in range(seg_minor):
            v = 2 * math.pi * j / seg_minor
            rr = R + r * math.cos(v)
            verts.append((rr * cu, rr * su, r * math.sin(v)))
    faces: List[Tuple[int, ...]] = []
    for i in range(seg_major):
        inx = (i + 1) % seg_major
        for j in range(seg_minor):
            jn = (j + 1) % seg_minor
            faces.append((i * seg_minor + j, inx * seg_minor + j, inx * seg_minor + jn, i * seg_minor + jn))
    return Mesh(np.array(verts), faces, "torus")


def cylinder(radius: float = 0.65, height: float = 1.7, segs: int = 28) -> Mesh:
    segs = max(6, min(96, int(segs)))
    r = float(radius)
    h = float(height) / 2.0
    verts: List[Tuple[float, float, float]] = []
    for z in (h, -h):
        for j in range(segs):
            th = 2 * math.pi * j / segs
            verts.append((r * math.cos(th), r * math.sin(th), z))
    top_c = len(verts)
    verts.append((0.0, 0.0, h))
    bot_c = len(verts)
    verts.append((0.0, 0.0, -h))
    faces: List[Tuple[int, ...]] = []
    for j in range(segs):
        jn = (j + 1) % segs
        faces.append((j, jn, segs + jn, segs + j))          # боковина
        faces.append((top_c, jn, j))                         # верх
        faces.append((bot_c, segs + j, segs + jn))           # низ
    return Mesh(np.array(verts), faces, "cylinder")


def cone(radius: float = 0.75, height: float = 1.7, segs: int = 28) -> Mesh:
    segs = max(6, min(96, int(segs)))
    r = float(radius)
    h = float(height) / 2.0
    verts: List[Tuple[float, float, float]] = []
    for j in range(segs):
        th = 2 * math.pi * j / segs
        verts.append((r * math.cos(th), r * math.sin(th), -h))
    apex = len(verts)
    verts.append((0.0, 0.0, h))
    base_c = len(verts)
    verts.append((0.0, 0.0, -h))
    faces: List[Tuple[int, ...]] = []
    for j in range(segs):
        jn = (j + 1) % segs
        faces.append((j, jn, apex))
        faces.append((base_c, jn, j))
    return Mesh(np.array(verts), faces, "cone")


def torus_knot(
    p: float = 2, q: float = 3, radius: float = 1.0, tube: float = 0.28, segs: int = 120, sides: int = 8
) -> Mesh:
    p = max(1, min(12, int(round(p))))
    q = max(1, min(12, int(round(q))))
    segs = max(24, min(360, int(segs)))
    sides = max(4, min(32, int(sides)))
    radius = max(0.3, min(3.0, float(radius)))
    tube_r = max(0.02, min(0.9, float(tube))) * radius
    t = np.linspace(0.0, 2 * np.pi, segs, endpoint=False)
    rr = 2.0 + np.cos(q * t)
    curve = np.stack([rr * np.cos(p * t), rr * np.sin(p * t), -np.sin(q * t)], axis=1) * (radius / 3.0)
    up = np.array([0.0, 0.0, 1.0])
    verts: List[np.ndarray] = []
    for i in range(segs):
        tan = curve[(i + 1) % segs] - curve[(i - 1) % segs]
        nrm = np.linalg.norm(tan)
        tan = tan / nrm if nrm > 1e-12 else np.array([1.0, 0.0, 0.0])
        nvec = np.cross(tan, up)
        if np.linalg.norm(nvec) < 1e-6:
            nvec = np.cross(tan, np.array([1.0, 0.0, 0.0]))
        nvec = nvec / np.linalg.norm(nvec)
        bvec = np.cross(tan, nvec)
        bvec = bvec / max(1e-12, np.linalg.norm(bvec))
        for j in range(sides):
            ang = 2 * math.pi * j / sides
            verts.append(curve[i] + tube_r * (math.cos(ang) * nvec + math.sin(ang) * bvec))
    faces: List[Tuple[int, ...]] = []
    for i in range(segs):
        i2 = (i + 1) % segs
        for j in range(sides):
            j2 = (j + 1) % sides
            faces.append((i * sides + j, i2 * sides + j, i2 * sides + j2, i * sides + j2))
    mesh = Mesh(np.array(verts), faces, "torus_knot")
    return mesh.normalized(2.0)


def _superformula(angle: float, m: float, n1: float, n2: float, n3: float) -> float:
    t1 = abs(math.cos(m * angle / 4.0)) ** n2
    t2 = abs(math.sin(m * angle / 4.0)) ** n3
    base = t1 + t2
    if base < 1e-12:
        return 0.0
    return base ** (-1.0 / n1)


def supershape(
    radius: float = 1.0,
    m1: float = 7,
    m2: float = 7,
    n1: float = 0.2,
    n2: float = 1.7,
    n3: float = 0.2,
    segs: int = 44,
    rings: int = 22,
) -> Mesh:
    m1 = max(1.0, min(20.0, float(m1)))
    m2 = max(1.0, min(20.0, float(m2)))
    n1 = max(0.05, min(8.0, float(n1)))
    n2 = max(0.05, min(8.0, float(n2)))
    n3 = max(0.05, min(8.0, float(n3)))
    segs = max(8, min(96, int(segs)))
    rings = max(4, min(64, int(rings)))

    def point(theta: float, phi: float) -> Tuple[float, float, float]:
        r1 = _superformula(theta, m1, n1, n2, n3)
        r2 = _superformula(phi, m2, n1, n2, n3)
        x = r1 * math.cos(theta) * r2 * math.cos(phi)
        y = r1 * math.sin(theta) * r2 * math.cos(phi)
        z = r2 * math.sin(phi)
        return x, y, z

    verts: List[Tuple[float, float, float]] = []
    # северный полюс (phi = +pi/2)
    r2p = _superformula(math.pi / 2.0, m2, n1, n2, n3)
    verts.append((0.0, 0.0, r2p))
    for i in range(1, rings):
        phi = math.pi / 2.0 - math.pi * i / rings
        for j in range(segs):
            theta = -math.pi + 2 * math.pi * j / segs
            verts.append(point(theta, phi))
    r2n = _superformula(-math.pi / 2.0, m2, n1, n2, n3)
    south = len(verts)
    verts.append((0.0, 0.0, -r2n))
    faces: List[Tuple[int, ...]] = []
    for j in range(segs):
        jn = (j + 1) % segs
        faces.append((0, 1 + j, 1 + jn))
    for i in range(rings - 2):
        a = 1 + i * segs
        b = a + segs
        for j in range(segs):
            jn = (j + 1) % segs
            faces.append((a + j, b + j, b + jn, a + jn))
    last = 1 + (rings - 2) * segs
    for j in range(segs):
        jn = (j + 1) % segs
        faces.append((last + j, south, last + jn))
    mesh = Mesh(np.array(verts), faces, "supershape")
    return mesh.normalized(2.0 * max(0.1, float(radius)))


def _value_noise(res: int, seed: int, octaves: int, roughness: float) -> np.ndarray:
    """Фрактальный value-noise на сетке (res+1)x(res+1), значения 0..1."""
    rng = np.random.default_rng(int(seed) & 0x7FFFFFFF)
    n = res + 1
    total = np.zeros((n, n), dtype=np.float64)
    amp = 1.0
    norm = 0.0
    for o in range(max(1, min(7, int(octaves)))):
        cells = 2 ** (o + 1)
        lattice = rng.random((cells + 1, cells + 1))
        coord = np.linspace(0.0, cells, n)
        i0 = np.clip(np.floor(coord).astype(int), 0, cells - 1)
        t = coord - i0
        t = t * t * (3.0 - 2.0 * t)
        # билинейная интерполяция: сначала по x, затем по y
        a = lattice[np.ix_(i0, i0)]              # y0, x0
        b = lattice[np.ix_(i0, i0 + 1)]          # y0, x1
        c = lattice[np.ix_(i0 + 1, i0)]          # y1, x0
        d = lattice[np.ix_(i0 + 1, i0 + 1)]      # y1, x1
        tx = t[None, :]
        ty = t[:, None]
        bottom = a * (1 - tx) + b * tx
        top_row = c * (1 - tx) + d * tx
        layer = bottom * (1 - ty) + top_row * ty
        total += layer * amp
        norm += amp
        amp *= max(0.05, min(0.95, float(roughness)))
    total /= max(norm, 1e-9)
    lo, hi = total.min(), total.max()
    if hi - lo > 1e-12:
        total = (total - lo) / (hi - lo)
    return total


def terrain(
    size: float = 2.4, res: int = 40, height: float = 0.7, seed: int = 7,
    octaves: int = 4, roughness: float = 0.5
) -> Mesh:
    res = max(8, min(96, int(res)))
    n = res + 1
    noise = _value_noise(res, int(seed), octaves, roughness)
    xs = np.linspace(-size / 2.0, size / 2.0, n)
    ys = np.linspace(-size / 2.0, size / 2.0, n)
    gx, gy = np.meshgrid(xs, ys)
    gz = (noise - 0.5) * float(height)
    verts = np.stack([gx.ravel(), gy.ravel(), gz.ravel()], axis=1)
    # цвет: низ — глубокий фиолетовый, вершины — бирюзово-белые
    h = noise.ravel()
    low = np.array([52, 38, 118], dtype=np.float64)
    mid = np.array([139, 92, 246], dtype=np.float64)
    high = np.array([186, 240, 255], dtype=np.float64)
    t1 = np.clip(h * 2.0, 0, 1)[:, None]
    t2 = np.clip((h - 0.5) * 2.0, 0, 1)[:, None]
    colors = (low * (1 - t1) + mid * t1) * (1 - t2) + high * t2
    faces: List[Tuple[int, ...]] = []
    for j in range(res):
        for i in range(res):
            a = j * n + i
            faces.append((a, a + 1, a + n + 1, a + n))
    mesh = Mesh(verts, faces, "terrain", colors)
    return mesh


def relief_from_image(img: Image.Image, resolution: int = 56, height: float = 0.9, invert: bool = False) -> Mesh:
    """Картинка -> 3D-рельеф: яркость становится высотой, цвет — цветом вершин."""
    res = max(8, min(160, int(resolution)))
    n = res + 1
    rgba = img.convert("RGBA")
    bg = Image.new("RGBA", rgba.size, (12, 16, 30, 255))
    rgb = Image.alpha_composite(bg, rgba).convert("RGB").resize((n, n), Image.Resampling.LANCZOS)
    gray = ImageOps.grayscale(rgb)
    arr = np.asarray(gray, dtype=np.float64) / 255.0
    if invert:
        arr = 1.0 - arr
    xs = np.linspace(-1.0, 1.0, n)
    gx, gy = np.meshgrid(xs, xs)
    verts = np.stack([gx.ravel(), gy.ravel(), ((arr - 0.5) * float(height)).ravel()], axis=1)
    colors = np.asarray(rgb).reshape(-1, 3)
    faces: List[Tuple[int, ...]] = []
    for j in range(res):
        for i in range(res):
            a = j * n + i
            faces.append((a, a + 1, a + n + 1, a + n))
    return Mesh(verts, faces, "relief", colors)


# --------------------------------------------------------------------------- #
#  Реестр генераторов для UI/CLI
# --------------------------------------------------------------------------- #
GENERATORS: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()

GENERATORS["torus_knot"] = {
    "label": "Торический узел (переплетённая трубка)",
    "func": torus_knot,
    "desc": "Кривая (p, q), обёрнутая трубкой. Классическая форма (2, 3) похожа на сердечко из шнура.",
    "params": [
        {"name": "p", "label": "Обвитие p", "type": "int", "default": 2, "min": 1, "max": 9, "step": 1},
        {"name": "q", "label": "Обвитие q", "type": "int", "default": 3, "min": 1, "max": 9, "step": 1},
        {"name": "radius", "label": "Радиус", "type": "float", "default": 1.0, "min": 0.6, "max": 1.6, "step": 0.05},
        {"name": "tube", "label": "Толщина трубки", "type": "float", "default": 0.28, "min": 0.06, "max": 0.5, "step": 0.02},
        {"name": "segs", "label": "Сегментов вдоль", "type": "int", "default": 120, "min": 32, "max": 240, "step": 8},
        {"name": "sides", "label": "Сторон трубки", "type": "int", "default": 8, "min": 4, "max": 16, "step": 1},
    ],
}
GENERATORS["icosphere"] = {
    "label": "Икосаэдр (Icosphere)",
    "func": icosphere,
    "desc": "Максимально ровная сфера из треугольников: идеальна для игр и низкополигональных моделей.",
    "params": [
        {"name": "radius", "label": "Радиус", "type": "float", "default": 1.0, "min": 0.5, "max": 2.0, "step": 0.05},
        {"name": "subdivisions", "label": "Подразбиений (0–4)", "type": "int", "default": 2, "min": 0, "max": 4, "step": 1},
    ],
}
GENERATORS["sphere"] = {
    "label": "Сфера (UV-сфера)",
    "func": uv_sphere,
    "desc": "Классическая сфера из параллелей и меридианов.",
    "params": [
        {"name": "radius", "label": "Радиус", "type": "float", "default": 1.0, "min": 0.5, "max": 2.0, "step": 0.05},
        {"name": "segs", "label": "Сегментов", "type": "int", "default": 32, "min": 6, "max": 72, "step": 2},
        {"name": "rings", "label": "Колец", "type": "int", "default": 18, "min": 4, "max": 48, "step": 1},
    ],
}
GENERATORS["supershape"] = {
    "label": "Суперформа (звезда / капля / цветок)",
    "func": supershape,
    "desc": "Формула Гьелвига–Гранлунда: меняй m и n — и шар превращается в звезду, цветок или каплю.",
    "params": [
        {"name": "m1", "label": "m1 (лучи по долготе)", "type": "int", "default": 7, "min": 1, "max": 16, "step": 1},
        {"name": "m2", "label": "m2 (лучи по широте)", "type": "int", "default": 7, "min": 1, "max": 16, "step": 1},
        {"name": "n1", "label": "n1 (острота)", "type": "float", "default": 0.2, "min": 0.1, "max": 2.0, "step": 0.05},
        {"name": "n2", "label": "n2", "type": "float", "default": 1.7, "min": 0.1, "max": 4.0, "step": 0.1},
        {"name": "n3", "label": "n3", "type": "float", "default": 0.2, "min": 0.1, "max": 4.0, "step": 0.05},
        {"name": "segs", "label": "Сегментов", "type": "int", "default": 44, "min": 8, "max": 80, "step": 4},
        {"name": "rings", "label": "Колец", "type": "int", "default": 22, "min": 6, "max": 48, "step": 2},
    ],
}
GENERATORS["torus"] = {
    "label": "Тор (бублик)",
    "func": torus,
    "desc": "Поверхность вращения окружности.",
    "params": [
        {"name": "R", "label": "Большой радиус", "type": "float", "default": 1.0, "min": 0.6, "max": 1.6, "step": 0.05},
        {"name": "r", "label": "Малый радиус", "type": "float", "default": 0.38, "min": 0.1, "max": 0.6, "step": 0.02},
        {"name": "seg_major", "label": "Сегментов кольца", "type": "int", "default": 36, "min": 8, "max": 72, "step": 2},
        {"name": "seg_minor", "label": "Сегментов трубки", "type": "int", "default": 16, "min": 6, "max": 32, "step": 1},
    ],
}
GENERATORS["cube"] = {
    "label": "Куб",
    "func": cube,
    "desc": "Шесть квадратных граней. Основа воксельных и блочных моделей.",
    "params": [{"name": "size", "label": "Ребро", "type": "float", "default": 1.4, "min": 0.5, "max": 3.0, "step": 0.1}],
}
GENERATORS["cylinder"] = {
    "label": "Цилиндр",
    "func": cylinder,
    "desc": "Тело вращения с крышками.",
    "params": [
        {"name": "radius", "label": "Радиус", "type": "float", "default": 0.65, "min": 0.2, "max": 1.5, "step": 0.05},
        {"name": "height", "label": "Высота", "type": "float", "default": 1.7, "min": 0.3, "max": 3.0, "step": 0.1},
        {"name": "segs", "label": "Сегментов", "type": "int", "default": 28, "min": 6, "max": 64, "step": 2},
    ],
}
GENERATORS["cone"] = {
    "label": "Конус",
    "func": cone,
    "desc": "Остроконечная форма с круглым основанием.",
    "params": [
        {"name": "radius", "label": "Радиус основания", "type": "float", "default": 0.75, "min": 0.2, "max": 1.5, "step": 0.05},
        {"name": "height", "label": "Высота", "type": "float", "default": 1.7, "min": 0.3, "max": 3.0, "step": 0.1},
        {"name": "segs", "label": "Сегментов", "type": "int", "default": 28, "min": 6, "max": 64, "step": 2},
    ],
}
GENERATORS["terrain"] = {
    "label": "Ландшафт (фрактальный шум)",
    "func": terrain,
    "desc": "Горы и долины из многослойного value-шума. Меняй seed — получай новый мир.",
    "params": [
        {"name": "res", "label": "Сетка (res)", "type": "int", "default": 40, "min": 8, "max": 72, "step": 2},
        {"name": "size", "label": "Размер", "type": "float", "default": 2.4, "min": 1.0, "max": 4.0, "step": 0.1},
        {"name": "height", "label": "Высота гор", "type": "float", "default": 0.7, "min": 0.05, "max": 2.0, "step": 0.05},
        {"name": "seed", "label": "Seed", "type": "int", "default": 7, "min": 0, "max": 99999, "step": 1},
        {"name": "octaves", "label": "Октав", "type": "int", "default": 4, "min": 1, "max": 6, "step": 1},
        {"name": "roughness", "label": "Шероховатость", "type": "float", "default": 0.5, "min": 0.2, "max": 0.85, "step": 0.05},
    ],
}
GENERATORS["relief"] = {
    "label": "Рельеф из картинки",
    "func": relief_from_image,
    "desc": "Яркость картинки становится высотой. Можно выбрать свою картинку или взять демо-пейзаж.",
    "params": [
        {"name": "resolution", "label": "Разрешение сетки", "type": "int", "default": 56, "min": 8, "max": 128, "step": 4},
        {"name": "height", "label": "Высота рельефа", "type": "float", "default": 0.9, "min": 0.1, "max": 2.5, "step": 0.05},
        {"name": "invert", "label": "Инвертировать высоты", "type": "bool", "default": False},
    ],
}


def random_params(key: str, seed: Optional[int] = None) -> Dict[str, Any]:
    """Случайные параметры в допустимых пределах (для кнопки «🎲 Случайно»)."""
    rng = random.Random(seed)
    out: Dict[str, Any] = {}
    for p in GENERATORS[key]["params"]:
        t = p["type"]
        if t == "int":
            out[p["name"]] = rng.randint(int(p["min"]), int(p["max"]))
        elif t == "float":
            out[p["name"]] = round(rng.uniform(float(p["min"]), float(p["max"])), 2)
        elif t == "choice":
            out[p["name"]] = rng.choice(p["choices"])
        else:
            out[p["name"]] = bool(p["default"])
    # ограничения, чтобы случайные формы оставались красивыми
    if key == "torus_knot":
        out["segs"] = min(int(out["segs"]), 160)
        out["sides"] = min(int(out["sides"]), 12)
    if key == "terrain":
        out["res"] = min(int(out["res"]), 56)
    if key == "relief":
        out["resolution"] = min(int(out["resolution"]), 96)
        out["invert"] = False
    return out


def make_mesh(key: str, params: Optional[Dict[str, Any]] = None, **extra: Any) -> Mesh:
    """Создаёт меш по ключу генератора; параметры приводятся к типам и обрезаются."""
    if key not in GENERATORS:
        raise ValueError(f"неизвестный генератор: {key}")
    spec = GENERATORS[key]
    merged: Dict[str, Any] = {p["name"]: p.get("default") for p in spec["params"]}
    for k, v in (params or {}).items():
        if k in merged:
            merged[k] = v
    kwargs: Dict[str, Any] = {}
    for p in spec["params"]:
        name, t, val = p["name"], p["type"], merged[p["name"]]
        if t == "int":
            val = int(round(float(val)))
            if "min" in p:
                val = max(int(p["min"]), min(int(p["max"]), val))
        elif t == "float":
            val = float(val)
            if "min" in p:
                val = max(float(p["min"]), min(float(p["max"]), val))
        elif t == "bool":
            val = bool(val)
        kwargs[name] = val
    if key == "relief":
        kwargs["img"] = extra.get("img")
        if kwargs["img"] is None:
            from .imglab import demo_pixel_art
            kwargs["img"] = demo_pixel_art()
    return spec["func"](**kwargs)


# --------------------------------------------------------------------------- #
#  Экспорт
# --------------------------------------------------------------------------- #
def to_obj(mesh: Mesh) -> str:
    st = mesh.stats()
    lines = [
        "# NEPHRO STUDIO — procedural mesh",
        f"# generator: {mesh.name}",
        f"# vertices: {st['vertices']}  faces: {st['faces']}  triangles: {st['triangles']}",
        f"o {mesh.name}",
    ]
    lines += [f"v {x:.6f} {y:.6f} {z:.6f}" for x, y, z in mesh.vertices]
    lines += ["f " + " ".join(str(i + 1) for i in f) for f in mesh.faces]
    return "\n".join(lines) + "\n"


def to_stl_bytes(mesh: Mesh) -> bytes:
    tris = mesh.triangle_array()
    header = b"NEPHRO STUDIO binary STL".ljust(80, b" ")
    if len(tris) == 0:
        return header + struct.pack("<I", 0)
    v = mesh.vertices[tris]  # (T, 3, 3)
    nrm = np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0])
    lens = np.linalg.norm(nrm, axis=1, keepdims=True)
    lens[lens < 1e-12] = 1.0
    nrm = nrm / lens
    rec = np.zeros(len(tris), dtype=[("n", "<f4", (3,)), ("v", "<f4", (3, 3)), ("attr", "<u2")])
    rec["n"] = nrm.astype(np.float32)
    rec["v"] = v.astype(np.float32)
    rec["attr"] = 0
    return header + struct.pack("<I", len(tris)) + rec.tobytes()


def to_ply(mesh: Mesh) -> str:
    tris = mesh.triangle_array()
    has_col = mesh.colors is not None and len(mesh.colors) == mesh.vertex_count
    lines = [
        "ply", "format ascii 1.0", "comment NEPHRO STUDIO",
        f"element vertex {mesh.vertex_count}",
        "property float x", "property float y", "property float z",
    ]
    if has_col:
        lines += ["property uchar red", "property uchar green", "property uchar blue"]
    lines += [f"element face {len(tris)}", "property list uchar int vertex_indices", "end_header"]
    if has_col:
        for (x, y, z), (r, g, b) in zip(mesh.vertices, mesh.colors):
            lines.append(f"{x:.5f} {y:.5f} {z:.5f} {int(r)} {int(g)} {int(b)}")
    else:
        for x, y, z in mesh.vertices:
            lines.append(f"{x:.5f} {y:.5f} {z:.5f}")
    for a, b, c in tris.tolist():
        lines.append(f"3 {a} {b} {c}")
    return "\n".join(lines) + "\n"


def to_gltf(mesh: Mesh) -> str:
    """GLTF 2.0 (JSON + встроенный base64-буфер) — открывается в браузерах и движках."""
    pos = np.ascontiguousarray(mesh.vertices, dtype="<f4")
    tris = np.ascontiguousarray(mesh.triangle_array(), dtype="<u4").reshape(-1)
    has_col = mesh.colors is not None and len(mesh.colors) == mesh.vertex_count
    col = None
    if has_col:
        col = np.ascontiguousarray(mesh.colors.astype(np.float32) / 255.0, dtype="<f4")
    chunks: List[bytes] = []
    views: List[Dict[str, Any]] = []
    accessors: List[Dict[str, Any]] = []

    def add_view(data: bytes, target: int) -> int:
        offset = sum(len(c) for c in chunks)
        chunks.append(data)
        pad = (-len(data)) % 4
        if pad:
            chunks.append(b"\x00" * pad)
        views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(data), "target": target})
        return len(views) - 1

    pos_view = add_view(pos.tobytes(), 34962)
    accessors.append({
        "bufferView": pos_view, "componentType": 5126, "count": int(pos.shape[0]), "type": "VEC3",
        "min": [float(pos[:, i].min()) for i in range(3)],
        "max": [float(pos[:, i].max()) for i in range(3)],
    })
    attributes: Dict[str, int] = {"POSITION": 0}
    if col is not None:
        col_view = add_view(col.tobytes(), 34962)
        accessors.append({"bufferView": col_view, "componentType": 5126, "count": int(col.shape[0]), "type": "VEC3"})
        attributes["COLOR_0"] = 1
    idx_view = add_view(tris.tobytes(), 34963)
    accessors.append({
        "bufferView": idx_view, "componentType": 5125, "count": int(tris.size), "type": "SCALAR",
    })
    idx_acc = len(accessors) - 1
    blob = b"".join(chunks)
    uri = "data:application/octet-stream;base64," + base64.b64encode(blob).decode("ascii")
    doc = {
        "asset": {"version": "2.0", "generator": "NEPHRO STUDIO"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0, "name": mesh.name}],
        "meshes": [{"name": mesh.name, "primitives": [{"attributes": attributes, "indices": idx_acc, "mode": 4}]}],
        "buffers": [{"byteLength": len(blob), "uri": uri}],
        "bufferViews": views,
        "accessors": accessors,
    }
    return json.dumps(doc, ensure_ascii=False, indent=1)


EXPORT_FORMATS: List[Tuple[str, str]] = [
    ("obj", "Wavefront OBJ (*.obj)"),
    ("stl", "STL двоичный (*.stl)"),
    ("ply", "Stanford PLY (*.ply)"),
    ("gltf", "glTF 2.0 (*.gltf)"),
]


def export_mesh(mesh: Mesh, path: str, fmt: Optional[str] = None) -> str:
    """Сохраняет меш, формат — по расширению или явно (obj/stl/ply/gltf)."""
    if fmt:
        ext = str(fmt).lower().lstrip(".")
    else:
        parts = path.rsplit(".", 1)
        ext = parts[1].lower() if len(parts) == 2 else "obj"
    if ext in ("glb",):
        ext = "gltf"
    if ext == "obj":
        data = to_obj(mesh)
        with open(path, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(data)
    elif ext == "stl":
        with open(path, "wb") as fh:
            fh.write(to_stl_bytes(mesh))
    elif ext == "ply":
        with open(path, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(to_ply(mesh))
    elif ext == "gltf":
        with open(path, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(to_gltf(mesh))
    else:
        raise ValueError(f"неизвестный формат экспорта: {ext} (доступны obj, stl, ply, gltf)")
    return path


# --------------------------------------------------------------------------- #
#  Программный рендер (Painter's algorithm на Pillow)
# --------------------------------------------------------------------------- #
def _rotation(yaw_deg: float, pitch_deg: float) -> np.ndarray:
    y = math.radians(yaw_deg)
    p = math.radians(pitch_deg)
    rz = np.array([[math.cos(y), -math.sin(y), 0.0], [math.sin(y), math.cos(y), 0.0], [0.0, 0.0, 1.0]])
    rx = np.array([[1.0, 0.0, 0.0], [0.0, math.cos(p), math.sin(p)], [0.0, -math.sin(p), math.cos(p)]])
    return rx @ rz


def render_mesh(
    mesh: Mesh,
    size: Tuple[int, int] = (720, 560),
    *,
    yaw: float = 35.0,
    pitch: float = 24.0,
    zoom: float = 1.0,
    wireframe: bool = False,
    supersample: int = 2,
    bg_top: Tuple[int, int, int] = (9, 12, 24),
    bg_bottom: Tuple[int, int, int] = (18, 24, 48),
    base_color: Optional[Tuple[int, int, int]] = None,
) -> Image.Image:
    """Рисует меш в PIL-картинку: плоская заливка с освещением или каркас."""
    W, H = max(64, int(size[0])), max(64, int(size[1]))
    ss = 2 if supersample >= 2 else 1
    if mesh.vertex_count == 0 or mesh.face_count == 0:
        return Image.new("RGB", (W, H), bg_top)
    if mesh.face_count > 16000:
        ss = 1
    w, h = W * ss, H * ss
    # фон-градиент
    top = np.array(bg_top, dtype=np.float64)
    bot = np.array(bg_bottom, dtype=np.float64)
    t = np.linspace(0.0, 1.0, h)[:, None, None]
    bg = np.repeat(top[None, None, :] * (1 - t) + bot[None, None, :] * t, w, axis=1)
    img = Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8), "RGB")
    draw = ImageDraw.Draw(img)

    rmat = _rotation(yaw, pitch)
    verts = mesh.vertices - mesh.center()
    p = verts @ rmat.T
    radius = float(np.sqrt((p ** 2).sum(axis=1).max()))
    if radius < 1e-9:
        radius = 1.0
    scale = min(w, h) * 0.44 * float(zoom) / radius
    sx = w / 2.0 + p[:, 0] * scale
    sy = h / 2.0 - p[:, 1] * scale
    depth = p[:, 2]

    tris = mesh.triangle_array()
    if len(tris) == 0:
        return img.resize((W, H), Image.Resampling.LANCZOS)
    pts = p[tris]  # (T, 3, 3)
    nrm = np.cross(pts[:, 1] - pts[:, 0], pts[:, 2] - pts[:, 0])
    lens = np.linalg.norm(nrm, axis=1, keepdims=True)
    lens[lens < 1e-12] = 1.0
    nrm = nrm / lens
    centers = pts.mean(axis=1)
    # двустороннее освещение: нормаль разворачиваем к камере
    flipped = (nrm[:, 2] < 0)[:, None]
    nrm = np.where(flipped, -nrm, nrm)
    light = np.array([-0.32, 0.58, 0.75])
    light = light / np.linalg.norm(light)
    lam = np.clip(nrm @ light, 0.0, 1.0)
    intensity = 0.22 + 0.82 * lam
    spec = np.clip(lam, 0.0, 1.0) ** 10 * 0.35

    # базовые цвета
    tri_cols = mesh.triangle_colors()
    violet = np.array([124, 92, 246], dtype=np.float64)
    cyan = np.array([34, 211, 238], dtype=np.float64)
    if base_color is not None:
        base = np.tile(np.array(base_color, dtype=np.float64), (len(tris), 1))
    elif tri_cols is not None:
        base = tri_cols.astype(np.float64)
    else:
        zmin, zmax = float(centers[:, 2].min()), float(centers[:, 2].max())
        tv = (centers[:, 2] - zmin) / max(1e-9, zmax - zmin)
        base = violet[None, :] * (1 - tv[:, None]) + cyan[None, :] * tv[:, None]
    shaded = base * intensity[:, None] + 255.0 * spec[:, None]
    shaded = np.clip(shaded, 0, 255).astype(np.int64)
    xs = sx[tris]
    ys = sy[tris]
    order = np.argsort(centers[:, 2])

    if wireframe:
        wire_col = np.clip(base * 0.55 + np.array([70, 150, 200]) * 0.55, 0, 255).astype(np.int64)
        width = 2 if ss >= 2 else 1
        for k in order:
            if nrm[k, 2] < 0.02:
                continue
            c = (int(wire_col[k, 0]), int(wire_col[k, 1]), int(wire_col[k, 2]))
            a, b, d = k, k, k
            x0, y0 = float(xs[k, 0]), float(ys[k, 0])
            x1, y1 = float(xs[k, 1]), float(ys[k, 1])
            x2, y2 = float(xs[k, 2]), float(ys[k, 2])
            draw.line([(x0, y0), (x1, y1), (x2, y2), (x0, y0)], fill=c, width=width)
    else:
        xs_l = xs.tolist()
        ys_l = ys.tolist()
        cols_l = shaded.tolist()
        for k in order.tolist():
            c = cols_l[k]
            draw.polygon(
                [(xs_l[k][0], ys_l[k][0]), (xs_l[k][1], ys_l[k][1]), (xs_l[k][2], ys_l[k][2])],
                fill=(c[0], c[1], c[2]),
            )
    if ss > 1:
        img = img.resize((W, H), Image.Resampling.LANCZOS)
    return img
