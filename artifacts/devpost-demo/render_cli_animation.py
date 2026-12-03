#!/usr/bin/env python3
"""Render an explicitly illustrative, animated CLI sequence for the demo video."""

from __future__ import annotations

import argparse
import html
import shutil
import subprocess
import tempfile
from pathlib import Path

WIDTH, HEIGHT = 1920, 1080
BG, PANEL, BORDER = "#090c12", "#111722", "#293244"
WHITE, MUTED, GREEN, PURPLE, YELLOW = "#edf2fa", "#9ca9bb", "#79e3a1", "#baa5ff", "#ffd278"
COMMAND = "./artifacts/devpost-demo/run-mcp-demo.sh"
FADE = 0.12


def esc(value: str) -> str:
    return html.escape(value, quote=True)


def frame_svg(command: str, lines: list[tuple[str, str]], cursor: bool) -> str:
    title = "Codex  /  RSSpresso remote MCP"
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{WIDTH}" height="{HEIGHT}" viewBox="0 0 {WIDTH} {HEIGHT}" font-family="Menlo, Monaco, Consolas, monospace">',
        '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#0e1420"/><stop offset="1" stop-color="#090c12"/></linearGradient></defs>',
        '<rect width="100%" height="100%" fill="url(#bg)"/>',
        '<circle cx="1660" cy="160" r="340" fill="#765ad4" opacity=".09"/>',
        '<rect x="150" y="120" width="1620" height="790" rx="24" fill="#0d1119" stroke="#30394a" stroke-width="2"/>',
        '<path d="M174 120h1572a24 24 0 0 1 24 24v66H150v-66a24 24 0 0 1 24-24Z" fill="#171e2a"/>',
        '<circle cx="190" cy="167" r="9" fill="#ff6b6b"/><circle cx="222" cy="167" r="9" fill="#ffc65c"/><circle cx="254" cy="167" r="9" fill="#65d48a"/>',
        f'<text x="310" y="177" fill="{MUTED}" font-family="Arial, Helvetica, sans-serif" font-size="25">{esc(title)}</text>',
        f'<text x="1725" y="177" text-anchor="end" fill="{PURPLE}" font-family="Arial, Helvetica, sans-serif" font-size="18" font-weight="700">ILLUSTRATIVE CLI ANIMATION</text>',
        f'<text x="210" y="275" fill="{GREEN}" font-size="26">$ {esc(command)}</text>',
    ]
    y = 345
    for value, color in lines:
        parts.append(f'<text x="210" y="{y}" fill="{color}" font-size="25">{esc(value)}</text>')
        y += 58
    if cursor:
        parts.append(f'<rect x="210" y="{y - 28}" width="15" height="32" fill="{GREEN}" opacity=".88"/>')
    parts.extend([
        f'<rect x="150" y="948" width="1620" height="1" fill="{BORDER}"/>',
        f'<text x="160" y="1002" fill="{MUTED}" font-family="Arial, Helvetica, sans-serif" font-size="21">Initialize response verified. Authenticated search result is not represented in this scene.</text>',
        f'<text x="1760" y="1002" text-anchor="end" fill="{PURPLE}" font-family="Arial, Helvetica, sans-serif" font-size="20">TOKEN VALUE HIDDEN</text>',
        '</svg>',
    ])
    return "".join(parts)


def stages() -> list[tuple[float, str, list[tuple[str, str]], bool]]:
    partials = [COMMAND[:length] for length in (6, 12, 18, 24, 30, 36, 42, len(COMMAND))]
    frames = [(0.20, value, [], True) for value in partials[:-1]]
    frames.append((0.55, COMMAND, [], True))
    frames.extend([
        (1.15, COMMAND, [("token source: RSSPRESSO_API_TOKEN  (value hidden)", YELLOW)], True),
        (0.95, COMMAND, [("token source: RSSPRESSO_API_TOKEN  (value hidden)", YELLOW),
                         ("connecting to https://api.rsspresso.kumagaias.com/mcp ...", WHITE)], True),
        (1.25, COMMAND, [("token source: RSSPRESSO_API_TOKEN  (value hidden)", YELLOW),
                         ("MCP initialize  ✓", GREEN)], True),
        (1.25, COMMAND, [("MCP initialize  ✓", GREEN),
                         ("server: rsspresso  1.0.0", WHITE),
                         ("protocol: 2024-11-05", WHITE)], True),
        (1.45, COMMAND, [("MCP initialize  ✓", GREEN),
                         ("server: rsspresso  1.0.0  ·  protocol: 2024-11-05", WHITE),
                         ("read-only tool request", PURPLE),
                         ("search_catalog(topic=\"news\", lang=\"en\", limit=3)", WHITE)], True),
        (2.0, COMMAND, [("MCP initialize  ✓", GREEN),
                        ("server: rsspresso  1.0.0  ·  protocol: 2024-11-05", WHITE),
                        ("read-only tool request", PURPLE),
                        ("search_catalog(topic=\"news\", lang=\"en\", limit=3)", WHITE),
                        ("authenticated search result: not shown in this illustration", YELLOW)], False),
    ])
    return frames


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("artifacts/devpost-demo/mcp-cli-demo.mp4"))
    parser.add_argument("--fps", type=int, default=30)
    parser.add_argument("--preset", choices=("ultrafast", "veryfast", "fast", "medium"), default="veryfast")
    args = parser.parse_args()
    converter, ffmpeg = shutil.which("rsvg-convert"), shutil.which("ffmpeg")
    if not converter or not ffmpeg:
        parser.error("rsvg-convert and ffmpeg must already be installed and available on PATH")
    if args.output.exists():
        parser.error(f"output already exists; choose a new path: {args.output}")
    if args.fps < 15:
        parser.error("fps must be at least 15")

    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="rsspresso-cli-") as temporary:
        temp = Path(temporary)
        images: list[tuple[Path, float]] = []
        for index, (duration, command, lines, cursor) in enumerate(stages()):
            svg = temp / f"frame-{index:02d}.svg"
            png = temp / f"frame-{index:02d}.png"
            svg.write_text(frame_svg(command, lines, cursor), encoding="utf-8")
            subprocess.run([converter, "--width", str(WIDTH), "--height", str(HEIGHT), "--output", str(png), str(svg)], check=True)
            images.append((png, duration))

        inputs = [item for path, duration in images for item in ("-loop", "1", "-framerate", str(args.fps), "-t", f"{duration:.3f}", "-i", str(path))]
        graph = []
        for index in range(len(images)):
            graph.append(f"[{index}:v]settb=1/{args.fps},setpts=PTS-STARTPTS,format=yuv420p[v{index}]")
        previous = "v0"
        offset = images[0][1] - FADE
        elapsed = images[0][1]
        for index in range(1, len(images)):
            label = f"x{index}"
            graph.append(f"[{previous}][v{index}]xfade=transition=fade:duration={FADE}:offset={offset:.3f}[{label}]")
            previous = label
            if index < len(images) - 1:
                offset += images[index][1] - FADE
            elapsed += images[index][1] - FADE

        command = [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", *inputs,
                   "-filter_complex", ";".join(graph), "-map", f"[{previous}]",
                   "-an", "-c:v", "libx264", "-preset", args.preset, "-crf", "20",
                   "-pix_fmt", "yuv420p", "-r", str(args.fps), "-movflags", "+faststart",
                   "-t", f"{elapsed:.3f}", str(args.output)]
        subprocess.run(command, check=True)
    print(f"Created {args.output} ({elapsed:.1f}s; illustrative animation, no authenticated result shown)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
