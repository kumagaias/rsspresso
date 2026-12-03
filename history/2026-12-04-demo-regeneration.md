# RSSpresso Kiroween demo v2

## Goal

Deliver a short, narrated Devpost demo that follows the earlier cut, highlights Kiro use and RSS recovery, shows live chat results and an illustrative MCP call, and leaves YouTube upload to the user.

## Completed

- Assembled `artifacts/devpost-demo/rsspresso-demo-v2.mp4` with title and thank-you cards, a Kiro workflow slide near the beginning, recovery animation, live chat footage, moving illustrative MCP CLI scene, and an AWS architecture slide immediately before the outro.
- The recovery animation is derived from `backend/src/handlers/health.ts`, uses a placeholder domain, and says no live request occurred. The AWS diagram uses official AWS icons and identifies itself as a design, not deployed infrastructure.
- The chat clip was recorded from the RSSpresso tab. Its configured maximum was 110 seconds, but the saved clip measured about 27.9 seconds. Review showed a blank chat screen before the query; assembly starts at 19.5 seconds and keeps the search and result display.
- The live results show “Added to index.” That UI label does not distinguish records already present from records added through a discovery fallback. Narration describes the displayed results and index status without claiming which feeds were newly added. No cleanup was attempted.
- The CLI is an explicitly illustrative animation. The public MCP initialize handshake was verified separately; an authenticated catalog query is not represented in the video. No token value appears.
- Generated the English voiceover locally with macOS Samantha TTS. `narration-v2.txt` is 179 words; the AIFF measures 72.46 seconds and starts after the four-second title card.
- Updated the repository draft and installed global `web-demo-video` skill with two lessons: inspect chat fallback writes despite prompt wording, and measure saved capture duration before setting trims and narration timing.
- The Note article and personal-blog-writing skill remain local and unpublished; the user wanted that skill globalized after the Note article is published.

## Checks

- Final MP4: 80.366 seconds, 1920×1080, 30 fps, H.264/AAC, under the three-minute cap.
- Final audio: mean level −16.6 dB and peak −1.9 dB; narration ends before the closing card finishes.
- Reviewed the title, Kiro/recovery/chat/CLI/AWS contact sheet, full-resolution chat results, and closing card.
- `skill-creator/scripts/quick_validate.py .skill-drafts/web-demo-video` passed.
- No application tests were run; none were requested. No YouTube upload was made.

## Next steps

- The local v2 MP4 is ready for the user's YouTube upload.
- Updated the local Note article's MCP caption to identify the CLI scene as an illustration. Publishing could not be completed: Chrome currently shows a Pashabook sign-in window and the browser provider reports no available tabs, so the Note editor cannot be verified or submitted.
- When the Note editor is available again, confirm the rendered draft, publish it under the user's earlier instruction, then globalize the blog-writing skill.
