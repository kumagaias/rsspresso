#!/usr/bin/env python3
"""Render simple 16:9 title and closing cards using rsvg-convert."""

from __future__ import annotations

import argparse
import html
import shutil
import subprocess
import textwrap
from pathlib import Path


def wrap_lines(value: str, width: int) -> list[str]:
    return textwrap.wrap(value.strip(), width=width, break_long_words=True) or [""]


def svg_text_lines(lines: list[str], x: int, y: int, size: int, color: str) -> str:
    line_height = int(size * 1.28)
    spans = "".join(
        f'<tspan x="{x}" dy="{0 if index == 0 else line_height}">{html.escape(line)}</tspan>'
        for index, line in enumerate(lines)
    )
    return (
        f'<text x="{x}" y="{y}" fill="{color}" font-size="{size}" '
        f'font-weight="650">{spans}</text>'
    )


def card_svg(
    width: int,
    height: int,
    project: str,
    tagline: str,
    url: str,
    closing: bool,
    intro_label: str,
    outro_label: str,
    cta_label: str,
    footer_label: str,
) -> str:
    left = int(width * 0.09)
    title_size = max(44, int(height * 0.085))
    body_size = max(24, int(height * 0.036))
    title_lines = wrap_lines(project, 27)
    title_y = int(height * (0.36 if len(title_lines) == 1 else 0.31))
    title = svg_text_lines(title_lines, left, title_y, title_size, "#f7f7fb")
    tagline_y = title_y + len(title_lines) * int(title_size * 1.28) + int(height * 0.08)
    tagline = svg_text_lines(wrap_lines(tagline, 52), left, tagline_y, body_size, "#c3c7d4")
    eyebrow = outro_label if closing else intro_label
    cta_text = f"{cta_label} · {url}" if closing and url else url
    cta = (
        f'<text x="{left}" y="{int(height * 0.84)}" fill="#a99aff" '
        f'font-size="{body_size}" font-weight="600">{html.escape(cta_text)}</text>'
    )
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}" font-family="Arial, Helvetica, sans-serif">
  <rect width="{width}" height="{height}" fill="#0b1020"/>
  <circle cx="{int(width * 0.86)}" cy="{int(height * 0.20)}" r="{int(height * 0.30)}" fill="#6d55cc" opacity="0.13"/>
  <rect x="{left}" y="{int(height * 0.15)}" width="{int(width * 0.065)}" height="8" rx="4" fill="#a99aff"/>
  <text x="{left}" y="{int(height * 0.23)}" fill="#a99aff" font-size="{max(18, int(height * 0.023))}" font-weight="700" letter-spacing="3">{eyebrow}</text>
  {title}
  {tagline}
  {cta}
  <text x="{int(width * 0.91)}" y="{int(height * 0.93)}" text-anchor="end" fill="#71798f" font-size="{max(16, int(height * 0.018))}">{html.escape(footer_label)}</text>
</svg>'''


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", required=True, help="Project or product name")
    parser.add_argument("--tagline", required=True, help="Verified one-line project summary")
    parser.add_argument("--url", default="", help="Public project URL to show on the cards")
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--resolution", default="1920x1080", help="Card size, WIDTHxHEIGHT")
    parser.add_argument("--intro-label", default="PRODUCT DEMO")
    parser.add_argument("--outro-label", default="THANK YOU FOR WATCHING")
    parser.add_argument("--cta-label", default="Learn more")
    parser.add_argument("--footer-label", default="WEB DEMO")
    args = parser.parse_args()

    converter = shutil.which("rsvg-convert")
    if not converter:
        parser.error("rsvg-convert is required and was not found; use an already-installed SVG renderer.")
    try:
        width_text, height_text = args.resolution.lower().split("x", maxsplit=1)
        width, height = int(width_text), int(height_text)
        if width < 320 or height < 180:
            raise ValueError("resolution is too small")
    except ValueError as error:
        parser.error(f"invalid --resolution: {error}")

    args.output_dir.mkdir(parents=True, exist_ok=True)
    for stem, closing in (("intro", False), ("outro", True)):
        svg_path = args.output_dir / f"{stem}.svg"
        png_path = args.output_dir / f"{stem}.png"
        svg_path.write_text(
            card_svg(
                width,
                height,
                args.project,
                args.tagline,
                args.url,
                closing,
                args.intro_label,
                args.outro_label,
                args.cta_label,
                args.footer_label,
            ),
            encoding="utf-8",
        )
        subprocess.run(
            [converter, "--width", str(width), "--height", str(height), "--output", str(png_path), str(svg_path)],
            check=True,
        )
        print(png_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
