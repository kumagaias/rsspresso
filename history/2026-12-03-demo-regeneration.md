# RSSpresso demo regeneration and global video skill

## Goal

Regenerate an approximately three-minute RSSpresso demo for Kiroween, update the reusable global `web-demo-video` skill, and leave YouTube upload to the user.

## Progress

- Reviewed the existing video, `.kiro/` specs, chat/MCP handlers, and current capture/assembly helpers.
- Added optional pre-demo and post-demo slides and reviewed idle-span trimming offsets to the video assembler. The MP4 assembly and narration timeline must be rebuilt after those trims.
- Added a slide renderer and created a Kiro workflow slide from `.kiro/`; created a compact AWS architecture slide with official AWS service icons. The architecture slide labels itself as the documented design, not a live deployment claim.
- Updated the skill draft with faster capture practices, safe read-only MCP demo guidance, voiceover writing and timing, optional slides, local MP4 delivery, and the explicit upload boundary.
- Did not record new footage yet. The requested live chat and Codex MCP terminal demo need a clean browser window and a locally supplied token environment. The user described the shared value as an invalid demo token; do not include that value in files or video. A real authenticated `search_catalog` call requires a valid token. Use a placeholder with an explicit “not connected” label, or wait for a valid credential entered locally.

## Checks

- `quick_validate.py` passed for `.skill-drafts/web-demo-video`.
- Python syntax compilation passed for `assemble_video.py` and `render_demo_slides.py`.
- Both optional slide renders completed at 1920×1080; inspect layout again after the final renderer tweaks.
- A short assembly review produced an 11-second MP4 with both optional slides and a one-second capture start offset; H.264/AAC, 1920×1080/30 fps, and the card order were confirmed by `ffprobe` and representative frames.
- The validated draft is installed at `~/.codex/skills/web-demo-video/`; its installed copy passed `quick_validate.py` and matches the repository draft.
- Public MCP `initialize` handshake succeeded without a token and returned RSSpresso 1.0.0 with protocol `2024-11-05`. This verifies endpoint initialization only; no authenticated `tools/list` or catalog search was run.
- The existing `artifacts/devpost-demo/rsspresso-demo.mp4` is the prior cut and does not yet include the requested chat/MCP terminal scenes or new slides.

## Next steps

- Follow the user's choice of either a valid locally entered token for a successful read-only `search_catalog` call or an invalid placeholder labeled as not connected.
- Open a clean Chrome Incognito window on the public site before capturing the web chat and terminal handshake scenes.
- Capture the live chat, MCP terminal, and relevant RSS recovery flow in a clean browser window; remove only reviewed idle footage and retime narration to the final cut.
- Render, inspect, and validate the refreshed MP4, then copy the validated skill into `~/.codex/skills/web-demo-video/`.
- Do not upload or submit the video.
