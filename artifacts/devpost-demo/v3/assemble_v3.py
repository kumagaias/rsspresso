#!/usr/bin/env python3
"""Assemble the Halloween-tinged RSSpresso Devpost demo v3."""

from __future__ import annotations

import html
import re
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DEMO = ROOT.parent
VOICE = ROOT / "voice"
FRAMES = ROOT / "frames"
SEGMENTS = ROOT / "segments"
W, H, FPS = 1920, 1080, 30
INK, PANEL, LINE = "#111722", "#1b2332", "#394353"
PAPER, MUTED = "#fff4df", "#c2cad5"
ORANGE, PURPLE, GREEN, RED = "#ff914d", "#b69bff", "#82ddb4", "#ff7777"
GHOST = FRAMES / "friendly-ghost.png"

CLI_STAGES = [
    {
        "label": "01 · REGISTER A REMOTE SERVER",
        "lines": [
            ("$ codex mcp add rsspresso \\", GREEN),
            ("  --url https://api.rsspresso.kumagaias.com/mcp \\", PAPER),
            ("  --bearer-token-env-var RSSPRESSO_API_TOKEN", PAPER),
            ("", PAPER),
            ("Token value stays in the local environment.", MUTED),
        ],
    },
    {
        "label": "02 · CHECK LOCAL CONFIGURATION",
        "lines": [
            ("$ codex mcp list", GREEN),
            ("", PAPER),
            ("rsspresso   remote HTTP server", PAPER),
            ("", PAPER),
            ("Configured locally · authentication not tested", ORANGE),
        ],
    },
    {
        "label": "03 · MCP INITIALIZE",
        "lines": [
            ("client → server: initialize", GREEN),
            ("serverInfo.name: rsspresso", PAPER),
            ("protocol handshake: ready", GREEN),
            ("", PAPER),
            ("Public endpoint handshake verified separately.", MUTED),
        ],
    },
    {
        "label": "04 · CATALOG TOOL REQUEST · ILLUSTRATIVE",
        "lines": [
            ('{"method":"tools/call",', GREEN),
            (' "name":"search_catalog",', PAPER),
            (' "arguments":{"topic":"DevOps","lang":"en"}}', PAPER),
            ("", PAPER),
            ("Authenticated result omitted · no live catalog call shown", ORANGE),
        ],
    },
]

V3_TRANSLATION = [
    "Meet RSSpresso: a small rescue station for the feeds you want to keep.",
    "RSS is still a calm, open way to follow independent publishers, but links can shift or vanish. A broken feed turns a favorite source into a dead end. RSSpresso treats that as a trail to investigate: discover real RSS or Atom feeds, check them, then keep the verified source within reach. The hard part is preserving trust: a candidate counts only after validation, not because its URL looks familiar.",
    "When an address fails, recovery doesn't guess once and call it done. It retries the original URL, looks for feeds at the publisher's site, checks common paths, tries the www variation, and tests HTTP or HTTPS. Each candidate must parse successfully before the replacement is recorded. This animation follows the code's decision path; no live publisher is being queried here. The order matters: retry what you know, then search progressively broader alternatives. No unverified link is saved.",
    "The shared catalog makes verified sources easy to browse by topic and language. Each card shows the publisher, feed address, tags, and current health. A community index means one good discovery can help the next person too. Filtering keeps a large list readable, while the source link leaves you in control of where to read. Here I'm checking a focused set of technology feeds before asking the chat assistant.",
    "In chat, I ask for English DevOps feeds. RSSpresso searches the existing catalog and returns candidate sources with URLs and topics, so I can inspect what the assistant found. The Kubernetes Blog card includes Kubernetes, DevOps, and cloud tags. The cards show their index status; this view doesn't tell us whether a result was already stored or added during discovery, so the video makes no claim about that.",
    "The terminal view shows how an agent can reach the same service over MCP. The command keeps the bearer token in an environment variable and hides its value. This is a labeled CLI illustration of configuration and the public initialize handshake; it does not show an authenticated catalog result. Listing a server confirms local configuration only. A successful authenticated call would require a valid credential, which we keep off camera. The actual steps on the site cover Kiro, Claude Code, and Codex.",
    "Kiro helped shape the project as it was built. Requirements capture the feed-recovery goals; the design describes the web app, MCP API, and data; tasks break implementation into checkpoints. Steering files and hooks keep project rules close to the work. That structure made it easier to turn a rough idea into reviewable steps and keep the behavior aligned. The Kiro workflow kept the work traceable from spec to implementation.",
    "The architecture slide summarizes the documented design: CloudFront routes traffic, S3 serves the static site, Lambda runs the API and MCP endpoint, and DynamoDB stores the catalog. The icons are official AWS architecture icons. This is a design view from the project files, not a claim that each component is deployed.",
    "Keep the sources worth keeping. Thanks for watching, and happy RSS hunting.",
]


def run(command: list[str]) -> None:
    subprocess.run(command, check=True)


def probe(path: Path) -> float:
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        check=True, capture_output=True, text=True,
    )
    return float(result.stdout.strip())


def esc(value: str) -> str:
    return html.escape(value, quote=True)


def ghost_svg() -> str:
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="250" height="280" viewBox="0 0 250 280">
<defs><filter id="shadow" x="-40%" y="-30%" width="180%" height="180%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#000" flood-opacity=".32"/></filter></defs>
<g filter="url(#shadow)"><path d="M125 24 C70 24 36 68 36 127 V225 C53 207 70 207 87 225 C103 243 120 243 137 225 C154 207 171 207 188 225 C205 243 222 243 239 225 V127 C239 68 190 24 125 24Z" transform="translate(-12 0)" fill="{PAPER}" stroke="{ORANGE}" stroke-width="7" stroke-linejoin="round"/>
<path d="M74 133 Q91 111 108 133 M144 133 Q161 111 178 133" fill="none" stroke="{INK}" stroke-width="12" stroke-linecap="round"/>
<path d="M106 161 Q126 181 146 161" fill="none" stroke="{PURPLE}" stroke-width="8" stroke-linecap="round"/>
<path d="M83 196 Q124 215 167 196 L161 220 Q124 237 89 219Z" fill="{ORANGE}"/>
<circle cx="51" cy="82" r="6" fill="{ORANGE}"/><circle cx="198" cy="76" r="5" fill="{PURPLE}"/></g></svg>'''


def problem_svg() -> str:
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Arial,Helvetica,sans-serif">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#1c1724"/><stop offset="1" stop-color="{INK}"/></linearGradient></defs>
<rect width="100%" height="100%" fill="url(#bg)"/><circle cx="1630" cy="80" r="370" fill="{ORANGE}" opacity=".08"/><circle cx="200" cy="1030" r="230" fill="{PURPLE}" opacity=".08"/>
<rect x="150" y="93" width="74" height="7" rx="4" fill="{ORANGE}"/>
<text x="150" y="151" fill="{PURPLE}" font-size="21" font-weight="700" letter-spacing="4">THE PROBLEM · THE RESCUE</text>
<text x="150" y="238" fill="{PAPER}" font-size="56" font-weight="700">When feeds move, reading breaks.</text>
<text x="150" y="294" fill="{MUTED}" font-size="28">A little feed resurrection can keep good sources in reach.</text>
<rect x="150" y="390" width="640" height="390" rx="26" fill="{PANEL}" stroke="{LINE}" stroke-width="2"/>
<text x="196" y="456" fill="{ORANGE}" font-size="20" font-weight="700" letter-spacing="2">THE PROBLEM</text>
<path d="M216 529 C246 500 276 500 306 529 M216 557 C246 528 276 528 306 557 M216 585 C246 556 276 556 306 585" fill="none" stroke="{RED}" stroke-width="8" stroke-linecap="round"/><path d="M205 500 L320 615" stroke="{RED}" stroke-width="9" stroke-linecap="round"/>
<text x="360" y="548" fill="{PAPER}" font-size="33" font-weight="700">Links shift or vanish.</text>
<text x="360" y="599" fill="{MUTED}" font-size="24">A favorite feed becomes a dead end.</text>
<text x="360" y="657" fill="{MUTED}" font-size="21">Hosts change · paths break · updates stop</text>
<rect x="1130" y="390" width="640" height="390" rx="26" fill="#1c202b" stroke="{GREEN}" stroke-width="2"/>
<text x="1176" y="456" fill="{GREEN}" font-size="20" font-weight="700" letter-spacing="2">THE RSSPRESSO APPROACH</text>
<circle cx="1230" cy="551" r="38" fill="{GREEN}" opacity=".18" stroke="{GREEN}" stroke-width="3"/><path d="M1211 551 L1225 565 L1252 534" fill="none" stroke="{GREEN}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
<text x="1296" y="548" fill="{PAPER}" font-size="32" font-weight="700">Find a verified path.</text>
<text x="1296" y="598" fill="{MUTED}" font-size="23">Discover → validate → keep it readable.</text>
<text x="1176" y="698" fill="{ORANGE}" font-size="22" font-weight="700">No candidate is saved before it passes validation.</text>
<path d="M820 584 H1095" stroke="{ORANGE}" stroke-width="7"/><path d="M1068 558 L1105 584 L1068 610" fill="none" stroke="{ORANGE}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
<text x="150" y="903" fill="{PAPER}" font-size="25">RSS is still open and simple. RSSpresso helps agents find real RSS and Atom sources and recover moved feeds.</text>
<text x="150" y="1004" fill="{MUTED}" font-size="17" letter-spacing="1">KIRoween 2026 · AN ILLUSTRATED PRODUCT OVERVIEW</text></svg>'''


def catalog_svg() -> str:
    nodes = [
        (150, "PUBLISHER", "Website or blog", "A source to follow", ORANGE),
        (570, "VALIDATED FEED", "RSS or Atom", "Checked before saving", GREEN),
        (990, "SHARED CATALOG", "Topic · language · health", "One verified index", PURPLE),
        (1410, "MCP CLIENT", "Agent or reader", "Find and inspect sources", ORANGE),
    ]
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Arial,Helvetica,sans-serif">',
        f'<rect width="100%" height="100%" fill="{INK}"/>',
        '<circle cx="1660" cy="110" r="360" fill="#ff914d" opacity=".07"/>',
        f'<rect x="150" y="93" width="74" height="7" rx="4" fill="{ORANGE}"/>',
        f'<text x="150" y="151" fill="{PURPLE}" font-size="21" font-weight="700" letter-spacing="4">A SHARED INDEX FOR INDEPENDENT SOURCES</text>',
        f'<text x="150" y="238" fill="{PAPER}" font-size="54" font-weight="700">One verified source can help every agent.</text>',
        f'<text x="150" y="292" fill="{MUTED}" font-size="27">From a publisher page to a source an MCP client can inspect.</text>',
    ]
    for index, (x, label, title, description, color) in enumerate(nodes):
        parts.extend([
            f'<rect x="{x}" y="422" width="360" height="305" rx="26" fill="{PANEL}" stroke="{color}" stroke-width="3"/>',
            f'<circle cx="{x + 180}" cy="513" r="48" fill="{color}" opacity=".18" stroke="{color}" stroke-width="3"/>',
            f'<text x="{x + 180}" y="522" text-anchor="middle" fill="{color}" font-size="27" font-weight="700">0{index + 1}</text>',
            f'<text x="{x + 180}" y="613" text-anchor="middle" fill="{color}" font-size="18" font-weight="700" letter-spacing="1.5">{esc(label)}</text>',
            f'<text x="{x + 180}" y="658" text-anchor="middle" fill="{PAPER}" font-size="25" font-weight="700">{esc(title)}</text>',
            f'<text x="{x + 180}" y="700" text-anchor="middle" fill="{MUTED}" font-size="19">{esc(description)}</text>',
        ])
        if index < len(nodes) - 1:
            parts.append(f'<path d="M{x + 375} 575 H{x + 406}" stroke="{ORANGE}" stroke-width="5"/><path d="M{x + 392} 562 L{x + 408} 575 L{x + 392} 588" fill="none" stroke="{ORANGE}" stroke-width="5"/>')
    parts.extend([
        f'<rect x="150" y="824" width="1620" height="95" rx="18" fill="#171e29" stroke="{LINE}" stroke-width="2"/>',
        f'<text x="192" y="883" fill="{PAPER}" font-size="25" font-weight="700">Validation happens before a feed enters the shared index.</text>',
        f'<text x="150" y="1002" fill="{MUTED}" font-size="17" letter-spacing="1">ILLUSTRATED DATA FLOW · NOT A LIVE CATALOG RESPONSE</text>',
        '</svg>',
    ])
    return ''.join(parts)


def cli_svg(stage: dict[str, object]) -> str:
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Arial,Helvetica,sans-serif">',
        f'<rect width="100%" height="100%" fill="{INK}"/>',
        '<circle cx="1650" cy="100" r="350" fill="#b69bff" opacity=".08"/>',
        '<rect x="110" y="84" width="1700" height="840" rx="28" fill="#0a0e15" stroke="#30394a" stroke-width="3"/>',
        '<path d="M110 112 Q110 84 138 84 H1782 Q1810 84 1810 112 V176 H110Z" fill="#202735"/>',
        '<circle cx="162" cy="130" r="12" fill="#ff6e70"/><circle cx="202" cy="130" r="12" fill="#ffd166"/><circle cx="242" cy="130" r="12" fill="#7bdba8"/>',
        f'<text x="296" y="139" fill="{PAPER}" font-size="24">Codex CLI · RSSpresso remote MCP</text>',
        f'<text x="1760" y="139" text-anchor="end" fill="{PURPLE}" font-size="17" font-weight="700" letter-spacing="2">ILLUSTRATIVE FLOW</text>',
        f'<text x="170" y="245" fill="{ORANGE}" font-size="20" font-weight="700" letter-spacing="2">{esc(str(stage["label"]))}</text>',
    ]
    for index, (line, color) in enumerate(stage["lines"]):
        y = 335 + index * 94
        parts.append(f'<text x="176" y="{y}" fill="{color}" font-size="27" font-family="Menlo,Monaco,Consolas,monospace">{esc(line)}</text>')
    parts.extend([
        f'<text x="170" y="852" fill="{MUTED}" font-size="19">Token value hidden · authenticated catalog response not represented.</text>',
        f'<text x="170" y="970" fill="{GREEN}" font-size="18">Codex setup instructions are available in the MCP client tabs on the site.</text>',
        '</svg>',
    ])
    return ''.join(parts)


def render_svg(source: Path, target: Path, width: int = W, height: int = H) -> None:
    run(["rsvg-convert", "--width", str(width), "--height", str(height), "--output", str(target), str(source)])


def write_ghost() -> None:
    svg = FRAMES / "friendly-ghost.svg"
    svg.write_text(ghost_svg(), encoding="utf-8")
    render_svg(svg, GHOST, 250, 280)


def still_video(image: Path, duration: float, target: Path, ghost: bool = True, ghost_y: int = 120, zoom: bool = False) -> None:
    prefilter = "zoompan=z='min(zoom+0.00012,1.08)':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1920x1080:fps=30,format=rgba" if zoom else "format=rgba"
    graph = f"[0:v]{prefilter}[bg]"
    args = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-loop", "1", "-framerate", str(FPS), "-i", str(image)]
    if ghost:
        args.extend(["-loop", "1", "-framerate", str(FPS), "-i", str(GHOST)])
        graph += f";[1:v]scale=126:141,format=rgba[gh];[bg][gh]overlay=x=1770:y='{ghost_y}+34*sin(2*PI*t/4.1)':shortest=1[v]"
        video_label = "[v]"
    else:
        video_label = "[bg]"
    args.extend([
        "-filter_complex", graph, "-map", video_label, "-an", "-t", f"{duration:.3f}",
        "-r", str(FPS), "-c:v", "libx264", "-preset", "veryfast", "-crf", "21",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(target),
    ])
    run(args)


def source_video(source: Path, start: float, source_duration: float, duration: float, target: Path, speed: float = 1.0, ghost: bool = True) -> None:
    args = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{start:.3f}", "-t", f"{source_duration:.3f}", "-i", str(source)]
    graph = f"[0:v]setpts=PTS/{speed:.6f},tpad=stop_mode=clone:stop_duration=1,scale={W}:{H},format=rgba[bg]"
    if ghost:
        args.extend(["-loop", "1", "-framerate", str(FPS), "-i", str(GHOST)])
        graph += ";[1:v]scale=112:125,format=rgba[gh];[bg][gh]overlay=x=1790:y='900+22*sin(2*PI*t/3.8)':shortest=1,format=yuv420p[v]"
    else:
        graph += ";[bg]format=yuv420p[v]"
    args.extend([
        "-filter_complex", graph, "-map", "[v]", "-an", "-t", f"{duration:.3f}",
        "-r", str(FPS), "-c:v", "libx264", "-preset", "veryfast", "-crf", "21",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(target),
    ])
    run(args)


def mux_voice(video: Path, audio: Path, duration: float, target: Path) -> None:
    run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(video), "-i", str(audio),
        "-map", "0:v", "-map", "1:a", "-af", f"loudnorm=I=-18:TP=-1.5:LRA=7,apad=pad_dur={max(0.0, duration - probe(audio)):.3f}", "-ar", "48000",
        "-t", f"{duration:.3f}", "-r", str(FPS), "-c:v", "libx264", "-preset", "veryfast", "-crf", "21",
        "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", str(target),
    ])


def sentences(text: str) -> list[str]:
    return [item.strip() for item in re.split(r"(?<=[.!?])\s+", text.strip()) if item.strip()]


def wrap(text: str, width: int = 48) -> str:
    words = text.split()
    rows: list[str] = []
    current = ""
    for word in words:
        if current and len(current) + len(word) + 1 > width:
            rows.append(current)
            current = word
        else:
            current = f"{current} {word}".strip()
    if current:
        rows.append(current)
    return chr(10).join(rows)


def stamp(seconds: float) -> str:
    millis = round(seconds * 1000)
    hours, millis = divmod(millis, 3_600_000)
    minutes, millis = divmod(millis, 60_000)
    whole, millis = divmod(millis, 1000)
    return f"{hours:02}:{minutes:02}:{whole:02}.{millis:03}"


def write_captions(audio_durations: list[float], scene_durations: list[float], target: Path) -> None:
    blocks = ["WEBVTT", ""]
    offset = 0.0
    for text, audio_duration, scene_duration in zip(V3_TRANSLATION, audio_durations, scene_durations, strict=True):
        parts = sentences(text)
        weights = [max(1, len(part.split())) for part in parts]
        total = sum(weights)
        cursor = offset
        for phrase, weight in zip(parts, weights, strict=True):
            length = audio_duration * weight / total
            blocks.extend([stamp(cursor) + " --> " + stamp(cursor + length), wrap(phrase), ""])
            cursor += length
        offset += scene_duration
    target.write_text("\n".join(blocks), encoding="utf-8")


def main() -> int:
    for tool in ("rsvg-convert", "ffmpeg", "ffprobe"):
        if not shutil.which(tool):
            raise SystemExit(f"Missing existing tool: {tool}")
    FRAMES.mkdir(exist_ok=True)
    SEGMENTS.mkdir(exist_ok=True)
    write_ghost()
    problem_svg = FRAMES / "problem-solution.svg"
    problem_png = FRAMES / "problem-solution.png"
    problem_svg.write_text(problem_svg_text := problem_svg_content(), encoding="utf-8")
    render_svg(problem_svg, problem_png)
    catalog_svg_path = FRAMES / "shared-catalog-flow.svg"
    catalog_png = FRAMES / "shared-catalog-flow.png"
    catalog_svg_path.write_text(catalog_svg(), encoding="utf-8")
    render_svg(catalog_svg_path, catalog_png)

    title, thank = DEMO / "title.png", DEMO / "thank-you.png"
    recovery = DEMO / "recovery-flow-demo.mp4"
    cli_source = DEMO / "rsspresso-demo-v2.mp4"
    chat_still = FRAMES / "chat-results.png"
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-ss", "54", "-i", str(cli_source), "-frames:v", "1", str(chat_still)])

    scene_videos: list[Path] = []
    audio_durations: list[float] = []
    scene_durations: list[float] = []
    definitions = [
        ("01-title", title, "still", 0.0, 0.0, 0.0, True),
        ("02-problem", problem_png, "still", 0.0, 0.0, 0.0, True),
        ("03-recovery", recovery, "source", 0.0, 0.0, 1.10, True),
        ("04-catalog", catalog_png, "still", 0.0, 0.0, 0.0, True),
        ("05-chat", cli_source, "chat", 47.4, 7.8, 1.12, False),
        ("06-terminal", None, "cli", 0.0, 0.0, 0.0, True),
        ("07-kiro", DEMO / "kiro-workflow.png", "still", 0.0, 0.0, 0.0, True),
        ("08-aws", DEMO / "aws-architecture.png", "still", 0.0, 0.0, 0.0, True),
        ("09-thanks", thank, "still", 0.0, 0.0, 0.0, True),
    ]
    for key, image, kind, start, source_duration, speed, ghost in definitions:
        audio = VOICE / f"{key}.mp3"
        audio_duration = probe(audio)
        duration = audio_duration + 0.62
        audio_durations.append(audio_duration)
        scene_durations.append(duration)
        silent = SEGMENTS / f"{key}-silent.mp4"
        if kind == "still":
            still_video(image, duration, silent, ghost=ghost, ghost_y=900 if key in ("07-kiro", "08-aws") else 120)
        elif kind == "source":
            source_video(image, 0, probe(image), duration, silent, speed=speed, ghost=ghost)
        elif kind == "chat":
            raw = SEGMENTS / "chat-live-silent.mp4"
            live_duration = 7.0
            source_video(image, start, source_duration, live_duration, raw, speed=speed, ghost=False)
            detail = SEGMENTS / "chat-results-detail-silent.mp4"
            detail_duration = max(0.1, duration - live_duration)
            still_video(chat_still, detail_duration, detail, ghost=True, ghost_y=170, zoom=True)
            chat_list = SEGMENTS / "chat-montage.txt"
            chat_list.write_text(f"file '{raw.resolve()}'\nfile '{detail.resolve()}'\n", encoding="utf-8")
            run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(chat_list),
                 "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-an", str(silent)])
        elif kind == "cli":
            stage_duration = duration / len(CLI_STAGES)
            stage_clips: list[Path] = []
            for index, stage in enumerate(CLI_STAGES):
                svg = FRAMES / f"cli-stage-{index + 1}.svg"
                png = FRAMES / f"cli-stage-{index + 1}.png"
                svg.write_text(cli_svg(stage), encoding="utf-8")
                render_svg(svg, png)
                clip = SEGMENTS / f"cli-stage-{index + 1}-silent.mp4"
                still_video(png, stage_duration, clip, ghost=True, ghost_y=850)
                stage_clips.append(clip)
            cli_list = SEGMENTS / "cli-stages.txt"
            cli_list.write_text(''.join(f"file '{clip.resolve()}'\n" for clip in stage_clips), encoding="utf-8")
            run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(cli_list),
                 "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-an", str(silent)])
        else:
            raise ValueError(kind)
        muxed = SEGMENTS / f"{key}.mp4"
        mux_voice(silent, audio, duration, muxed)
        scene_videos.append(muxed)

    listing = SEGMENTS / "v3-concat.txt"
    listing.write_text(''.join(f"file '{path.resolve()}'\n" for path in scene_videos), encoding="utf-8")
    master = DEMO / "rsspresso-demo-v3.mp4"
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(listing),
         "-c:v", "libx264", "-preset", "fast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", str(master)])
    captions = DEMO / "rsspresso-demo-v3.en.vtt"
    write_captions(audio_durations, scene_durations, captions)
    total = probe(master)
    print(f"Created {master} ({total:.1f}s, 1920x1080, H.264/AAC). English Polly voice and captions included.")
    return 0


def problem_svg_content() -> str:
    return problem_svg()


if __name__ == "__main__":
    raise SystemExit(main())
