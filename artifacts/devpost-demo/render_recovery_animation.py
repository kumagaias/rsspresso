#!/usr/bin/env python3
"""Render an illustrative motion graphic from the RSSpresso recovery code."""

from __future__ import annotations

import argparse
import shutil
import subprocess
import tempfile
from pathlib import Path

WIDTH, HEIGHT = 1920, 1080
BG, PANEL, BORDER = "#0b1020", "#141b2c", "#303b55"
WHITE, MUTED, GREEN, PURPLE, RED, GOLD = (
    "#f2f5fb", "#aab4c7", "#84e0a0", "#baa5ff", "#ff8585", "#ffd278"
)
STEPS = [
    ("RETRY ORIGINAL|URL", "Retry the feed address|in case an outage cleared."),
    ("DISCOVER FROM|SITE ROOT", "Find feed links from the|publisher's site root."),
    ("TRY COMMON|PATHS", "Try common RSS or Atom|paths on the same host."),
    ("TOGGLE WWW", "Try adding or removing|the www prefix."),
    ("TOGGLE|PROTOCOL", "Try the other URL|protocol: HTTP or HTTPS."),
]


def svg_frame(active: int, outcome: bool) -> str:
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{WIDTH}" height="{HEIGHT}" viewBox="0 0 {WIDTH} {HEIGHT}" font-family="Arial, Helvetica, sans-serif">',
        '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#11192a"/><stop offset="1" stop-color="#080b12"/></linearGradient></defs>',
        f'<rect width="100%" height="100%" fill="url(#bg)"/>',
        '<circle cx="1650" cy="110" r="360" fill="#765ad4" opacity=".08"/>',
        f'<text x="150" y="108" fill="{PURPLE}" font-size="22" font-weight="700" letter-spacing="3">RSSPRESSO  /  RESURRECTION FLOW</text>',
        f'<text x="1770" y="108" text-anchor="end" fill="{GOLD}" font-size="17" font-weight="700">ILLUSTRATIVE · NO LIVE REQUEST</text>',
        f'<text x="150" y="190" fill="{WHITE}" font-size="54" font-weight="700">A feed can move. Recovery follows a checkable path.</text>',
        f'<text x="150" y="240" fill="{MUTED}" font-size="25">Five strategies from backend/src/handlers/health.ts · placeholder publisher.example</text>',
        f'<rect x="150" y="284" width="1620" height="92" rx="16" fill="{PANEL}" stroke="{BORDER}" stroke-width="2"/>',
        f'<text x="190" y="341" fill="{MUTED}" font-size="22">FAILING FEED</text>',
        f'<text x="455" y="341" fill="{WHITE}" font-size="27" font-family="Menlo, Monaco, Consolas, monospace">https://publisher.example/old.xml</text>',
        f'<rect x="1500" y="307" width="220" height="44" rx="22" fill="#48252d"/>',
        f'<text x="1610" y="336" text-anchor="middle" fill="{RED}" font-size="20" font-weight="700">CHECK HEALTH</text>',
    ]

    card_width, gap, start_x, card_y, card_height = 300, 24, 156, 432, 318
    center_y = card_y + card_height / 2
    for index, (title, description) in enumerate(STEPS):
        x = start_x + index * (card_width + gap)
        is_done = index < active or outcome
        is_active = index == active and not outcome
        stroke = GREEN if is_done else PURPLE if is_active else BORDER
        fill = "#17241f" if is_done else "#1b1a2c" if is_active else PANEL
        opacity = "1" if is_done or is_active else ".65"
        parts.append(f'<rect x="{x}" y="{card_y}" width="{card_width}" height="{card_height}" rx="18" fill="{fill}" stroke="{stroke}" stroke-width="{3 if is_active else 2}" opacity="{opacity}"/>')
        number_color = GREEN if is_done else PURPLE
        parts.append(f'<text x="{x + 28}" y="{card_y + 54}" fill="{number_color}" font-size="23" font-weight="700">0{index + 1}</text>')
        title_lines = title.split("|")
        for line_index, line in enumerate(title_lines):
            parts.append(f'<text x="{x + 28}" y="{card_y + 112 + line_index * 34}" fill="{WHITE}" font-size="20" font-weight="700">{line}</text>')
        description_y = card_y + 189 + (len(title_lines) - 1) * 28
        for line_index, line in enumerate(description.split("|")):
            parts.append(f'<text x="{x + 28}" y="{description_y + line_index * 26}" fill="{MUTED}" font-size="18">{line}</text>')
        state = f"STEP 0{index + 1}" if is_done else "CURRENT" if is_active else "NEXT"
        state_color = GREEN if is_done else PURPLE if is_active else MUTED
        parts.append(f'<text x="{x + 28}" y="{card_y + card_height - 34}" fill="{state_color}" font-size="17" font-weight="700" letter-spacing="1.5">{state}</text>')
        if index < len(STEPS) - 1:
            line_x1 = x + card_width + 5
            line_x2 = x + card_width + gap - 5
            line_color = GREEN if is_done else PURPLE if is_active else BORDER
            parts.append(f'<path d="M{line_x1} {center_y} H{line_x2}" stroke="{line_color}" stroke-width="4"/>')
            if index == active and not outcome:
                parts.append(f'<circle cx="{(line_x1 + line_x2) / 2:.0f}" cy="{center_y}" r="7" fill="{WHITE}"/>')

    if outcome:
        parts.extend([
            f'<rect x="150" y="800" width="770" height="116" rx="16" fill="#17241f" stroke="{GREEN}" stroke-width="2"/>',
            f'<text x="190" y="847" fill="{GREEN}" font-size="20" font-weight="700">VALID CANDIDATE</text>',
            f'<text x="190" y="887" fill="{WHITE}" font-size="24">Save recovered URL and record the strategy.</text>',
            f'<rect x="1000" y="800" width="770" height="116" rx="16" fill="#211921" stroke="{RED}" stroke-width="2"/>',
            f'<text x="1040" y="847" fill="{RED}" font-size="20" font-weight="700">NO VALID CANDIDATE</text>',
            f'<text x="1040" y="887" fill="{WHITE}" font-size="24">Return failure; keep failing/dead status.</text>',
            f'<text x="150" y="988" fill="{MUTED}" font-size="19">Each candidate is fetched and parsed before storage. This animation shows logic, not a successful live recovery.</text>',
        ])
    else:
        parts.extend([
            f'<rect x="150" y="800" width="1620" height="116" rx="16" fill="#111722" stroke="{BORDER}" stroke-width="2"/>',
            f'<text x="190" y="847" fill="{PURPLE}" font-size="20" font-weight="700">VALIDATE BEFORE SAVING</text>',
            f'<text x="190" y="887" fill="{WHITE}" font-size="24">Every candidate must pass fetchFeed before the recovery is recorded.</text>',
            f'<text x="150" y="988" fill="{MUTED}" font-size="19">Illustrative sequence from the implementation · no real feed was tested here.</text>',
        ])

    parts.append('</svg>')
    return ''.join(parts)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("artifacts/devpost-demo/recovery-flow-demo.mp4"))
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

    stages = [(3.0, -1, False)] + [(5.0, index, False) for index in range(len(STEPS))] + [(7.0, len(STEPS), True)]
    with tempfile.TemporaryDirectory(prefix="rsspresso-recovery-") as temporary:
        temp = Path(temporary)
        frames = []
        inputs = []
        for index, (duration, active, outcome) in enumerate(stages):
            svg, png = temp / f"frame-{index:02d}.svg", temp / f"frame-{index:02d}.png"
            svg.write_text(svg_frame(active, outcome), encoding="utf-8")
            subprocess.run([converter, "--width", str(WIDTH), "--height", str(HEIGHT), "--output", str(png), str(svg)], check=True)
            frames.append((png, duration))
            inputs.extend(["-loop", "1", "-framerate", str(args.fps), "-t", f"{duration:.3f}", "-i", str(png)])

        fade = 0.14
        graph = [f"[{index}:v]settb=1/{args.fps},setpts=PTS-STARTPTS,format=yuv420p[v{index}]" for index in range(len(frames))]
        previous = "v0"
        offset = frames[0][1] - fade
        elapsed = frames[0][1]
        for index in range(1, len(frames)):
            label = f"x{index}"
            graph.append(f"[{previous}][v{index}]xfade=transition=fade:duration={fade}:offset={offset:.3f}[{label}]")
            previous = label
            if index < len(frames) - 1:
                offset += frames[index][1] - fade
            elapsed += frames[index][1] - fade

        args.output.parent.mkdir(parents=True, exist_ok=True)
        command = [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", *inputs,
                   "-filter_complex", ";".join(graph), "-map", f"[{previous}]", "-an",
                   "-c:v", "libx264", "-preset", args.preset, "-crf", "20", "-pix_fmt", "yuv420p",
                   "-r", str(args.fps), "-movflags", "+faststart", "-t", f"{elapsed:.3f}", str(args.output)]
        subprocess.run(command, check=True)
    print(f"Created {args.output} ({elapsed:.1f}s; illustrative flow, no live recovery shown)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
