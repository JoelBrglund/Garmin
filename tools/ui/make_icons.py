"""Draws the app icons and the iPhone start-up (splash) images: the readiness dial of the Today tab (Dial.jsx) on its green.

    python tools/ui/make_icons.py        # writes app/public/icons/*.png and app/public/splash/*.png

Needs Pillow (a build-time tool only; the app has no new dependency). Colours are --field-go and its --on from
app/src/styles/tokens.css. The mark stays inside the middle 60 % of the icon, so the maskable icon needs no extra padding.
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw

GREEN, MINT, WHITE = (40, 80, 63), (178, 220, 196), (255, 255, 255)
REST = tuple(round(g + (255 - g) * 0.3) for g in GREEN)  # the other zones: white at 30 %
# degrees, clockwise from the right: the arc runs from 135 (lower left) over the top to 405 (lower right), with gaps at 40 and 70
ARCS = [(135, 239, REST), (247, 320, REST), (328, 405, MINT)]
VALUE = 366
ROOT = Path(__file__).resolve().parents[2] / "app" / "public"
SS = 4  # draw 4x larger, then shrink: smooth edges

# iPhone portrait screens in device pixels (width, height): the start-up image must match the screen exactly.
SPLASH = [
    (1320, 2868, 440, 956, 3), (1206, 2622, 402, 874, 3), (1290, 2796, 430, 932, 3), (1179, 2556, 393, 852, 3),
    (1284, 2778, 428, 926, 3), (1170, 2532, 390, 844, 3), (1125, 2436, 375, 812, 3), (1242, 2688, 414, 896, 3),
    (828, 1792, 414, 896, 2), (1242, 2208, 414, 736, 3), (750, 1334, 375, 667, 2),
]


def draw(w, h, mark):
    """A w x h green image with the dial centred, `mark` pixels wide."""
    img = Image.new("RGB", (w * SS, h * SS), GREEN)
    d = ImageDraw.Draw(img)
    r, line = mark * SS / 2, mark * SS * 0.15
    cx, cy = w * SS / 2, h * SS / 2 + r * 0.12  # the open bottom makes the dial look high when it is centred exactly
    for start, end, colour in ARCS:
        d.arc([cx - r, cy - r, cx + r, cy + r], start, end, fill=colour, width=round(line))
    mid, a = r - line / 2, math.radians(VALUE)
    x, y = cx + mid * math.cos(a), cy + mid * math.sin(a)
    for size, colour in [(line * 1.05, GREEN), (line * 0.72, WHITE)]:
        d.ellipse([x - size, y - size, x + size, y + size], fill=colour)
    return img.resize((w, h), Image.LANCZOS)


def main():
    (ROOT / "icons").mkdir(exist_ok=True)
    (ROOT / "splash").mkdir(exist_ok=True)
    for name, size in [("apple-touch-icon", 180), ("icon-192", 192), ("icon-512", 512), ("icon-maskable-512", 512), ("favicon", 32)]:
        draw(size, size, size * 0.56).save(ROOT / "icons" / f"{name}.png", optimize=True)
    for w, h, cw, ch, ratio in SPLASH:
        draw(w, h, w * 0.26).save(ROOT / "splash" / f"splash-{w}x{h}.png", optimize=True)
        print(f'<link rel="apple-touch-startup-image" media="(device-width: {cw}px) and (device-height: {ch}px) and (-webkit-device-pixel-ratio: {ratio}) and (orientation: portrait)" href="splash/splash-{w}x{h}.png">')


main()
