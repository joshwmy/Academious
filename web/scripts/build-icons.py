"""Rasterise the Academious mark and tiles into the image files in web/public.

The mark is simple geometry - a rounded tile, three round-capped lines and a
dot - so it is drawn here directly with Pillow rather than through an SVG
renderer, which keeps this to Pillow. The coordinates are the ones in
public/logo-mark.svg and src/components/Logo.tsx, on the same 32-unit grid;
change all three together. The tiles follow src/components/Tiles.tsx; they are
here because mail programs do not show SVG.

    python web/scripts/build-icons.py [--font PATH]

--font is only used for the words in og-image.png. It defaults to the typeface
the site uses, out of node_modules, so run `npm ci` first.
"""

from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

PUBLIC = Path(__file__).resolve().parent.parent / "public"
FONT = (
    PUBLIC.parent
    / "node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2"
)
SUPERSAMPLE = 8

VIOLET = (0x5A, 0x50, 0xC2)
LAVENDER = (0xEC, 0xEA, 0xFB)
NIGHT = (0x2B, 0x24, 0x59)
WHITE = (0xFF, 0xFF, 0xFF)

# On the 32-unit grid: (x1, x2, y) per line. The favicon variant drops the dot
# and thickens the strokes, because at 16px both would blur away.
MARK_LINES = [(9, 23, 10.5), (9, 19.5, 16), (9, 15.5, 21.5)]
MARK_STROKE = 3.0
MARK_DOT = (22, 21.5, 2.0)
SMALL_LINES = [(8.5, 23.5, 10), (8.5, 19.5, 16), (8.5, 15, 22)]
SMALL_STROKE = 3.8


def _round_line(draw: ImageDraw.ImageDraw, x1: float, x2: float, y: float, width: float, fill) -> None:
    """A horizontal line with round caps: a bar plus a disc at each end."""
    r = width / 2
    draw.rectangle((x1, y - r, x2, y + r), fill=fill)
    draw.ellipse((x1 - r, y - r, x1 + r, y + r), fill=fill)
    draw.ellipse((x2 - r, y - r, x2 + r, y + r), fill=fill)


def render_mark(size: int, *, small: bool = False, radius: float | None = None, full_bleed: bool = False, inset: float = 0.0) -> Image.Image:
    """Draw the mark at `size` pixels, transparent outside the tile.

    `full_bleed` fills the whole square (for maskable and apple-touch icons,
    where the platform applies its own mask). `inset` shrinks the glyph toward
    the centre, as a fraction of the size, to keep it inside a mask's safe zone.
    """
    big = size * SUPERSAMPLE
    unit = big / 32
    tile_radius = 0 if full_bleed else (radius if radius is not None else (7 if small else 8)) * unit

    mask = Image.new("L", (big, big), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, big - 1, big - 1), radius=tile_radius, fill=255)
    image = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    image.paste(VIOLET, (0, 0), mask)

    scale = 1 - 2 * inset
    offset = inset * big

    def at(v: float) -> float:
        return offset + v * unit * scale

    draw = ImageDraw.Draw(image)
    lines, stroke = (SMALL_LINES, SMALL_STROKE) if small else (MARK_LINES, MARK_STROKE)
    for x1, x2, y in lines:
        _round_line(draw, at(x1), at(x2), at(y), stroke * unit * scale, WHITE)
    if not small:
        cx, cy, r = MARK_DOT
        rr = r * unit * scale
        draw.ellipse((at(cx) - rr, at(cy) - rr, at(cx) + rr, at(cy) + rr), fill=WHITE)

    return image.resize((size, size), Image.LANCZOS)


def render_tile(index: int, size: int) -> Image.Image:
    """One of the six tiles, on a 100-unit square."""
    unit = size * SUPERSAMPLE / 100
    grounds = [LAVENDER, "#f28fb5", "#ffe3c7", "#8fc7f5", NIGHT, "#ffd36b"]
    image = Image.new("RGB", (size * SUPERSAMPLE, size * SUPERSAMPLE), grounds[index])
    draw = ImageDraw.Draw(image)

    def circle(x: float, y: float, r: float, fill) -> None:
        draw.ellipse(((x - r) * unit, (y - r) * unit, (x + r) * unit, (y + r) * unit), fill=fill)

    def polygon(*points: tuple[float, float], fill) -> None:
        draw.polygon([(x * unit, y * unit) for x, y in points], fill=fill)

    if index == 0:
        circle(50, 50, 50, VIOLET)
        circle(50, 50, 22, "#d9d5fb")
    elif index == 1:
        circle(100, 100, 100, "#b5386e")
    elif index == 2:
        polygon((0, 0), (100, 0), (0, 100), fill="#f7a35c")
    elif index == 3:
        for x, y in ((28, 28), (72, 28), (28, 72), (72, 72)):
            circle(x, y, 15, "#1f5f96")
    elif index == 4:
        for y in (50, 100):
            box = (0, (y - 50) * unit, 100 * unit, (y + 50) * unit)
            draw.pieslice(box, 180, 360, fill="#8d84e8")
    else:
        polygon((50, 8), (92, 50), (50, 92), (8, 50), fill=NIGHT)
    return image.resize((size, size), Image.LANCZOS)


def render_og(font_path: Path) -> Image.Image:
    """The 1200x630 social card: the promise, beside six tiles."""
    image = Image.new("RGB", (1200, 630), NIGHT)
    mark = render_mark(56)
    image.paste(mark, (72, 72), mark)
    for index in range(6):
        image.paste(render_tile(index, 210), (780 + index % 2 * 210, index // 2 * 210))

    def face(size: int, weight: int) -> ImageFont.FreeTypeFont:
        font = ImageFont.truetype(str(font_path), size)
        font.set_variation_by_axes([weight])
        return font

    draw = ImageDraw.Draw(image)
    draw.text((144, 100), "academious", font=face(38, 600), fill=WHITE, anchor="lm")
    for row, line in enumerate(("The few new", "papers worth", "your time")):
        draw.text((68, 338 + row * 92), line, font=face(94, 800), fill=WHITE, anchor="ls")
    return image


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--font", type=Path, default=FONT)
    args = parser.parse_args()

    render_mark(192).save(PUBLIC / "icon-192.png")
    render_mark(512).save(PUBLIC / "icon-512.png")
    # Platform masks cut maskable icons to as little as an 80% circle, so the
    # glyph sits inside that and the colour runs to every edge.
    render_mark(512, full_bleed=True, inset=0.1).save(PUBLIC / "icon-maskable-512.png")
    # iOS rounds the corners itself and renders transparency as black.
    render_mark(180, full_bleed=True).convert("RGB").save(PUBLIC / "apple-touch-icon.png")

    ico_sizes = [16, 32, 48]
    ico_frames = [render_mark(s, small=s < 32) for s in ico_sizes]
    ico_frames[-1].save(PUBLIC / "favicon.ico", sizes=[(s, s) for s in ico_sizes], append_images=ico_frames[:-1])

    (PUBLIC / "email").mkdir(exist_ok=True)
    # Shown at 24px, at the top of every email.
    render_mark(72).save(PUBLIC / "email" / "mark.png", optimize=True)
    for index in range(6):
        # Shown at up to 180px, so twice that for sharp screens.
        render_tile(index, 360).save(PUBLIC / "email" / f"tile-{index + 1}.png", optimize=True)

    render_og(args.font).save(PUBLIC / "og-image.png", optimize=True)


if __name__ == "__main__":
    main()
