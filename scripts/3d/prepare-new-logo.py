"""Prepare already-transparent simplified FolloWeight FW logo PNGs cleanly without losing RGBA alpha."""
from pathlib import Path
import shutil
import numpy as np
from PIL import Image

SRC_IMG = Path(
    r"C:\Users\chris\.gemini\antigravity\brain\e70981d4-75ff-4b39-9b31-7d0d6dcadcdf\.user_uploaded\media_1795888753553_b077eb87.png"
)
UPLOAD_DIR = Path(
    r"C:\Users\chris\.gemini\antigravity\brain\e70981d4-75ff-4b39-9b31-7d0d6dcadcdf\browser_sandbox\uploads"
)
BRAND_DIR = Path(r"D:\node animaze\node_app\vitalpulse\public\brand")
QA_LOGO_DIR = Path(r"D:\node animaze\node_app\vitalpulse\scripts\3d\qa\logo")


def extract_clean_rgba(src_path: Path) -> Image.Image:
    """Preserve the native RGBA channel cleanly, stripping faint alpha dust < 16 and tight-cropping."""
    img = Image.open(src_path).convert("RGBA")
    arr = np.asarray(img, dtype=np.uint8).copy()

    # Zero out imperceptible alpha noise (< 16) and clear hidden RGB in completely transparent pixels
    low_alpha = arr[:, :, 3] < 16
    arr[low_alpha, :] = 0

    clean = Image.fromarray(arr, mode="RGBA")
    ys, xs = np.where(arr[:, :, 3] > 20)
    h, w = arr.shape[:2]
    pad = 14
    y0 = max(0, int(ys.min()) - pad)
    y1 = min(h, int(ys.max()) + 1 + pad)
    x0 = max(0, int(xs.min()) - pad)
    x1 = min(w, int(xs.max()) + 1 + pad)
    return clean.crop((x0, y0, x1, y1))


def main() -> None:
    BRAND_DIR.mkdir(parents=True, exist_ok=True)
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    QA_LOGO_DIR.mkdir(parents=True, exist_ok=True)

    logo_rgba = extract_clean_rgba(SRC_IMG)
    lw, lh = logo_rgba.size

    out_nobg = BRAND_DIR / "fw-logo-nobg.png"
    logo_rgba.save(out_nobg, optimize=True)
    staged_nobg = UPLOAD_DIR / "fw-logo-simple-nobg.png"
    shutil.copy2(out_nobg, staged_nobg)
    print(f"Saved clean Tripo PNG: {out_nobg} {logo_rgba.size} -> staged {staged_nobg}")

    out_new = BRAND_DIR / "fw-logo-new.png"
    logo_rgba.save(out_new, optimize=True)
    print(f"Saved clean UI logo: {out_new} {logo_rgba.size}")

    tile_size = 512
    icon_canvas = Image.new("RGBA", (tile_size, tile_size), (0, 0, 0, 0))
    target_w = 480
    target_h = int(round(lh * (target_w / lw)))
    logo_fit = logo_rgba.resize((target_w, target_h), Image.Resampling.LANCZOS)
    px = (tile_size - target_w) // 2
    py = (tile_size - target_h) // 2
    icon_canvas.alpha_composite(logo_fit, (px, py))
    out_icon = BRAND_DIR / "fw-logo-icon.png"
    icon_canvas.save(out_icon, optimize=True)

    dark_bg = Image.new("RGBA", (lw, lh), (10, 15, 28, 255))
    dark_bg.alpha_composite(logo_rgba)
    dark_bg.convert("RGB").save(QA_LOGO_DIR / "simplified_dark_check.png")

    light_bg = Image.new("RGBA", (lw, lh), (244, 247, 250, 255))
    light_bg.alpha_composite(logo_rgba)
    light_bg.convert("RGB").save(QA_LOGO_DIR / "simplified_light_check.png")
    print("Saved dark & light QA checks.")


if __name__ == "__main__":
    main()
