---
name: web-demo-video
description: Plan and produce a short narrated demo video from a real web application, with browser capture, local text-to-speech, static opening and closing cards, and a reviewed MP4. Use when a user asks for a website demo recording or narrated product showcase.
---

# Web demo video

Create a concise, truthful video that shows the actual website in use. Aim for the requested duration; when the user says “about three minutes,” target 170 seconds total so opening and closing cards fit with a little margin.

## Plan

- Confirm the site URL and the intended audience from the conversation. Ask only for details that materially affect the recording. If the video is for a competition or platform, check its current official video rules and fit the total runtime, format, and disclosure requirements.
- Inspect the live site and plan a short sequence of real actions that demonstrates its main value. Base narration on what is visible or verified in the code or project materials. Do not invent users, results, integrations, or live behavior.
- Before using a live chat or assistant, inspect its request handler for side effects. Prompts do not enforce read-only behavior. For example, an RSSpresso chat search can fall back to publisher discovery and auto-save verified feeds when the catalog has no match. Prefer a known-hit query or an isolated test dataset; if the UI only says “Added to index,” do not claim whether the record was new without checking.
- For hackathon entries with English-language requirements or a global judging audience, default to English narration and English cards. Keep other videos in the audience's language unless the user asks otherwise.
- Reserve about 4 seconds each for a static opening card and closing card. Keep the narrated script short enough to fit the remaining runtime at a natural speaking pace. The cards count toward the total duration.
- Keep the demo focused on the target site. Use a clean browser window, hide unrelated tabs and notifications, and avoid exposing personal data, credentials, tokens, or private account content. Prefer read-only actions and demo data. Do not submit forms, make purchases, publish content, or modify production data unless the user has separately asked for that exact action.

## Capture and narration

- Use an available browser or screen-recording tool to capture the real site in landscape orientation, preferably 1920×1080 at 30 fps. Record only the browser window when possible. If the available capture path needs a new tool or permission, do not install or bypass it; use an existing supported path or explain the blocker.
- Make capture efficient with a short shot list, direct URLs, stable selectors, and keyboard navigation. Batch deterministic actions, avoid reopening pages or repeating searches, and wait for visible page state rather than inserting arbitrary delays. Keep the time needed to find a real feature when it helps explain the product; after capture, mark and remove only clearly idle spans where the page and narration have no useful information. Do not use silence detection to remove real search, loading, or explanation. Treat the recorder's configured duration as a maximum: measure the saved file's actual duration, inspect its start and end, then set clip offsets and narration timing from the measured footage.
- On macOS, the built-in recorder can capture a selected window with `screencapture -v -V 162 -w /path/to/raw-capture.mov` for a 170-second target with 4-second cards at both ends. Select only the clean browser window. If window selection is unavailable, use an existing display-capture tool only after arranging the screen so unrelated apps and private information cannot appear.
- If system recording is unavailable, use the bundled browser tab recorder. It serves a local page on loopback, asks the browser to share one selected tab, stops automatically, and saves WebM locally:

  ```sh
  python3 scripts/capture_tab.py --seconds 158 --output /tmp/demo-capture.webm
  # Open the printed http://127.0.0.1:8765/ URL in the same browser.
  ```

  Click Start, choose only the project tab in the browser's standard share picker, and confirm sharing. For a separate Terminal clip, start a second helper on another port with `--source-label "Terminal window" --seconds 25 --port 8766 --output /tmp/demo-terminal.webm`, then choose only the Terminal app window. If the picker or an organization policy blocks access to the target app, stop and report the blocker; do not use another window-sharing path to bypass that restriction. The helper does not capture microphone audio or send video outside the machine.
- If the user authorizes a synthesized substitute for a blocked capture, label it as illustrative and build it only from verified commands, configuration, and results. Do not present a mock result as a live run or imply an unverified call succeeded.
- Write narration in the language of the intended audience. Use short, conversational clauses, contractions, and concrete verbs; spell out or naturally pronounce acronyms and URLs. On macOS, use an installed `say` voice and save the result locally; otherwise use an already available local TTS tool. Listen to a short sample before rendering the full script. Codex can write and revise the script, but it does not itself emit spoken audio unless a speech tool is available; `say` or another TTS engine produces the voice. Do not send narration to an external service unless the user authorizes it. If event rules require disclosure of synthetic narration, include it in the video or submission notes.
- If the user requests a Kiro-use card, place one static slide immediately after the title. Derive its short claims from the project's `.kiro/` specs, steering files, and hooks; show the actual workflow or artifacts without implying that Kiro generated work the files do not support.
- If the user requests an architecture card, place it immediately before the closing card. Verify which services are deployed before drawing them as live infrastructure; label a proposed design as a design. Use current official vendor icon packages (for AWS, the AWS Architecture Icons page) and only the components that matter to the demo. Keep the diagram short enough to read at video size.
- For reusable cards, `scripts/render_demo_slides.py` can create a Kiro workflow card and an AWS design card. Pass the repository's `.kiro` directory and an extracted official AWS icon package; the AWS card is explicitly labeled as a design. Add cards with `--before-demo-slide` and `--after-demo-slide` during assembly.
  Get the current icon package from the [AWS Architecture Icons page](https://aws.amazon.com/architecture/icons/); do not substitute third-party icons when the user asks for official AWS icons.
- For a requested terminal MCP demo, inspect the server's tool definitions and choose a read-only tool. Show configuration with an environment-variable reference, never a bearer-token value. Keep credentials out of the recording, shell history, command arguments, logs, and artifacts. Run the configured client and wait for the read-only result before recording a successful test; do not invent one. If the user supplies a credential, use it only for the authorized local test and do not repeat or save it.
- If the user wants Codex/OpenAI-generated speech, first check current official OpenAI audio documentation and available local tools. External API speech requires the user's authorization and configured credentials; prefer local speech when it meets the quality need.
- Check that the generated audio has a readable, non-zero duration before assembling. If macOS `say` creates an empty file in a sandboxed run, retry locally with the permissions required for speech synthesis; do not treat the empty file as success or install another tool.
- For an English voiceover on macOS, list installed English voices with `say -v '?'`, choose an available `en_*` voice, then run `say -v "VOICE_NAME" -r 155 -f narration.txt -o narration.aiff`. Adjust the speaking rate after listening to a short sample.
- Avoid music unless the user provides it or its use is clearly licensed. Keep the narration intelligible and aligned to the action on screen. Do not present a narration script as accurate captions unless timing and wording have been checked.
- Generate static title and closing cards with the bundled helper:

  ```sh
  python3 scripts/render_cards.py --project "Project name" --tagline "One sentence about the demo" --url "https://example.com" --output-dir /tmp/demo-cards
  ```

  It writes `intro.png` and `outro.png` (plus their SVG sources). Pass `--intro-label`, `--outro-label`, `--cta-label`, and `--footer-label` to localize the cards. The default closing label is “THANK YOU FOR WATCHING.” Keep text factual and readable at video size.

## Assemble and review

- Save raw capture, narration, and final output in a task-specific directory. Leave original files untouched. Use the bundled assembler to add the still cards around the capture, lay the local narration over it, and enforce a total runtime limit:

  ```sh
  python3 scripts/render_cards.py \
    --project "Project name" \
    --tagline "One verified sentence" \
    --output-dir /tmp/demo-cards

  python3 scripts/render_demo_slides.py \
    --kiro-root .kiro \
    --aws-icons-dir /path/to/extracted/aws-icons \
    --output-dir /tmp/demo-cards

  python3 scripts/assemble_video.py \
    --capture /path/to/capture-1.webm /path/to/capture-2.webm \
    --capture-seconds 45 110 \
    --intro /tmp/demo-cards/intro.png \
    --before-demo-slide /tmp/demo-cards/kiro-workflow.png \
    --after-demo-slide /tmp/demo-cards/aws-architecture.png \
    --slide-seconds 5 \
    --outro /tmp/demo-cards/outro.png \
    --voiceover /path/to/narration.aiff \
    --output /path/to/demo.mp4 \
    --voiceover-delay-seconds 9 \
    --limit-seconds 175
  ```

  Pass multiple capture paths in playback order; the assembler combines them with the cards and narration in one render. `--before-demo-slide` adds an optional static card after the title, and `--after-demo-slide` adds one before the closing card. Optionally pass one `--capture-start-seconds` offset and `--capture-seconds` cap per recording to keep reviewed ranges and remove post-capture idle time; offsets and caps are in seconds. Narration starts after the opening card by default; adjust with `--voiceover-delay-seconds`. After trimming or reordering footage, rebuild the narration timing against the final timeline and regenerate the voiceover so it stays aligned. Browser-produced WebM files may omit container duration metadata. The assembler reads the final video packet timestamp and duration, then falls back to counted frames if needed.
  It defaults to the `veryfast` H.264 preset for responsive local rendering; pass `--preset fast` or `--preset medium` for a slower quality/speed tradeoff. Use `--pad-color 0xF9F6ED` to match a light page background around a wide browser capture.

- Review the completed video from beginning to end when practical. At minimum, inspect the opening, closing, representative interaction points, total duration, and audio. Check that the UI is legible, narration matches the visible action, and no private information or misleading claims appear. Fix issues and reassemble before presenting the result.
- If the available tools cannot capture or inspect video, state that clearly and do not claim the result was reviewed. Report the file path and measured runtime.
- Do not upload, publish, or submit the video unless the user explicitly asks for that action. If the user says they will upload it themselves, deliver the reviewed local MP4 and any supporting assets only. A platform requirement for a public URL is not authorization to upload it.
