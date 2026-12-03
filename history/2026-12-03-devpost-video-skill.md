# Devpost demo video and reusable recording skill

## Goal

Continue the RSSpresso Devpost draft and create a truthful, approximately three-minute web demo with English narration and static opening and closing cards.

## Progress

- Saved the user's Devpost eligibility and survey answers; the entry remains a draft at 3/5 steps.
- Created the `web-demo-video` skill with browser-tab capture, local TTS, title/outro cards, multi-clip assembly, and review guidance. Updated the existing skill at `~/.codex/skills/web-demo-video/` while preserving its other helpers.
- Generated the English title and thank-you cards. Revised the narration to match the final visible scenes and synthesized a 165.1-second Samantha voiceover locally.
- Used 59 seconds of the homepage/catalog recording, a clean MCP settings recording with a blank email field, and a normalized 30 fps README/Kiro recording. The final MP4 is 175 seconds at 1920×1080/30 fps with H.264 video and AAC audio. Narration starts after the title card and ends during the closing card.
- Reviewed title, homepage, catalog, MCP, Kiro README/specs, and thank-you frames. Verified media duration, codecs, audio sample rate, and non-zero voiceover level. No video was uploaded, published, or submitted.
- Discarded intermediate renders after finding that automatic trims selected the wrong footage and that an irregular 1 fps WebM stalled the concatenation filter. The final build normalizes that short segment before assembly.
- The Devpost entry remains a draft. The user later explicitly authorized public YouTube upload and adding its URL to the draft; neither is complete. No YouTube OAuth settings or connector were found in the workspace/environment, and Studio controls were not operable through the current browser automation session. The terms checkbox and final submission remain untouched.
- Continued the Devpost form: saved the live demo URL and public GitHub URL in project details, then saved the additional info form with the user's supplied answers. Returned to the finalization page; the required public YouTube URL is still missing, and the rules/terms checkbox remains unchecked.

## Checks

- `quick_validate.py` passed for the skill draft and installed skill.
- The assembler passed Python syntax compilation and CLI help checks; the final render completed and reported 175.0 seconds.
- `ffprobe` confirmed 1920×1080 H.264 at 30 fps, AAC mono at 48 kHz, and a 175-second MP4.
- Representative frames were extracted and visually reviewed. The title-card audio is silent; voiceover is present near the closing card.
- Existing unrelated working-tree changes were preserved; no commit was made.
