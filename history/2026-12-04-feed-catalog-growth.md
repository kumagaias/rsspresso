# Feed catalog growth toward 5,000

## Goal

Assess whether the Codex chat can directly help grow the RSSPresso feed catalog toward 5,000 entries without using a local bulk-import script.

## Progress

- Confirmed the repository exposes a public, rate-limited `POST /v1/feeds` route that validates a feed before adding it. The MCP `submit_feed` tool requires an authenticated token; the RSSPresso MCP is not connected to this Codex session.
- The chat page can automatically save validated discoveries through its backend, up to six feed results per response. That is a product workflow, not a direct Codex-to-catalog connection.
- `backend/data/feed-candidates.txt` contains 27,685 distinct HTTP(S) URLs across 27,529 hosts after normalizing away `www.`; 156 hosts have multiple candidate URLs. The project docs attribute this candidate source to an Internet-feeds dataset under CC BY 4.0, while clarifying that this does not grant rights to reuse publisher articles.
- Read the public count API: 2,980 catalog entries across all statuses, 2,869 active. The 5,000 target is 2,020 more entries total, or 2,131 more active entries if the target is active-only.
- The public `POST /v1/feeds` route permits 10 submissions per source IP per hour and a global limit of 1,000 per hour. The current Codex session can read the public count API, but has no RSSPresso MCP connection; browser DevTools is unavailable.
- Rechecked the public MCP endpoint after the user's “反映済です” message: unauthenticated `tools/list` still returns 401 without a `WWW-Authenticate` challenge, so this Codex session still cannot connect through MCP.
- Uncommitted MCP OAuth source changes are present in the shared worktree. The source comment says they are not yet wired to production, and an unauthenticated production `tools/list` request returned 401 without an OAuth challenge. Do not alter those in-progress changes.
- Directly submitted nine official feeds through the public API: NOAA, NIST, SEC, NASA Science, Japan FSA, e-Gov public comments, Japan MOF, Tokyo Climate Center, and National Diet Library Current Awareness. Catalog searches confirmed all nine are active. A JPL feed URL failed RSS validation and was not added.
- After the count cache expired, the aggregate read returned 3,001 total and 2,881 active. This confirms all nine direct additions are reflected in the count; the attempted JPL URL was rejected and is absent.
- Rechecked the catalog: 3,001 total and 2,881 active. Prepared and then submitted 11 additional official feeds through the public API: JPCERT/CC; RIKEN press releases, news, and events; JAXA press releases and updates; Kobe University news and events; University of Tokyo utelecon notices; Japan MOF news; and the Green Finance Portal. Each POST returned HTTP 201 with `existing:false`; targeted public catalog searches confirmed all 11 are active. Kyoto University RRI's official feed URL returned HTTP 500 and was excluded.
- 2026-12-05 JST direct additions: validated ten official RSS sources (Python Insider; Cloudflare API-tag posts; W3C news, blog, and press releases; CDC Emerging Infectious Diseases ahead-of-print and upcoming; USGS Project Alert, river flooding, and drought). Each POST returned HTTP 201 with `existing:false`; topic-filtered public catalog reads confirmed all ten are active.
- Next 2026-12-05 JST batch: made ten public API POST attempts. Nine new feeds returned `existing:false` and were confirmed active: Japan Digital Agency, METI, MOFA travel-safety updates, USGS M2.5+ past-day earthquakes, NASA news releases, technology, Artemis, Image of the Day, and ISS. The NASA all-content feed returned `existing:true` and is not counted as a new active feed. Public count rose from 3,954 active / 4,074 total to 3,963 / 4,083, matching the nine additions. Eurostat endpoints were excluded because local TLS verification failed; JPL was excluded because its certificate chain could not be verified.
- Rechecked the Green Finance Portal URL separately after the preceding batch; it is active.
- A review-only audit found a credential-like fixed default assigned to `API_KEY` in `scripts/seed-catalog.sh`. Its value was not repeated, and the script was not run. Do not use it for catalog writes until reviewed safely.

## Decisions and constraints

- Candidate volume is sufficient for a 5,000-entry target in principle, but the number of recent, valid, non-duplicate feeds remains unknown. Latest public count on 2026-12-05 JST is 4,083 total and 3,963 active, leaving 917 to 5,000 total or 1,037 to 5,000 active. Assume active count is the goal because that is the catalog's displayed metric.
- Any direct Codex workflow still needs a supported persistence boundary such as the public feed endpoint or a connected MCP tool. Do not bypass feed validation or write to DynamoDB directly. At the public endpoint's per-IP limit of 10 submissions per hour, this many direct additions would require about 92 hours to reach 5,000 total or 104 hours to reach 5,000 active, assuming each request creates one unique active feed.
- Preserve the existing uncommitted worktree changes. Thirty-nine unique feeds have now been added directly through the public API in this goal thread (nine in the first batch, eleven in the second, ten in the third, and nine in the latest batch); all 39 are confirmed active. No application source was changed for this goal.

## Next steps

- Clarification about 5,000 total versus active is still outstanding; continue using the active metric unless the user corrects it.
- After the source-IP hourly rate limit resets, prepare another small batch of official, current, parseable, non-duplicate feeds and submit them individually through the public API. Do not bypass the limit.
- Continue with official RSS sources whose sites invite reader subscriptions; avoid sources whose terms prohibit redistribution. Keep article summary caching disabled unless an explicit reuse policy permits it.
- Safely review the hard-coded API-key-like default separately before any use of that script.
- Re-read the active and total counts after additions and keep the remaining feed candidates for later hourly windows.
