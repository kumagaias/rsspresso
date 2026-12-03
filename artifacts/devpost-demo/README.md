# RSSpresso Devpost demo assets

These assets are prepared for an English demo of about 2:46, including four-second static title and thank-you cards.

- `title.png`: RSSpresso title card.
- `thank-you.png`: closing card with “THANK YOU FOR WATCHING”.
- `narration.txt`: English narration script.
- `narration-en.aiff`: locally synthesized English narration (165.2 seconds).

The final MP4 is not included yet. QuickTime and Screenshot controls are blocked by organization policy, and the command-line screen recorder did not start. The skill's browser tab capture helper passed a two-second check and recorded only the selected RSSpresso tab. Chrome's WebM omits container duration metadata; the assembler reads the final packet timestamp and duration. A 158-second trial capture is available in the temporary directory and shows the homepage and catalog filters. To assemble a revised recording with MCP setup and repository views:

```sh
python3 ~/.codex/skills/web-demo-video/scripts/capture_tab.py \
  --seconds 158 --output /tmp/rsspresso-demo.webm
# Open the printed localhost URL, select only the RSSpresso tab, and let it stop.

python3 ~/.codex/skills/web-demo-video/scripts/assemble_video.py \
  --capture /tmp/rsspresso-demo.webm \
  --intro artifacts/devpost-demo/title.png \
  --outro artifacts/devpost-demo/thank-you.png \
  --voiceover artifacts/devpost-demo/narration-en.aiff \
  --output artifacts/devpost-demo/rsspresso-demo.mp4 \
  --limit-seconds 175
```

No video was uploaded, and the Devpost entry remains a draft.
