"""把 $$...$$ 公式渲染为透明 PNG（matplotlib mathtext，离线、无字体依赖）。

用 PNG 而不是 SVG：Chrome 对内联 matplotlib SVG 的 <use> 渲染不稳定，
PNG 在任何浏览器/离线环境下表现一致。
"""
import base64
import hashlib
import html
import os

import matplotlib
matplotlib.use("Agg")
from matplotlib.figure import Figure

_CACHE = {}


class FormulaRenderer:
    def __init__(self, out_dir: str, url_prefix: str = "assets/formulas"):
        self.out_dir = out_dir
        self.url_prefix = url_prefix
        os.makedirs(out_dir, exist_ok=True)

    def file_for(self, tex: str) -> str:
        key = hashlib.sha1(tex.encode("utf-8")).hexdigest()[:12]
        name = f"f{key}.png"
        path = os.path.join(self.out_dir, name)
        if not os.path.exists(path):
            fig = Figure(figsize=(8, 1.0), dpi=220)
            fig.patch.set_alpha(0)
            fig.text(0.01, 0.5, f"${tex}$", fontsize=16, color="black", va="center")
            fig.savefig(path, transparent=True, bbox_inches="tight", pad_inches=0.04)
        return name

    def img(self, tex: str, prefix: str | None = None) -> str:
        try:
            name = self.file_for(tex)
        except Exception as exc:  # 渲染失败时保留可读文本
            return (f'<div class="formula formula-fallback" title="公式渲染失败：{html.escape(str(exc))}">'
                    f'<code>{html.escape(tex)}</code></div>')
        src = f"{prefix or self.url_prefix}/{name}"
        return (f'<div class="formula"><img class="mathimg" src="{src}" '
                f'alt="{html.escape(tex)}" loading="lazy"></div>')

    def inline(self, tex: str) -> str:
        key = hashlib.sha1(("inline:" + tex).encode("utf-8")).hexdigest()[:12]
        name = f"i{key}.png"
        path = os.path.join(self.out_dir, name)
        if not os.path.exists(path):
            try:
                fig = Figure(figsize=(4, 0.55), dpi=260)
                fig.patch.set_alpha(0)
                fig.text(0.01, 0.5, f"${tex}$", fontsize=11, color="black", va="center")
                fig.savefig(path, transparent=True, bbox_inches="tight", pad_inches=0.02)
            except Exception:
                return f'<code>{html.escape(tex)}</code>'
        return (f'<img class="mathinline" src="{self.url_prefix}/{name}" '
                f'alt="{html.escape(tex)}">')


_RENDERER = None


def configure(out_dir: str, url_prefix: str = "assets/formulas"):
    global _RENDERER
    _RENDERER = FormulaRenderer(out_dir, url_prefix)
    return _RENDERER


def render_formula(tex: str) -> str:
    if _RENDERER is None:
        raise RuntimeError("mathrender.configure() 未调用")
    return _RENDERER.img(tex)


def render_inline(tex: str) -> str:
    if _RENDERER is None:
        raise RuntimeError("mathrender.configure() 未调用")
    return _RENDERER.inline(tex)
