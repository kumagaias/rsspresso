# MCP setup tutorial and Devpost demo v3

## Goal

Finish the tabbed Kiro / Claude Code / Codex setup guide, place its tutorial video on the home page and My page, and produce the Halloween-tinged English-narrated Devpost demo v3.

## Work completed

- Added an illustrated, token-safe MCP setup tutorial with a small original floating ghost, Amazon Polly English narration, and English/Japanese captions. The generated video is 50.7 seconds and is copied to `frontend/` for the home page and My page players.
- Added a keyboard-accessible Kiro, Claude Code, and Codex tabbed guide on the home page, above the Feed catalog. My page includes the tutorial video and a link to the instructions.
- Kept both tutorial players opt-in so the Polly narration does not start unexpectedly; the My page link lands directly on the client tabs.
- Added a repeatable entry point at `scripts/render-mcp-tutorial.py`; its source renderer and per-scene narration live under `artifacts/mcp-setup-tutorial/`.
- Built `artifacts/devpost-demo/rsspresso-demo-v3.mp4` at 178.8 seconds, 1920×1080, 30 fps, H.264/AAC. Sequence: title; problem and solution; feed-recovery animation; shared-catalog flow; real chat footage; illustrated terminal flow; Kiro workflow; AWS architecture; thank-you card.
- Generated the v3 English Polly narration and English VTT captions. Reused the previous real chat capture and trimmed the blank lead-in. Terminal content is clearly labeled illustrative; no bearer-token value or authenticated catalog result is shown. AWS icons are official, and its slide says the diagram is a design rather than a deployment claim.
- Updated `artifacts/devpost-demo/README.md` with v3 and tutorial instructions.
- Updated the global `web-demo-video` skill with the Polly workflow and the capture-reuse / narration-alignment guidance confirmed during this run.

## Checks

- Reviewed contact sheets and representative full-resolution frames from both videos. Adjusted the Kiro setup card after finding its JSON overflowing the panel.
- Verified both videos with `ffprobe`; v3 has H.264 video, AAC mono audio at 48 kHz, and is under three minutes. Its audio mean level is -17.8 dB with a -1.5 dB peak. The tutorial audio mean is -18.2 dB with a -1.5 dB peak.
- Checked caption cue structure and that the English/Japanese setup captions and English v3 captions end within their video durations.
- Kept both handwritten render scripts below 500 lines. No tests were requested or run.
- Confirmed `.github/workflows/deploy.yml` syncs the complete `frontend/` tree, including the new MP4 and VTT files. No deployment was run. A local HTTP preview could not be reached in this environment.

## Decisions and next steps

- Polly was used for English narration; it produces a consistent voice track and required no extra local dependencies.
- The user will upload the v3 MP4 to YouTube. No upload or production deployment was made.
