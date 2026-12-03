# RSSpresso Kiroween demo regeneration

## Goal

Finish a narrated RSSpresso demo under the Kiroween limit, with a Kiro workflow card after the title, an AWS design card before the closing card, real chat/MCP evidence, and no YouTube upload.

## Progress

- Updated the installed global `web-demo-video` skill and its repository draft. New guidance says to inspect live chat side effects before sending prompts and never use another capture path to bypass an OS or organization block.
- Captured a 70-second RSSpresso tab recording at `/private/tmp/rsspresso-web-demo/capture-chat-results.webm`. It contains live chat results and the MCP section, but most frames are static; inspect and trim before use.
- The live chat returned six feed cards labeled `Added to index`. The public SRE catalog still reports 12 entries. Since the UI label does not distinguish existing records from new ones, do not claim that any feed was newly added or attempt cleanup without reviewing exact records.
- The public RSSpresso MCP `initialize` handshake was previously verified without credentials. An authenticated `search_catalog` call has not been run.
- Prepared executable `artifacts/devpost-demo/run-mcp-demo.sh` for a one-shot, read-only Codex MCP search. It passes only the environment-variable name, uses an ephemeral config override, and prints result titles/URLs only. Its CLI flag order now matches the installed Codex CLI help.
- The Terminal app is blocked by organization policy in computer use. Do not capture or access it through the browser recorder or another UI. The user can run the script locally and share only its non-secret output.
- Kiroween 2026's official rules require a public YouTube demo under three minutes; upload remains the user's task. AWS's official Architecture Icons page permits customers and partners to use its assets to create architecture diagrams.

## Checks

- `zsh -n artifacts/devpost-demo/run-mcp-demo.sh` passed.
- The installed `codex --ask-for-approval never exec ... --help` accepted the script's MCP config override shape without making a server call.
- Read-only catalog lookup returned 12 SRE entries.
- Existing title, Kiro, AWS, and closing cards remain in the repository. The existing MP4 is the prior cut, not the refreshed video.

## Next steps

- Await the user's local `run-mcp-demo.sh` result or their choice to use setup-only footage.
- Capture a clean, short Codex MCP configuration screen and a focused website sequence without attempting further live chat discovery.
- Rebuild the English narration against final clip timings, assemble to less than 180 seconds, and review representative frames/audio before delivery.
- Keep YouTube upload with the user.
