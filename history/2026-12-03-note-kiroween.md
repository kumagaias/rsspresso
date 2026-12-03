# Kiroween note article

## Goal

Publish a concise Japanese note.com article about building RSSPresso as an RSS MCP server for Kiroween 2026, then add the public note URL to the Devpost Bonus Blog Prize field. Include the generated cover, a readable RSSPresso screen image, and an illustrative CLI animation. After publication, install a reusable Japanese technical-blog writing skill.

## Progress

- Rewrote the article around the motivation for RSSPresso, Kiroween's Resurrection theme, the Kiro workflow, a real Lambda ZIP-size issue, and measured limits. Removed unsupported productivity percentages.
- Restructured the draft for scanning: shorter paragraphs, feature and recovery lists, and a few bold takeaways. The image-intro sentence is now only: 「RSSPressoのフィード検索画面と、MCP経由で読み取り専用の検索を呼び出すデモです。」
- Researched writing guidance from GitHub Docs and Julia Evans's technical blog. The draft and skill emphasize clear wording, first-hand evidence, honest limits, and no invented personal details.
- Generated the cover without a 「非公式」 badge and with an original ghost-like character. The note draft has the cover.
- Prepared `artifacts/kiroween-note-screenshot-final.png` as a readable crop of the RSSPresso feed-search screen.
- Reused `artifacts/devpost-demo/mcp-cli-demo.mp4` and converted it to `artifacts/devpost-demo/mcp-cli-demo.gif` (960×540, 147 KB). The animation is labeled illustrative and hides the token value and authenticated results.
- Updated `artifacts/kiroween-note-article.md` with the shortened, reformatted article and image references.
- Rechecked the Kiroween submission requirements. The Bonus Blog Prize field requires a public Kiro/project article published during the submission period and explicitly tied to Kiroween; the revised opening identifies the post as the hackathon participation record. The existing `rsspresso` project is already submitted, so only the blog URL field needs updating after publication.
- Revised `.skill-drafts/personal-blog-writing/SKILL.md` using the user's explicit preferences and the cited writing sources. `quick_validate.py` reports the draft skill is valid. Install it only after the note is public.
- Reopened the note editor and confirmed it still contains the old 1,756-character draft. The attempted replacement was interrupted before it took effect. Chrome then switched to other tabs, so no further editing, image insertion, or publication has been verified.
- On the latest continuation, returned to the note tab and corrected its title to match the revised draft. The body remains the old draft. Chrome's accessible window disappeared during the body replacement attempt (`cgWindowNotFound`), and the Chrome DevTools connection is unavailable, so the body and media are still unmodified.

## Checks

- Confirmed the RSSPresso MCP tool names `search_catalog` and `get_feed_articles` before preparing the CLI GIF.
- Verified the source MP4 is 11.8 seconds at 1920×1080; the GIF is 960×540 and 147 KB.
- Checked the current AWS Lambda documentation: direct ZIP upload is limited to 50 MB; larger ZIPs can use S3.
- Read the existing personal skill in `~/.codex/skills/personal-blog-writing`; the revised draft reflects the user's newer requests and validates with `quick_validate.py`.
- Reviewed the screenshot crop and CLI demo. The demo does not show a real authenticated search result.
- No application tests were requested or run. No commit was made.

## Next steps

- Restore the Chrome note editor as an accessible foreground window, replace the body with the revised formatted draft, insert and review the screenshot and GIF, then publish.
- Verify the public note URL and enter it in the Devpost Bonus Blog Prize field.
- Install and validate the writing skill under `~/.codex/skills/personal-blog-writing` after publication.
