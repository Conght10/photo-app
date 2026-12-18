"""Sinh icon / adaptive icon / splash TẠM THỜI cho Shotbook (chữ "S" hình học, không cần font).

Chạy: python apps/mobile/scripts/generate-assets.py   (cần Pillow)
Màu theo ADR-023 / packages/shared/src/theme.ts: cream #F3EFE7, ink #1F2E26.
Đầu ra (apps/mobile/assets): icon.png, adaptive-icon.png (nền trong suốt, nền màu đặt ở app.config.ts),
splash-icon.png. Đây là mark tạm, chủ repo thay bằng logo thật rồi chạy lại hoặc thay file trực tiếp.
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw

CREAM = (0xF3, 0xEF, 0xE7, 255)
INK = (0x1F, 0x2E, 0x26, 255)
SIZE = 1024
SS = 4  # supersampling để cạnh mịn
OUT = Path(__file__).resolve().parent.parent / "assets"


def s_points(cx: float, cy: float, r: float, steps: int = 400):
    """Hai cung tròn nối tiếp tạo chữ S; cao tổng = 4r, rộng = 2r."""
    pts = []
    for i in range(steps + 1):  # cung trên: 30° -> 270° (ngược chiều kim đồng hồ)
        t = math.radians(30 + 240 * i / steps)
        pts.append((cx + r * math.cos(t), (cy - r) - r * math.sin(t)))
    for i in range(1, steps + 1):  # cung dưới: 90° -> -150° (thuận chiều kim đồng hồ)
        t = math.radians(90 - 240 * i / steps)
        pts.append((cx + r * math.cos(t), (cy + r) - r * math.sin(t)))
    return pts


def draw_s(img: Image.Image, glyph_height: float, color) -> None:
    """Vẽ chữ S ở giữa ảnh với chiều cao `glyph_height` (px của ảnh đích)."""
    scale = SS
    layer = Image.new("RGBA", (img.width * scale, img.height * scale), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    stroke = glyph_height * 0.17 * scale
    r = (glyph_height * scale - stroke) / 4
    for x, y in s_points(layer.width / 2, layer.height / 2, r):
        d.ellipse((x - stroke / 2, y - stroke / 2, x + stroke / 2, y + stroke / 2), fill=color)
    img.alpha_composite(layer.resize(img.size, Image.LANCZOS))


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)

    # icon: nền ink phủ kín (không alpha — iOS không nhận), S kem
    icon = Image.new("RGBA", (SIZE, SIZE), INK)
    draw_s(icon, SIZE * 0.56, CREAM)
    icon.convert("RGB").save(OUT / "icon.png")

    # adaptive foreground: trong suốt, S nằm gọn vùng an toàn (đường kính 66% = 676px)
    fg = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw_s(fg, SIZE * 0.44, CREAM)
    fg.save(OUT / "adaptive-icon.png")

    # splash: ô vuông bo góc màu ink + S kem, nền trong suốt (nền kem đặt ở config)
    splash = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    ImageDraw.Draw(splash).rounded_rectangle((112, 112, SIZE - 112, SIZE - 112), radius=200, fill=INK)
    draw_s(splash, SIZE * 0.42, CREAM)
    splash.save(OUT / "splash-icon.png")


if __name__ == "__main__":
    main()
