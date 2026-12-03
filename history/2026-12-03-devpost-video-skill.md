# Devpost demo video and reusable recording skill

## Goal

Continue the RSSpresso Devpost draft and create a reusable workflow for a truthful, approximately three-minute web demo with English narration and static opening and closing cards.

## Progress

- Saved user-provided Devpost eligibility and survey answers; entry remains a draft at 3/5 steps.
- Created and installed the `web-demo-video` skill with browser capture, local TTS, title/outro cards, video assembly, and review guidance. Added a loopback-only browser tab capture helper as a fallback.
- Generated English RSSpresso title/outro cards and synthesized a 165.2-second English voiceover with macOS `say`; copied the assets and script to `artifacts/devpost-demo/`.
- QuickTime and Screenshot app control are denied by organization policy, and the command-line recorder fails to initialize. The browser tab capture helper passed a two-second check; its frame contains only the RSSpresso page. A 158-second trial capture shows the homepage and catalog filters but misses the later MCP and repository scenes, so it will not be used as the final demo. Chrome's WebM omits duration metadata; the assembler now reads the final packet timestamp and duration. No final MP4 has been made yet.
- Do not submit the Devpost entry or upload a video without a new explicit request.

## Checks and next steps

- `quick_validate.py` passed for the installed skill; `capture_tab.py` parsed and its CLI help ran. The two-second WebM capture was inspected and contains the website tab only.
- Next: record a clean sequence covering the homepage/catalog, MCP setup, public Kiro specs, and recovery code; assemble to under 180 seconds; inspect the opening, representative UI, closing, duration, and audio.
- Preserve existing working-tree changes; do not commit.
