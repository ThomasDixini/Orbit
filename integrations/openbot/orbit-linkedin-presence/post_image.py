"""Draws the image of a LinkedIn post into the media folder, so a post does not have to be text only.

Usage:
    python post_image.py card --out media/2026-12-10-minimal-apis.png \
        --title "Minimal APIs: o que mudou" --point "Regras de negócio saem do controller" \
        --point "Testes sem WebApplicationFactory" --footer "Thomás Dixini"
    python post_image.py code --out media/2026-12-10-minimal-apis.png \
        --title "Endpoint em 4 linhas" --code-file media/snippet.cs

`card` draws a title and up to 5 short points; `code` draws a title and a snippet of up to 12 lines. The image is
1200x1200 pixels, which LinkedIn shows well on a phone. The path is relative to the LinkedIn folder
(`~/OpenBot/Shared/linkedin` unless ORBIT_LINKEDIN_DIR names another), must end in .png, and stays inside it.
Needs Pillow (`pip install pillow`). Prints one JSON line: {"image": path} or, with exit code 2, {"error": "..."}.
"""

from __future__ import annotations

import argparse
import json
import sys
import textwrap
from pathlib import Path

from activity import ActivityError, LinkedInFolder

SIZE = 1200
MARGIN = 90
MAX_POINTS = 5
MAX_CODE_LINES = 12
MAX_CODE_WIDTH = 52
BACKGROUND, INK, ACCENT, MUTED = "#0f172a", "#f8fafc", "#38bdf8", "#94a3b8"
CODE_BACKGROUND = "#1e293b"
SANS_FONTS = ("segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf", "Arial Bold.ttf")
TEXT_FONTS = ("segoeui.ttf", "arial.ttf", "DejaVuSans.ttf", "Arial.ttf")
MONO_FONTS = ("consola.ttf", "cour.ttf", "DejaVuSansMono.ttf", "Menlo.ttc")


def load_font(candidates: tuple[str, ...], size: int):  # type: ignore[no-untyped-def]  # Pillow is imported lazily
    """The first font the system has, or Pillow's own as the last resort."""
    from PIL import ImageFont

    for name in candidates:
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size)


def wrapped(text: str, width: int) -> list[str]:
    """The text broken into lines of at most `width` characters.

    >>> wrapped("uma frase um pouco longa", 12)
    ['uma frase um', 'pouco longa']
    """
    return textwrap.wrap(text, width) or [""]


def require_text(value: str | None, option: str, limit: int) -> str:
    """A title, point or footer that fits the image."""
    text = (value or "").strip()
    if not text or len(text) > limit:
        raise ActivityError(f"Expected {option} of 1-{limit} characters, received {len(text)}")
    return text


def draw_card(title: str, points: list[str], footer: str):  # type: ignore[no-untyped-def]
    """A title, a rule and the points, on a dark background."""
    from PIL import Image, ImageDraw

    image = Image.new("RGB", (SIZE, SIZE), BACKGROUND)
    draw = ImageDraw.Draw(image)
    title_font, point_font, footer_font = (
        load_font(SANS_FONTS, 76), load_font(TEXT_FONTS, 46), load_font(TEXT_FONTS, 34),
    )
    y = MARGIN
    for line in wrapped(title, 20):
        draw.text((MARGIN, y), line, font=title_font, fill=INK)
        y += 92
    draw.rectangle((MARGIN, y + 16, MARGIN + 160, y + 24), fill=ACCENT)
    y += 80
    for point in points:
        lines = wrapped(point, 36)
        draw.ellipse((MARGIN, y + 16, MARGIN + 18, y + 34), fill=ACCENT)
        for line in lines:
            draw.text((MARGIN + 46, y), line, font=point_font, fill=INK)
            y += 60
        y += 28
    if footer:
        draw.text((MARGIN, SIZE - MARGIN - 34), footer, font=footer_font, fill=MUTED)
    return image


def draw_code(title: str, code: str, footer: str):  # type: ignore[no-untyped-def]
    """A title above a snippet in a monospaced panel."""
    from PIL import Image, ImageDraw

    lines = code.expandtabs(4).splitlines()
    if not 1 <= len(lines) <= MAX_CODE_LINES or any(len(line) > MAX_CODE_WIDTH for line in lines):
        raise ActivityError(
            f"Expected 1-{MAX_CODE_LINES} lines of at most {MAX_CODE_WIDTH} characters, "
            f"received {len(lines)} lines, the longest of {max((len(line) for line in lines), default=0)}"
        )
    image = Image.new("RGB", (SIZE, SIZE), BACKGROUND)
    draw = ImageDraw.Draw(image)
    title_font, code_font, footer_font = load_font(SANS_FONTS, 64), load_font(MONO_FONTS, 34), load_font(TEXT_FONTS, 34)
    y = MARGIN
    for line in wrapped(title, 24):
        draw.text((MARGIN, y), line, font=title_font, fill=INK)
        y += 80
    top = y + 30
    height = len(lines) * 50 + 70
    draw.rounded_rectangle((MARGIN, top, SIZE - MARGIN, top + height), radius=24, fill=CODE_BACKGROUND)
    for index, line in enumerate(lines):
        draw.text((MARGIN + 36, top + 35 + index * 50), line, font=code_font, fill=ACCENT if index == 0 else INK)
    if footer:
        draw.text((MARGIN, SIZE - MARGIN - 34), footer, font=footer_font, fill=MUTED)
    return image


def build(arguments: argparse.Namespace, folder: LinkedInFolder) -> Path:
    """Draws and saves the image an arguments set describes; raises ActivityError on a wrong one."""
    out = folder.file(arguments.out)
    if out.suffix.lower() != ".png":
        raise ActivityError(f'Expected --out to end in .png, received "{arguments.out}"')
    title = require_text(arguments.title, "--title", 90)
    footer = (arguments.footer or "").strip()[:60]
    try:
        if arguments.command == "card":
            points = [require_text(point, "--point", 120) for point in arguments.point]
            if not 1 <= len(points) <= MAX_POINTS:
                raise ActivityError(f"Expected 1-{MAX_POINTS} --point, received {len(points)}")
            image = draw_card(title, points, footer)
        else:
            image = draw_code(title, folder.file(arguments.code_file).read_text(encoding="utf-8"), footer)
    except ImportError:
        raise ActivityError("Expected Pillow to draw the image: run `pip install pillow`") from None
    out.parent.mkdir(parents=True, exist_ok=True)
    image.save(out, "PNG")
    return out


def main(argv: list[str] | None = None, folder: LinkedInFolder | None = None) -> int:
    """Draws one image and prints its JSON line; returns the exit code."""
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Draw the image of a LinkedIn post.")
    parser.add_argument("command", choices=("card", "code"))
    parser.add_argument("--out", required=True)
    parser.add_argument("--title", required=True)
    parser.add_argument("--point", action="append", default=[])
    parser.add_argument("--code-file")
    parser.add_argument("--footer", default="")
    arguments = parser.parse_args(sys.argv[1:] if argv is None else argv)
    try:
        if arguments.command == "code" and not arguments.code_file:
            raise ActivityError("Expected --code-file with the snippet for `code`, received none")
        path = build(arguments, folder or LinkedInFolder.from_environment())
    except (ActivityError, OSError, ValueError) as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False))
        return 2
    print(json.dumps({"image": str(path)}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
