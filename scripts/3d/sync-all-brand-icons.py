"""Synchronize ALL FolloWeight brand icons, favicons, PWA assets, Store icon, and Android resources
from the authoritative transparent simplified green FW swoosh logo (`public/brand/fw-logo-new.png`).
"""

from __future__ import annotations

import base64
import glob
import io
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
SRC_LOGO = ROOT / "public" / "brand" / "fw-logo-new.png"
PUBLIC_DIR = ROOT / "public"
ICONS_DIR = PUBLIC_DIR / "icons"
BRAND_QA_DIR = PUBLIC_DIR / "brand" / "qa"
STORE_ICON = ROOT / "store-assets" / "icon-512x512.png"
ANDROID_RES_DIR = ROOT / "android" / "app" / "src" / "main" / "res"

OBSIDIAN_RGB = (7, 12, 11)
OBSIDIAN_RGBA = (7, 12, 11, 255)


def crop_tight_rgba(src: Image.Image) -> Image.Image:
    rgba = src.convert("RGBA")
    bbox = rgba.getbbox()
    return rgba.crop(bbox) if bbox else rgba


def fit_on_canvas(
    logo_rgba: Image.Image,
    width: int,
    height: int,
    fill_ratio: float,
    bg_rgba: tuple[int, int, int, int] = (0, 0, 0, 0),
) -> Image.Image:
    """Center logo_rgba cleanly on a width x height canvas without distorting aspect ratio."""
    lw, lh = logo_rgba.size
    max_w = max(1, int(round(width * fill_ratio)))
    max_h = max(1, int(round(height * fill_ratio)))
    scale = min(max_w / lw, max_h / lh)
    target_w = max(1, int(round(lw * scale)))
    target_h = max(1, int(round(lh * scale)))
    resized = logo_rgba.resize((target_w, target_h), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (width, height), bg_rgba)
    px = (width - target_w) // 2
    py = (height - target_h) // 2
    canvas.alpha_composite(resized, (px, py))
    return canvas


def fit_circle_badge(
    logo_rgba: Image.Image,
    size: int,
    fill_ratio: float = 0.78,
) -> Image.Image:
    """Create a transparent circular obsidian badge with the new FW logo inside (for ic_launcher_round)."""
    inner = fit_on_canvas(logo_rgba, size, size, fill_ratio=fill_ratio, bg_rgba=OBSIDIAN_RGBA)
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((0, 0, size - 1, size - 1), fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(inner, (0, 0), mask)
    return out


def save_icon_svg(logo_rgba: Image.Image, out_svg: Path) -> None:
    """Write a transparent SVG icon embedding the crisp 256x256 transparent PNG of the new FW logo."""
    badge = fit_on_canvas(logo_rgba, 256, 256, fill_ratio=0.94, bg_rgba=(0, 0, 0, 0))
    buf = io.BytesIO()
    badge.save(buf, format="PNG", optimize=True)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">\n'
        f'  <image href="data:image/png;base64,{b64}" x="0" y="0" width="512" height="512" preserveAspectRatio="xMidYMid meet"/>\n'
        "</svg>\n"
    )
    out_svg.write_text(svg, encoding="utf-8")


def main() -> None:
    if not SRC_LOGO.exists():
        raise FileNotFoundError(f"Missing authoritative logo source: {SRC_LOGO}")

    logo_tight = crop_tight_rgba(Image.open(SRC_LOGO))
    print(f"Source tight FW logo: {logo_tight.size} RGBA")

    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    BRAND_QA_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Transparent Web & PWA favicons/icons (no dark square background)
    fit_on_canvas(logo_tight, 16, 16, 0.98).save(ICONS_DIR / "favicon-16.png", optimize=True)
    fit_on_canvas(logo_tight, 32, 32, 0.96).save(ICONS_DIR / "favicon-32.png", optimize=True)
    fit_on_canvas(logo_tight, 48, 48, 0.95).save(ICONS_DIR / "favicon-48.png", optimize=True)
    fit_on_canvas(logo_tight, 192, 192, 0.94).save(ICONS_DIR / "icon-192.png", optimize=True)
    fit_on_canvas(logo_tight, 512, 512, 0.92).save(ICONS_DIR / "icon-512.png", optimize=True)

    # Multi-resolution transparent favicon.ico (16x16, 32x32, 48x48)
    ico_base = fit_on_canvas(logo_tight, 256, 256, 0.96)
    ico_base.save(
        PUBLIC_DIR / "favicon.ico",
        format="ICO",
        sizes=[(16, 16), (32, 32), (48, 48)],
    )

    # Apple touch icon (opaque obsidian RGB required by iOS home screen)
    fit_on_canvas(logo_tight, 180, 180, 0.82, bg_rgba=OBSIDIAN_RGBA).convert("RGB").save(
        ICONS_DIR / "apple-touch-icon.png", optimize=True
    )

    # Maskable PWA icon (obsidian background + safe zone)
    fit_on_canvas(logo_tight, 512, 512, 0.68, bg_rgba=OBSIDIAN_RGBA).convert("RGB").save(
        ICONS_DIR / "icon-maskable-512.png", optimize=True
    )

    # Transparent SVG icon
    save_icon_svg(logo_tight, ICONS_DIR / "icon.svg")

    # QA helper icons
    fit_on_canvas(logo_tight, 24, 24, 0.96).save(BRAND_QA_DIR / "icon-24.png", optimize=True)
    fit_on_canvas(logo_tight, 48, 48, 0.96).save(BRAND_QA_DIR / "icon-48.png", optimize=True)

    # Also keep fw-logo-icon.png tightly aligned
    fit_on_canvas(logo_tight, 512, 512, 0.94).save(
        PUBLIC_DIR / "brand" / "fw-logo-icon.png", optimize=True
    )
    print("Updated Web favicons, PWA icons, SVG, and QA icons.")

    # 2. Google Play Store 512x512 opaque RGB icon
    STORE_ICON.parent.mkdir(parents=True, exist_ok=True)
    fit_on_canvas(logo_tight, 512, 512, 0.84, bg_rgba=OBSIDIAN_RGBA).convert("RGB").save(
        STORE_ICON, optimize=True
    )
    print(f"Updated Play Store icon: {STORE_ICON}")

    # 3. Android mipmap launcher icons
    launcher_files = sorted(glob.glob(str(ANDROID_RES_DIR / "mipmap-*" / "ic_launcher*.png")))
    for path_str in launcher_files:
        p = Path(path_str)
        with Image.open(p) as existing:
            w, h = existing.size
        if p.name == "ic_launcher_foreground.png":
            fit_on_canvas(logo_tight, w, h, 0.68).save(p, optimize=True)
        elif p.name == "ic_launcher_round.png":
            fit_circle_badge(logo_tight, w, fill_ratio=0.78).save(p, optimize=True)
        else:
            fit_on_canvas(logo_tight, w, h, 0.90).save(p, optimize=True)
    print(f"Updated {len(launcher_files)} Android mipmap launcher icons.")

    # 4. Android splash screens (opaque RGB on obsidian)
    splash_files = sorted(glob.glob(str(ANDROID_RES_DIR / "drawable*" / "splash.png")))
    for path_str in splash_files:
        p = Path(path_str)
        with Image.open(p) as existing:
            w, h = existing.size
        min_side = min(w, h)
        ratio = (min_side * 0.56) / max(w, 1) if w < h else (min_side * 0.56) / max(h, 1)
        # Fit relative to min dimension cleanly
        lw, lh = logo_tight.size
        target_w = max(1, int(round(min_side * 0.58)))
        target_h = max(1, int(round(lh * (target_w / lw))))
        resized = logo_tight.resize((target_w, target_h), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (w, h), OBSIDIAN_RGBA)
        canvas.alpha_composite(resized, ((w - target_w) // 2, (h - target_h) // 2))
        canvas.convert("RGB").save(p, optimize=True)
    print(f"Updated {len(splash_files)} Android splash screens.")


if __name__ == "__main__":
    main()
