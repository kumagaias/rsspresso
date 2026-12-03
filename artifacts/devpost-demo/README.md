# RSSpresso Devpost demo assets

`rsspresso-demo.mp4` is the reviewed local demo video. It runs for 175 seconds and uses H.264 video at 1920×1080/30 fps with AAC audio.

- `title.png`: four-second RSSpresso opening card.
- `thank-you.png`: four-second “THANK YOU FOR WATCHING” closing card.
- `kiro-workflow.png`: optional static card for the refreshed cut, placed after the title. It summarizes the project's requirements, design, tasks, and steering/hooks from `.kiro/`.
- `aws-architecture.png`: optional second-to-last card. It uses official AWS service icons and labels the diagram as the project design, not a claim about deployed infrastructure.
- `aws-icons/`: the official AWS SVG icons used by the architecture card; source package from the [AWS Architecture Icons page](https://aws.amazon.com/architecture/icons/).
- `run-mcp-demo.sh`: a one-shot Codex MCP call for the English `news` catalog. It requires `RSSPRESSO_API_TOKEN` to be set in the shell, uses a temporary config override, runs in Codex's read-only sandbox, and never prints or saves the token.
- `narration.txt`: English narration script, updated to match the captured UI.
- `narration-en.aiff`: English voiceover synthesized locally with macOS Samantha TTS (165.1 seconds, beginning after the title card).
- `rsspresso-demo.mp4`: final MP4 with the website capture, title, voiceover, and closing card.
- `web-demo-video` is installed at `~/.codex/skills/web-demo-video/` for future website demo recordings.

The video shows the homepage and catalog, MCP setup examples, and the public README's Kiro specs section. The first browser recording is limited to its reviewed 59-second homepage/catalog portion; the MCP tab recording has a blank email field. The README recording was normalized to 30 fps before assembly.

The MP4 above is the previous cut. The refreshed capture requested for the live chat, terminal MCP test, and RSS recovery storyline is still pending a safe local browser and credential setup. No video was uploaded or published; the user will handle YouTube upload.
