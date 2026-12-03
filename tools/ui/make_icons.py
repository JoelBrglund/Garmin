"""Draws the app icons and the iPhone start-up (splash) images: a chalk pulse line on true black, the same mark as the Training tab.

    python tools/ui/make_icons.py        # writes app/public/icons/*.png and app/public/splash/*.png

Needs Pillow (a build-time tool only; the app has no new dependency). Colours are the tokens --page and --accent from
app/src/styles/tokens.css. The mark stays inside the middle 60 % of the icon, so the maskable icon needs no extra padding.
"""
from pathlib import Path

from PIL import Image, ImageDraw

PAGE, CHALK = (0, 0, 0), (243, 243, 240)  # --page, --accent
PULSE = [(2, 12.5), (7, 12.5), (9.5, 5.5), (14, 19), (16.5, 12.5), (22, 12.5)]  # 24 x 24 grid, as in TabBar.jsx
ROOT = Path(__file__).resolve().parents[2] / "app" / "public"
SS = 4  # draw 4x larger, then shrink: smooth edges

# iPhone portrait screens in device pixels (width, height): the start-up image must match the screen exactly.
SPLASH = [
    (1320, 2868, 440, 956, 3), (1206, 2622, 402, 874, 3), (1290, 2796, 430, 932, 3), (1179, 2556, 393, 852, 3),
    (1284, 2778, 428, 926, 3), (1170, 2532, 390, 844, 3), (1125, 2436, 375, 812, 3), (1242, 2688, 414, 896, 3),
    (828, 1792, 414, 896, 2), (1242, 2208, 414, 736, 3), (750, 1334, 375, 667, 2),
]


def draw(w, h, mark):
    """A w x h black image with the pulse centred, `mark` pixels wide."""
    img = Image.new("RGB", (w * SS, h * SS), PAGE)
    d = ImageDraw.Draw(img)
    k = mark * SS / 20  # 20 grid units between the first and last point
    pts = [((w * SS) / 2 + (x - 12) * k, (h * SS) / 2 + (y - 12) * k) for x, y in PULSE]
    r = 1.4 * k  # half the 2.8 unit stroke
    d.line(pts, fill=CHALK, width=round(2 * r), joint="curve")
    for x, y in pts[:1] + pts[-1:]:
        d.ellipse([x - r, y - r, x + r, y + r], fill=CHALK)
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
