#!/usr/bin/env python3
"""Render the token-safe, illustrated RSSpresso MCP quick-start video."""

from __future__ import annotations

import html
import re
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parents[1]
FRONTEND = PROJECT / "frontend"
VOICE = ROOT / "voice"
W, H = 1920, 1080
FPS = 30
INK, PANEL, LINE = "#111722", "#1c2433", "#394353"
PAPER, MUTED = "#fff4df", "#c4cbd5"
ORANGE, PURPLE, GREEN = "#ff914d", "#b69bff", "#82ddb4"

SCENES = [
    {
        "key": "01-intro", "title": "Connect RSSpresso to your AI client",
        "kicker": "MCP QUICK START", "subtitle": "One token · three clients · no secret on screen",
        "client": "", "lines": ["Kiro", "Claude Code", "Codex"],
        "callout": "Choose a client tab on the page for exact commands and settings.",
    },
    {
        "key": "02-token", "title": "Keep the token in your local environment",
        "kicker": "START ON MY PAGE", "subtitle": "Issue once, then expose only the variable name to your client",
        "client": "", "lines": ["My page  →  issue an API token", "RSSPRESSO_API_TOKEN", "Token value stays private"],
        "callout": "Avoid shell history, screenshots, and shared project files.",
    },
    {
        "key": "03-kiro", "title": "Connect from Kiro",
        "kicker": "CLIENT SETUP", "subtitle": "Import the remote MCP configuration",
        "client": "Kiro", "lines": [
            "{", '  "mcpServers": {', '    "rsspresso": {',
            '      "url": "https://api.rsspresso.kumagaias.com/mcp",',
            '      "headers": { "Authorization":',
            '        "Bearer ${RSSPRESSO_API_TOKEN}" }',
            "    }", "  }", "}",
        ], "callout": "If Kiro asks, approve RSSPRESSO_API_TOKEN for MCP.",
    },
    {
        "key": "04-claude", "title": "Connect from Claude Code",
        "kicker": "CLIENT SETUP", "subtitle": "The user-scope command expands the variable locally",
        "client": "Claude Code", "lines": [
            "claude mcp add --transport http --scope user rsspresso \\",
            "  https://api.rsspresso.kumagaias.com/mcp \\",
            '  --header "Authorization: Bearer $RSSPRESSO_API_TOKEN"',
            "", "The expanded token is stored in your user settings file.",
        ], "callout": "Keep that user configuration private.",
    },
    {
        "key": "05-codex", "title": "Connect from Codex",
        "kicker": "CLIENT SETUP", "subtitle": "Codex stores the environment variable name",
        "client": "Codex", "lines": [
            "codex mcp add rsspresso \\",
            "  --url https://api.rsspresso.kumagaias.com/mcp \\",
            "  --bearer-token-env-var RSSPRESSO_API_TOKEN", "",
            "$ codex mcp list", "rsspresso  ·  local configuration",
        ], "callout": "The list command checks local setup, not authentication.",
    },
    {
        "key": "06-outro", "title": "Pick your client and follow the steps",
        "kicker": "READY TO CONNECT", "subtitle": "Kiro · Claude Code · Codex",
        "client": "", "lines": ["Exact CLI commands", "Manual configuration", "Token-safe examples"],
        "callout": "The tutorial previews commands; it does not make a live connection.",
    },
]

JA_CAPTIONS = [
    ["RSSpressoを、使い慣れたKiro、Claude Code、またはCodexに接続します。"],
    ["マイページでAPIトークンを発行し、クライアントを起動する環境にRSSPRESSO_API_TOKENとして設定します。",
     "動画ではトークン値を表示しません。"],
    ["KiroではCLIからリモートMCP設定を取り込みます。",
     "尋ねられたら環境変数を許可してください。"],
    ["Claude Codeではユーザー単位でRSSpressoを追加します。",
     "トークン値はユーザー設定に保存されるため、そのファイルを安全に保管してください。"],
    ["Codexではエンドポイントとトークン変数名を登録します。",
     "codex mcp listでローカル設定を確認します。",
     "これは認証テストではありません。"],
    ["下のタブでKiro、Claude Code、Codexの正確なコマンドと手動設定を確認できます。",
     "トークンをシェル履歴や共有ファイルに残さないでください。"],
]


def run(command: list[str]) -> None:
    subprocess.run(command, check=True)


def esc(value: str) -> str:
    return html.escape(value, quote=True)


def ghost_svg() -> str:
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="250" height="280" viewBox="0 0 250 280">
<defs><filter id="shadow" x="-40%" y="-30%" width="180%" height="180%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#000" flood-opacity=".35"/></filter></defs>
<g filter="url(#shadow)"><path d="M125 24 C70 24 36 68 36 127 V225 C53 207 70 207 87 225 C103 243 120 243 137 225 C154 207 171 207 188 225 C205 243 222 243 239 225 V127 C239 68 190 24 125 24Z" transform="translate(-12 0)" fill="{PAPER}" stroke="{ORANGE}" stroke-width="7" stroke-linejoin="round"/>
<path d="M74 133 Q91 111 108 133 M144 133 Q161 111 178 133" fill="none" stroke="{INK}" stroke-width="12" stroke-linecap="round"/>
<path d="M106 161 Q126 181 146 161" fill="none" stroke="{PURPLE}" stroke-width="8" stroke-linecap="round"/>
<path d="M83 196 Q124 215 167 196 L161 220 Q124 237 89 219Z" fill="{ORANGE}"/>
<circle cx="51" cy="82" r="6" fill="{ORANGE}"/><circle cx="198" cy="76" r="5" fill="{PURPLE}"/></g></svg>'''


def svg_scene(scene: dict[str, object]) -> str:
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Arial,Helvetica,sans-serif">',
        '<defs><radialGradient id="wash"><stop stop-color="#282039"/><stop offset="1" stop-color="#111722"/></radialGradient></defs>',
        '<rect width="100%" height="100%" fill="url(#wash)"/>',
        '<circle cx="1650" cy="110" r="360" fill="#ff914d" opacity=".08"/>',
        '<circle cx="180" cy="1040" r="240" fill="#b69bff" opacity=".07"/>',
        f'<rect x="150" y="92" width="74" height="7" rx="4" fill="{ORANGE}"/>',
        f'<text x="150" y="151" fill="{PURPLE}" font-size="21" font-weight="700" letter-spacing="4">{esc(str(scene["kicker"]))}</text>',
        f'<text x="150" y="235" fill="{PAPER}" font-size="53" font-weight="700">{esc(str(scene["title"]))}</text>',
        f'<text x="150" y="287" fill="{MUTED}" font-size="27">{esc(str(scene["subtitle"]))}</text>',
    ]
    client = str(scene["client"])
    pills = ["Kiro", "Claude Code", "Codex"]
    for index, item in enumerate(pills):
        x = 150 + index * 240
        selected = item == client
        fill = ORANGE if selected else PANEL
        text_color = INK if selected else PAPER
        width = 206 if item != "Claude Code" else 224
        parts.extend([
            f'<rect x="{x}" y="324" width="{width}" height="54" rx="27" fill="{fill}" stroke="{LINE}" stroke-width="2"/>',
            f'<text x="{x + width / 2}" y="359" text-anchor="middle" fill="{text_color}" font-size="23" font-weight="700">{esc(item)}</text>',
        ])
    lines = list(scene["lines"])
    code_like = client in ("Kiro", "Claude Code", "Codex")
    if code_like:
        parts.append(f'<rect x="150" y="414" width="1620" height="430" rx="22" fill="#0a0e15" stroke="{LINE}" stroke-width="2"/>')
        parts.append(f'<text x="190" y="462" fill="{ORANGE}" font-size="17" font-weight="700" letter-spacing="2">COMMAND PREVIEW · PLACEHOLDERS ONLY</text>')
        start_y = 500 if client == "Kiro" else 524
        line_gap = 34 if client == "Kiro" else 43
        font_size = 22 if client == "Kiro" else 27
        for index, line in enumerate(lines):
            color = GREEN if line.startswith("$") or line.startswith("codex ") or line.startswith("claude ") else PAPER
            if "stored in" in line or "configuration" in line:
                color = MUTED
            parts.append(f'<text x="194" y="{start_y + index * line_gap}" fill="{color}" font-size="{font_size}" font-family="Menlo,Monaco,Consolas,monospace">{esc(line)}</text>')
    else:
        items = lines
        card_w, card_gap, start_x = 470, 52, 150
        for index, line in enumerate(items):
            x = start_x + index * (card_w + card_gap)
            fill = PANEL if line != "RSSPRESSO_API_TOKEN" else "#282039"
            border = PURPLE if line == "RSSPRESSO_API_TOKEN" else LINE
            parts.extend([
                f'<rect x="{x}" y="450" width="{card_w}" height="250" rx="24" fill="{fill}" stroke="{border}" stroke-width="3"/>',
                f'<circle cx="{x + 62}" cy="514" r="28" fill="{ORANGE if index == 0 else PURPLE}"/>',
                f'<text x="{x + 62}" y="523" text-anchor="middle" fill="{INK}" font-size="24" font-weight="700">0{index + 1}</text>',
                f'<text x="{x + 34}" y="604" fill="{PAPER}" font-size="{24 if len(line) > 24 else 30}" font-weight="700">{esc(line)}</text>',
            ])
        parts.append(f'<path d="M635 575 H685 M1160 575 H1210" stroke="{ORANGE}" stroke-width="5"/><path d="M680 564 L700 575 L680 586 M1180 564 L1200 575 L1180 586" fill="none" stroke="{ORANGE}" stroke-width="5"/>')
    parts.extend([
        f'<rect x="150" y="882" width="1620" height="88" rx="18" fill="#1c202b" stroke="{ORANGE}" stroke-width="2"/>',
        f'<text x="194" y="936" fill="{PAPER}" font-size="25" font-weight="700">{esc(str(scene["callout"]))}</text>',
        f'<text x="150" y="1025" fill="{MUTED}" font-size="17" letter-spacing="1">RSSPRESSO.KUMAGAIAS.COM  ·  EXAMPLE ONLY  ·  TOKEN VALUE NEVER SHOWN</text>',
        '</svg>',
    ])
    return ''.join(parts)


def probe_duration(path: Path) -> float:
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        check=True, capture_output=True, text=True,
    )
    return float(result.stdout.strip())


def stamp(seconds: float) -> str:
    millis = round(seconds * 1000)
    hours, millis = divmod(millis, 3_600_000)
    minutes, millis = divmod(millis, 60_000)
    whole, millis = divmod(millis, 1000)
    return f"{hours:02}:{minutes:02}:{whole:02}.{millis:03}"


def sentences(text: str) -> list[str]:
    return [item.strip() for item in re.split(r"(?<=[.!?])\s+", text.strip()) if item.strip()]


def wrap_caption(text: str, width: int = 44) -> str:
    words = text.split()
    if len(words) == 1:
        return '\n'.join(text[index:index + width] for index in range(0, len(text), width))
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
    return '\n'.join(rows)


def write_vtt(language: str, translations: list[list[str]], durations: list[float], target: Path) -> None:
    blocks = ["WEBVTT", ""]
    offset = 0.0
    for scene, scene_duration, translated in zip(SCENES, durations, translations, strict=True):
        source_text = (VOICE / f"{scene['key']}.txt").read_text(encoding="utf-8").strip()
        source_sentences = sentences(source_text)
        words = [max(1, len(item.split())) for item in source_sentences]
        if len(translated) != len(source_sentences):
            translated = source_sentences
        total = sum(words)
        cursor = offset
        for phrase, weight in zip(translated, words, strict=True):
            length = scene_duration * weight / total
            blocks.extend([stamp(cursor) + " --> " + stamp(cursor + length), wrap_caption(phrase), ""])
            cursor += length
        offset += scene_duration + 0.72
    target.write_text('\n'.join(blocks), encoding="utf-8")


def main() -> int:
    for tool in ("rsvg-convert", "ffmpeg", "ffprobe"):
        if not shutil.which(tool):
            raise SystemExit(f"Missing existing tool: {tool}")
    frames = ROOT / "cards"
    segments = ROOT / "segments"
    frames.mkdir(exist_ok=True)
    segments.mkdir(exist_ok=True)
    ghost_svg_path, ghost_png = frames / "friendly-ghost.svg", frames / "friendly-ghost.png"
    ghost_svg_path.write_text(ghost_svg(), encoding="utf-8")
    run(["rsvg-convert", "--width", "250", "--height", "280", "--output", str(ghost_png), str(ghost_svg_path)])
    durations: list[float] = []
    clip_paths: list[Path] = []
    for scene in SCENES:
        svg, png = frames / f"{scene['key']}.svg", frames / f"{scene['key']}.png"
        svg.write_text(svg_scene(scene), encoding="utf-8")
        run(["rsvg-convert", "--width", str(W), "--height", str(H), "--output", str(png), str(svg)])
        if scene["key"] == "01-intro":
            shutil.copy2(png, FRONTEND / "mcp-setup-tutorial-poster.png")
        audio = VOICE / f"{scene['key']}.mp3"
        audio_duration = probe_duration(audio)
        duration = audio_duration + 0.72
        durations.append(audio_duration)
        out = segments / f"{scene['key']}.mp4"
        filter_complex = (
            f"[0:v]format=rgba[bg];[1:v]scale=145:162,format=rgba[gh];"
            f"[bg][gh]overlay=x=1630:y='120+36*sin(2*PI*t/4.2)':shortest=1,"
            f"fade=t=in:st=0:d=0.22,fade=t=out:st={duration - .24:.3f}:d=0.22,format=yuv420p[v]"
        )
        run([
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-loop", "1", "-framerate", str(FPS), "-i", str(png),
            "-loop", "1", "-framerate", str(FPS), "-i", str(ghost_png),
            "-i", str(audio), "-filter_complex", filter_complex,
            "-map", "[v]", "-map", "2:a", "-af", "loudnorm=I=-18:TP=-1.5:LRA=7,apad=pad_dur=0.72", "-ar", "48000",
            "-t", f"{duration:.3f}", "-r", str(FPS), "-c:v", "libx264",
            "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", str(out),
        ])
        clip_paths.append(out)
    listing = ROOT / "segments.txt"
    listing.write_text(''.join(f"file '{path.resolve()}'\n" for path in clip_paths), encoding="utf-8")
    master = ROOT / "mcp-setup-tutorial.mp4"
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(listing),
         "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", str(master)])
    write_vtt("en", [sentences((VOICE / f"{s['key']}.txt").read_text(encoding="utf-8")) for s in SCENES], durations, ROOT / "mcp-setup-tutorial.en.vtt")
    write_vtt("ja", JA_CAPTIONS, durations, ROOT / "mcp-setup-tutorial.ja.vtt")
    for name in ("mcp-setup-tutorial.mp4", "mcp-setup-tutorial.en.vtt", "mcp-setup-tutorial.ja.vtt"):
        shutil.copy2(ROOT / name, FRONTEND / name)
    total = probe_duration(master)
    print(f"Created illustrated MCP tutorial ({total:.1f}s); English Polly narration, EN/JA captions, no live credential shown.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
