"""Beyond Words uygulama ikonlarini uretir (Pillow ile).

Kullanim (proje klasorunde):
    python tools/make_icons.py

Uretilen dosyalar (public/icons/):
    icon-192.png           192x192, yuvarlak koseli kare, seffaf koseler (purpose "any")
    icon-512.png           512x512, ayni tasarim (purpose "any")
    icon-maskable-512.png  512x512, tam dolu arka plan; yazi %80 guvenli alanin icinde (purpose "maskable")
    apple-touch-icon.png   180x180, tam dolu kare (iOS koseleri kendisi yuvarlar; seffaflik olmamali)

Pillow, matplotlib ile birlikte gelir; ek kurulum gerekmez.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "icons"

BRAND = (43, 92, 255, 255)  # #2b5cff (manifest theme_color)
ACCENT = (255, 200, 61, 255)  # kucuk vurgu cizgisi
WHITE = (255, 255, 255, 255)
TEXT = "BW"
SUPERSAMPLE = 4  # kenarlar yumusak olsun diye buyuk cizip kucultuyoruz


def _font_candidates() -> list[str]:
    paths: list[str] = []
    try:
        import matplotlib  # type: ignore

        paths.append(os.path.join(matplotlib.get_data_path(), "fonts", "ttf", "DejaVuSans-Bold.ttf"))
    except Exception:
        pass
    windir = os.environ.get("WINDIR", r"C:\Windows")
    paths += [
        os.path.join(windir, "Fonts", "arialbd.ttf"),
        os.path.join(windir, "Fonts", "segoeuib.ttf"),
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ]
    return paths


def load_font(size: int) -> ImageFont.ImageFont:
    for path in _font_candidates():
        if path and os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                continue
    try:
        return ImageFont.load_default(size=size)  # Pillow >= 10.1
    except TypeError:
        return ImageFont.load_default()


def fit_font(draw: ImageDraw.ImageDraw, text: str, max_w: float, max_h: float) -> ImageFont.ImageFont:
    """Metni max_w x max_h kutusuna sigdiran en buyuk yazi boyutunu bulur."""
    lo, hi = 8, int(max_h * 2)
    best = load_font(lo)
    while lo <= hi:
        mid = (lo + hi) // 2
        font = load_font(mid)
        l, t, r, b = draw.textbbox((0, 0), text, font=font)
        if (r - l) <= max_w and (b - t) <= max_h:
            best, lo = font, mid + 1
        else:
            hi = mid - 1
    return best


def draw_icon(size: int, *, rounded: bool, safe_ratio: float) -> Image.Image:
    """safe_ratio: yazinin sigacagi alanin kenar uzunluguna orani."""
    s = size * SUPERSAMPLE
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if rounded:
        d.rounded_rectangle((0, 0, s - 1, s - 1), radius=int(s * 0.22), fill=BRAND)
    else:
        d.rectangle((0, 0, s, s), fill=BRAND)

    box = s * safe_ratio
    font = fit_font(d, TEXT, box * 0.78, box * 0.42)
    l, t, r, b = d.textbbox((0, 0), TEXT, font=font)
    tw, th = r - l, b - t
    bar_h = max(2, int(box * 0.05))
    gap = int(box * 0.07)
    total_h = th + gap + bar_h
    x = (s - tw) / 2 - l
    y = (s - total_h) / 2 - t
    d.text((x, y), TEXT, font=font, fill=WHITE)

    # Yazinin altinda kisa sari vurgu cizgisi ("kelimelerin otesi")
    bar_w = tw * 0.55
    bx0 = (s - bar_w) / 2
    by0 = (s - total_h) / 2 + th + gap
    d.rounded_rectangle((bx0, by0, bx0 + bar_w, by0 + bar_h), radius=bar_h // 2, fill=ACCENT)

    return img.resize((size, size), Image.LANCZOS)


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    targets = {
        # "any": yuvarlak koseli, kenarlara yakin
        "icon-192.png": draw_icon(192, rounded=True, safe_ratio=0.86),
        "icon-512.png": draw_icon(512, rounded=True, safe_ratio=0.86),
        # "maskable": Android ikonu daire/kare vb. ile kirpar; icerik merkezdeki %80 daire icinde kalmali.
        # Yazi kutusu %56 → kosegeni de %80'lik dairenin icinde kalir.
        "icon-maskable-512.png": draw_icon(512, rounded=False, safe_ratio=0.56),
        # iOS: seffaflik siyah gorunur → tam dolu kare; koseleri iOS yuvarlar.
        "apple-touch-icon.png": draw_icon(180, rounded=False, safe_ratio=0.80),
    }
    for name, img in targets.items():
        path = OUT_DIR / name
        if name in ("apple-touch-icon.png", "icon-maskable-512.png"):
            img = img.convert("RGB")
        img.save(path, format="PNG", optimize=True)
        print(f"yazildi: {path.relative_to(ROOT)} ({img.size[0]}x{img.size[1]})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
