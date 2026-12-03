#!/usr/bin/env python3
"""Render optional Kiro workflow and AWS architecture cards for a demo video."""

from __future__ import annotations

import argparse
import base64
import html
import shutil
import subprocess
import tempfile
from pathlib import Path

WIDTH, HEIGHT = 1920, 1080
BG, WHITE, MUTED, ACCENT = "#0b1020", "#f7f7fb", "#c3c7d4", "#a99aff"
ICONS = {
    "CloudFront": "Arch_Amazon-CloudFront_64.svg",
    "S3": "Arch_Amazon-Simple-Storage-Service_64.svg",
    "Lambda": "Arch_AWS-Lambda_64.svg",
    "DynamoDB": "Arch_Amazon-DynamoDB_64.svg",
}


def esc(value: str) -> str:
    return html.escape(value, quote=True)


def text(x: int, y: int, value: str, size: int, color: str = WHITE, weight: int = 500) -> str:
    return f'<text x="{x}" y="{y}" fill="{color}" font-size="{size}" font-weight="{weight}">{esc(value)}</text>'


def card_shell(label: str, title: str, subtitle: str, body: str, footer: str) -> str:
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{WIDTH}" height="{HEIGHT}" viewBox="0 0 {WIDTH} {HEIGHT}" font-family="Arial, Helvetica, sans-serif">
<defs><marker id="arrow" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto"><path d="M1 1 L11 6 L1 11 Z" fill="{ACCENT}"/></marker></defs>
<rect width="100%" height="100%" fill="{BG}"/><circle cx="1660" cy="140" r="330" fill="#6d55cc" opacity=".12"/>
<rect x="170" y="130" width="120" height="8" rx="4" fill="{ACCENT}"/>
{text(170, 205, label, 30, ACCENT, 700)}{text(170, 315, title, 64, WHITE, 700)}
{text(170, 380, subtitle, 30, MUTED, 500)}{body}
<text x="1750" y="1010" text-anchor="end" fill="#71798f" font-size="20" font-weight="500">{esc(footer)}</text></svg>'''


def render(svg: str, stem: str, out: Path, converter: str) -> None:
    svg_path = out / f"{stem}.svg"
    png_path = out / f"{stem}.png"
    svg_path.write_text(svg, encoding="utf-8")
    subprocess.run([converter, "--width", str(WIDTH), "--height", str(HEIGHT), "--output", str(png_path), str(svg_path)], check=True)
    print(png_path)


def render_kiro(root: Path, out: Path, converter: str) -> None:
    needed = [root / "specs" / name for name in ("requirements.md", "design.md", "tasks.md")]
    if not all(path.is_file() for path in needed):
        raise FileNotFoundError("Kiro card requires .kiro/specs/requirements.md, design.md, and tasks.md")
    blocks = [
        (170, "01", "REQUIREMENTS", "Set the feed recovery goals|and product scope"),
        (565, "02", "DESIGN", "Show the web app, MCP API,|AWS services, and data"),
        (960, "03", "TASKS", "Break implementation into|reviewable phases"),
        (1355, "04", "STEERING + HOOKS", "Keep project guidance|beside the work"),
    ]
    content = []
    for x, number, heading, detail in blocks:
        content.append(f'<rect x="{x}" y="485" width="360" height="345" rx="24" fill="#141a2d" stroke="#323a56" stroke-width="2"/>')
        content.append(text(x + 30, 545, number, 26, ACCENT, 700))
        content.append(text(x + 30, 610, heading, 28, WHITE, 700))
        lines = detail.split("|")
        for i, line in enumerate(lines):
            if line.strip(): content.append(text(x + 30, 680 + 43 * i, line.strip(), 23, MUTED))
    content.append(text(170, 925, "Specs → implementation checkpoints → verified behavior", 28, ACCENT, 600))
    svg = card_shell("KIRO IN THE BUILD", "Project context, kept in the repo.", "A small `.kiro/` workflow made scope, design, and execution visible.", "".join(content), "KIROWEEN 2026  ·  RSSPRESSO")
    render(svg, "kiro-workflow", out, converter)


def icon_data(icon_root: Path, name: str, converter: str, temp: Path) -> str:
    matches = list(icon_root.rglob(ICONS[name]))
    if len(matches) != 1:
        raise FileNotFoundError(f"Expected one official AWS {name} icon in {icon_root}")
    png = temp / f"{name}.png"
    subprocess.run([converter, "--width", "112", "--height", "112", "--output", str(png), str(matches[0])], check=True)
    return "data:image/png;base64," + base64.b64encode(png.read_bytes()).decode("ascii")


def render_architecture(icon_root: Path, out: Path, converter: str) -> None:
    with tempfile.TemporaryDirectory(prefix="demo-aws-icons-") as temporary:
        temp = Path(temporary)
        data = {name: icon_data(icon_root, name, converter, temp) for name in ICONS}
    def node(x: int, y: int, name: str, label: str, sublabel: str) -> str:
        icon = data[name]
        return (f'<rect x="{x}" y="{y}" width="330" height="220" rx="22" fill="#141a2d" stroke="#323a56" stroke-width="2"/>'
                f'<image x="{x+30}" y="{y+36}" width="112" height="112" href="{icon}"/>'
                f'{text(x+165,y+82,label,27,WHITE,700)}{text(x+165,y+124,sublabel,20,MUTED)}')
    nodes = [
        node(795, 430, "CloudFront", "CloudFront", "Web + API routing"),
        node(330, 690, "S3", "Amazon S3", "Static site"),
        node(795, 690, "Lambda", "AWS Lambda", "API + MCP"),
        node(1260, 690, "DynamoDB", "DynamoDB", "Feed catalog"),
    ]
    arrows = [
        '<path d="M865 610 C730 650 610 650 520 688" fill="none" stroke="#a99aff" stroke-width="4" marker-end="url(#arrow)"/>',
        '<path d="M1050 610 L1050 685" fill="none" stroke="#a99aff" stroke-width="4" marker-end="url(#arrow)"/>',
        '<path d="M1125 800 L1255 800" fill="none" stroke="#a99aff" stroke-width="4" marker-end="url(#arrow)"/>',
    ]
    svg = card_shell("AWS ARCHITECTURE", "Designed for resilient feed discovery.", "From `.kiro/specs/design.md` · design, not a live deployment claim.", "".join(arrows + nodes), "AWS icons: AWS Architecture Center  ·  RSSPRESSO")
    render(svg, "aws-architecture", out, converter)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--kiro-root", type=Path, help="Path to the project's .kiro directory")
    parser.add_argument("--aws-icons-dir", type=Path, help="Extracted official AWS service icon package")
    parser.add_argument("--output-dir", required=True, type=Path)
    args = parser.parse_args()
    converter = shutil.which("rsvg-convert")
    if not converter:
        parser.error("rsvg-convert must already be installed and available on PATH")
    if not args.kiro_root and not args.aws_icons_dir:
        parser.error("request at least one card source: --kiro-root or --aws-icons-dir")
    args.output_dir.mkdir(parents=True, exist_ok=True)
    if args.kiro_root: render_kiro(args.kiro_root, args.output_dir, converter)
    if args.aws_icons_dir: render_architecture(args.aws_icons_dir, args.output_dir, converter)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
