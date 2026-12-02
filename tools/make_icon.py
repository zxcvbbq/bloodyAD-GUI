"""Generate the app icon: a vermilion seal on charcoal, with a bone glyph.

Draws at 1024px then writes the Windows .ico + a 512 PNG used for the window.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "gui" / "src-tauri" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

S = 1024
img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

# charcoal rounded ground
d.rounded_rectangle([28, 28, S - 28, S - 28], radius=190, fill=(22, 21, 15, 255))
d.rounded_rectangle([28, 28, S - 28, S - 28], radius=190, outline=(53, 48, 31, 255), width=8)

# vermilion ring
d.ellipse([150, 150, S - 150, S - 150], outline=(208, 87, 58, 255), width=26)
# inner hairline
d.ellipse([200, 200, S - 200, S - 200], outline=(208, 87, 58, 70), width=3)

# glyph: lowercase "b" in a serif face (bone ink)
font = None
for name in ("georgia.ttf", "times.ttf", "constan.ttf", "DejaVuSerif.ttf"):
    try:
        font = ImageFont.truetype(name, 520)
        break
    except Exception:
        pass
if font is None:
    font = ImageFont.load_default()

glyph = "b"
bbox = d.textbbox((0, 0), glyph, font=font)
w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
d.text(
    ((S - w) / 2 - bbox[0], (S - h) / 2 - bbox[1] - 18),
    glyph,
    font=font,
    fill=(237, 230, 214, 255),
)

# small vermilion dot as the "ink drop" accent
d.ellipse([S // 2 - 26, S - 250, S // 2 + 26, S - 198], fill=(208, 87, 58, 255))

img.save(OUT / "icon.png")
sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
img.save(OUT / "icon.ico", sizes=sizes)
for s in (32, 128):
    img.resize((s, s), Image.LANCZOS).save(OUT / f"{s}x{s}.png")
img.resize((512, 512), Image.LANCZOS).save(OUT / "128x128@2x.png")
print("icons written to", OUT)
