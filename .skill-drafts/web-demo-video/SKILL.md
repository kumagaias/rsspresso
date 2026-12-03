---
name: web-demo-video
description: Plan and produce a short narrated demo video from a real web application, with browser capture, local text-to-speech, static opening and closing cards, and a reviewed MP4. Use when a user asks for a website demo recording or narrated product showcase.
---

# Web demo video

Create a concise, truthful video that shows the actual website in use. Aim for the requested duration; when the user says “about three minutes,” target 170 seconds total so opening and closing cards fit with a little margin.

## Plan

- Confirm the site URL and the intended audience from the conversation. Ask only for details that materially affect the recording. If the video is for a competition or platform, check its current official video rules and fit the total runtime, format, and disclosure requirements.
- Inspect the live site and plan a short sequence of real actions that demonstrates its main value. Base narration on what is visible or verified in the code or project materials. Do not invent users, results, integrations, or live behavior.
- Reserve about 4 seconds each for a static opening card and closing card. Keep the narrated script short enough to fit the remaining runtime at a natural speaking pace. The cards count toward the total duration.
- Keep the demo focused on the target site. Use a clean browser window, hide unrelated tabs and notifications, and avoid exposing personal data, credentials, tokens, or private account content. Prefer read-only actions and demo data. Do not submit forms, make purchases, publish content, or modify production data unless the user has separately asked for that exact action.

## Capture and narration

- Use an available browser or screen-recording tool to capture the real site in landscape orientation, preferably 1920×1080 at 30 fps. Record only the browser window when possible. If the available capture path needs a new tool or permission, do not install or bypass it; use an existing supported path or explain the blocker.
- Write narration in the language of the intended audience. On macOS, use an installed `say` voice and save the result locally; otherwise use an already available local TTS tool. Do not send narration to an external service unless the user authorizes it. If event rules require disclosure of synthetic narration, include it in the video or submission notes.
- Check that the generated audio has a readable, non-zero duration before assembling. If macOS `say` creates an empty file in a sandboxed run, retry locally with the permissions required for speech synthesis; do not treat the empty file as success or install another tool.
- Avoid music unless the user provides it or its use is clearly licensed. Keep the narration intelligible and aligned to the action on screen. Do not present a narration script as accurate captions unless timing and wording have been checked.
- Generate static title and closing cards with the bundled helper:

  ```sh
  python3 scripts/render_cards.py --project "Project name" --tagline "One sentence about the demo" --url "https://example.com" --output-dir /tmp/demo-cards
  ```

  It writes `intro.png` and `outro.png` (plus their SVG sources). Pass `--intro-label`, `--outro-label`, `--cta-label`, and `--footer-label` to localize the cards. Keep text factual and readable at video size.

## Assemble and review

- Save raw capture, narration, and final output in a task-specific directory. Leave original files untouched. Use the bundled assembler to add the still cards around the capture, lay the local narration over it, and enforce a total runtime limit:

  ```sh
  python3 scripts/assemble_video.py \
    --capture /path/to/capture.mp4 \
    --intro /tmp/demo-cards/intro.png \
    --outro /tmp/demo-cards/outro.png \
    --voiceover /path/to/narration.aiff \
    --output /path/to/demo.mp4 \
    --limit-seconds 175
  ```

- Review the completed video from beginning to end when practical. At minimum, inspect the opening, closing, representative interaction points, total duration, and audio. Check that the UI is legible, narration matches the visible action, and no private information or misleading claims appear. Fix issues and reassemble before presenting the result.
- If the available tools cannot capture or inspect video, state that clearly and do not claim the result was reviewed. Report the file path and measured runtime.
- Do not upload, publish, or submit the video unless the user explicitly asks for that action. A platform requirement for a public URL is not authorization to upload it.
