# RSSpresso demo assets

## Devpost v3

`rsspresso-demo-v3.mp4` is the current demo cut: 178.8 seconds, 1920×1080, 30 fps, H.264/AAC. It uses an English neural voice generated with Amazon Polly and includes English captions in `rsspresso-demo-v3.en.vtt`.

The sequence is the existing title card, problem and solution, animated feed recovery, a shared catalog overview, real chat footage, an illustrative MCP terminal sequence, the Kiro workflow, the AWS architecture, and the thank-you card. A small original ghost floats through the slides. The AWS diagram uses official AWS architecture icons and is explicitly labeled as a design, not a deployment claim.

- `v3/narration-v3.txt` and `v3/voice/`: English script and per-scene Polly audio.
- `v3/assemble_v3.py`: source for the v3 motion cards, chat trim, captions, and assembly.
- `recovery-flow-demo.mp4`: recovery animation based on `backend/src/handlers/health.ts`; it uses a placeholder publisher and makes no live recovery claim.
- The chat footage is reused from the v2 capture. It shows the English DevOps catalog query and results. “Added to index” does not reveal whether a result was already stored or newly added, so the narration leaves that unresolved.
- The terminal scene is a moving illustration of the Codex command, local configuration, and public MCP initialize handshake. It does not show an authenticated catalog response or a token value.
- `kiro-workflow.png` summarizes `.kiro/` requirements, design, tasks, steering, and hooks.
- `aws-architecture.png` is the documented project design and uses official icons from the [AWS Architecture Icons page](https://aws.amazon.com/architecture/icons/).
- `title.png` and `thank-you.png` are the opening and closing cards.

The user will upload the MP4 to YouTube. No upload has been made.

## MCP setup tutorial

The illustrated quick-start video is in `../mcp-setup-tutorial/mcp-setup-tutorial.mp4` and is copied to `../../frontend/mcp-setup-tutorial.mp4` for the site player. English Polly narration and English/Japanese captions are included. It shows token-safe examples for Kiro, Claude Code, and Codex; it is a template walkthrough, not a live connection test.

`scripts/render-mcp-tutorial.py` rebuilds the tutorial and its site assets from `../mcp-setup-tutorial/render_tutorial.py`. The Kiro, Claude Code, and Codex setup instructions on the home page are switchable tabs. The tutorial video is linked from My page. Production deployment is separate and has not been run.

## Previous cuts

- `rsspresso-demo-v2.mp4`: 80.366-second edited version, with real chat footage and illustrative MCP CLI animation.
- `rsspresso-demo.mp4`: earlier 175-second cut.
