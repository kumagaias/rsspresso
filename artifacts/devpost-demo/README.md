# RSSpresso Devpost demo assets

## Current cut

`rsspresso-demo-v2.mp4` is the reviewed current cut. It runs for 80.366 seconds at 1920×1080/30 fps with H.264 video and AAC audio.

The sequence is a four-second title card, a Kiro workflow slide, the recovery animation, a trimmed live chat capture, an illustrative MCP CLI animation, an AWS architecture slide, and a four-second thank-you card. English narration was generated locally with macOS Samantha TTS; it starts after the title card.

- `narration-v2.txt` and `narration-v2.aiff`: English narration and local TTS audio. The narration is 72.46 seconds; the assembler delays it by four seconds.
- `recovery-flow-demo.mp4`: animated recovery flow based on `backend/src/handlers/health.ts`. The domain is a placeholder and no live recovery request is shown.
- `render_recovery_animation.py`: source for the recovery animation.
- `mcp-cli-demo.mp4` and `render_cli_animation.py`: moving CLI illustration. The public MCP initialize handshake was verified separately; the video does not show an authenticated search result or a token.
- `run-mcp-demo.sh`: optional one-shot, read-only Codex MCP catalog query. It requires `RSSPRESSO_API_TOKEN` in the shell, uses an ephemeral config override, and does not print or save the token. The authenticated query was not run for this video.
- `kiro-workflow.png`: summarizes the project's `.kiro/` requirements, design, tasks, steering files, and hooks.
- `aws-architecture.png`: proposed design from the repository, not a deployment claim. It uses official AWS icons from `aws-icons/`, sourced from the [AWS Architecture Icons page](https://aws.amazon.com/architecture/icons/).
- `title.png` and `thank-you.png`: opening and closing cards.

The live chat scene shows English DevOps feed results and their index status. The cards display “Added to index”; the UI does not distinguish records that were already present from records saved during discovery, so the video makes no claim about which happened. The captured clip was trimmed to begin at 19.5 seconds, removing the blank chat screen before the query while keeping the search and result display.

The YouTube upload is for the user to handle.

## Previous cut

`rsspresso-demo.mp4` is the earlier 175-second cut. The `web-demo-video` skill is installed at `~/.codex/skills/web-demo-video/` for future recordings.
