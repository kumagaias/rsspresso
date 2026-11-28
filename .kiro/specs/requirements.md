# Requirements: rsspresso (RSS × MCP)

**Version**: v1.0 (2026-11-29)
**Category**: Resurrection (Kiroween Hackathon)
**Submission Deadline**: 2026-12-05 07:00 JST
**Public URLs**: 
- Web: `https://rsspresso.kumagaias.com`
- API/MCP: `https://api.rsspresso.kumagaias.com`

## Purpose

RSS is convenient but dying due to challenges:
- Finding which sites have RSS feeds
- Tracking sites with broken or disappeared feeds
- Following sites without RSS

**rsspresso provides AI agents (Claude, Kiro) with MCP tools to solve these problems.**

> "An espresso for dying RSS" - Reviving RSS with AI agents

## Core Differentiation

Based on research (2026-11-29), existing RSS MCPs already provide:
- Feed fetching & parsing (many)
- Local DB storage (SQLite-based MCPs)
- Feed discovery (CheckRSS, PyPI mcp-server-rss)
- Verified feed catalogs (CheckRSS 1,600+ sites, FeedKit 444)
- Semantic search (pgvector-based MCPs)
- Public remote MCP (CheckRSS)

**rsspresso's unique features**:

| # | Feature | Differentiation |
|---|---|---|
| ① | **Resurrection** | Feed health history (healthy/stale/failing/dead/revived), auto-discovery of moved feeds, graveyard for dead feeds | 
| ② | **Owner-verified generation** | Generate RSS only after DNS ownership verification (TXT record) |
| ③ | **Shared catalog + shared fetching** | Community-grown catalog by agent submissions; one fetch shared across all subscribers |
| ④ | **Agent-optimized responses** | Token budget control, reason-why for each article, prompt injection warnings |
| ⑤ | **Public remote MCP** | No installation required, URL + API key only |

**Primary axes: ①②③. Secondary: ④⑤.**

Closest competitors: **CheckRSS** (public MCP, discovery, 1,600+ directory) and **FeedKit** (444 catalog, health command).

## Scope

### In Scope (Must)

- **F1**: Feed discovery & verification (find RSS from URL, validate, register)
- **F2**: User subscription & interest management
- **F3**: New article digest (filtered by interests, with token budget)
- **F4**: DNS ownership verification → RSS generation (owner consent required)
- **F5**: Single-page web (explanation, MCP setup, catalog browser, graveyard, demo)
- **F7**: Scheduled fetching (EventBridge → Lambda, **one fetch per feed shared by all**)
- **F9**: Feed catalog DB (topics, language, health status, searchable)
- **F10**: Resurrection (health check, diagnosis, re-discovery, graveyard)
- **F13**: Reporting & takedown (catalog abuse reporting, generated feed takedown)
- **F14**: Public remote MCP (Streamable HTTP, API key auth)

### In Scope (Should)

- **F11**: OPML import/export (migration from existing readers)
- Internet Archive lookup for F10

### In Scope (Could)

- **F6**: Semantic search (S3 Vectors + embeddings)
- **F8**: Import public OPML curations
- **F12**: Owner article publishing (verified domains can post articles)

### Out of Scope

- Full article text storage/redistribution (store only title, link, summary, date)
- Public writing/comments/anonymous posts
- Payments, full user management (email/password auth)
- stdio distribution (remote-first; use `mcp-remote` for stdio compatibility)

## User Scenarios

**S1. Discover**: User "I want to track Rust topics" → Agent calls `search_catalog`. If insufficient, web search finds candidates, `discover_feeds(url)` validates RSS, `subscribe`, optionally `submit_feed` to catalog.

**S2. Read**: User "What's new today?" → `get_digest(budget_tokens=2000)` returns unread articles matching interests (title, summary, link, source, reason-why).

**S3. Resurrect**: User "Did this blog stop updating?" → `check_feed_health` returns status, `resurrect_feed` attempts re-discovery of moved feed. If found, subscription updates to new URL. If not, buried in graveyard.

**S4. Become owner**: Blog owner calls `request_domain_verification("example.com")` to get TXT value, sets DNS, calls `verify_domain` → `create_generated_feed` to publish RSS for non-RSS site. Owners of graveyarded feeds can also resurrect this way.

**S5. Migrate (Should)**: Import existing OPML via `import_opml`, subscriptions transfer, health status list shows stale feeds.

**S6. Search (Could)**: "Where was that OCR article?" → `search("...")`.

**Agent uses web search for discovery**; rsspresso handles validation, registration, resurrection. No need for server-side search API contracts.

## MCP Tools (Draft)

Keep descriptions short to improve agent tool selection accuracy.

| Tool | Input | Function | Priority |
|---|---|---|---|
| `search_catalog` | topic, lang | Search internal catalog for healthy feeds matching topic (call before web search) | Must |
| `discover_feeds` | url | Find RSS from page (link tags, common paths, sitemap), fetch & validate | Must |
| `submit_feed` | url, topics | Register validated feed to catalog | Must |
| `subscribe` / `unsubscribe` | feed_id or url | Add/remove subscription | Must |
| `list_subscriptions` | - | List subscribed feeds with status (last fetch, health) | Must |
| `set_interests` / `get_interests` | keywords | Configure interests | Must |
| `get_digest` | since, limit, budget_tokens | Return unread articles matching interests (title, summary, link, source, reason-why, warnings), mark as read | Must |
| `read_item` | item_id | Get article details (stored fields only) | Must |
| `check_feed_health` | feed_id or url | Return status, last article date, fail count, last HTTP status | Must |
| `resurrect_feed` | feed_id or url | Attempt resurrection (see §7), return result & new URL if found | Must |
| `report_feed` | feed_id, reason | Report catalog abuse | Must |
| `request_domain_verification` | domain | Return TXT name & value for DNS ownership verification | Must |
| `verify_domain` | domain | Check DNS TXT, mark domain as verified | Must |
| `create_generated_feed` / `list_generated_feeds` | domain, rules | Create/list RSS for verified domain | Must (simple) |
| `import_opml` / `export_opml` | OPML | Import/export subscriptions | Should |
| `search` | query | Semantic search | Could |
| `publish_item` | domain, title, text, link | Add article to verified domain's feed (text only, length limit) | Could |

Returned text from external sites is **untrusted data** (§10).

## Data Design (DynamoDB Single Table)

| PK | SK | Contents |
|---|---|---|
| `USER#{id}` | `PROFILE` | apiKeyHash, createdAt, interests, dailyQuotaCounter |
| `USER#{id}` | `SUB#{feedId}` | subscribedAt, lastReadPosition |
| `FEED#{id}` | `META` | url, siteUrl, title, type (discovered/generated), topics, lang, **status** (healthy/stale/failing/dead/revived), subscriberCount, etag, lastModified, lastFetched, lastItemAt, failCount, lastHttpStatus, flags, tombstonedAt |
| `FEED#{id}` | `HEALTH#{timestamp}` | Fetch history (HTTP status, duration, new items). TTL deletion |
| `FEED#{id}` | `REVIVE#{timestamp}` | Resurrection attempts (steps, result, found URL) |
| `TOPIC#{topic}` | `FEED#{health}#{id}` | Catalog topic index (find healthy feeds by topic) |
| `STATUS#{status}` | `FEED#{time}#{id}` | Status index (graveyard list, resurrection queue) |
| `FEED#{id}` | `ITEM#{rev_time}#{hash}` | title, link, summary (≤500 chars), published, tags, flags, ttl |
| `URL#{hash}` | `FEED` | Normalized URL → feedId (prevent duplicates) |
| `DOMAIN#{d}` | `VERIFY` | token, status, expiresAt, verifiedAt, ownerUserId |
| `DOMAIN#{d}` | `RULES` | Generated feed config (target paths, fetch method) |
| `REPORT#{feedId}` | `R#{time}` | Report content (reason, count) |

- Articles auto-deleted by TTL (e.g., 60 days). Health history shorter (e.g., 14 days).
- Keep item sizes small (no full article bodies).
- **Fetching is per-feed.** One fetch serves all subscribers. No duplication in `USER#` entries.
- **Catalog exposes only public feed metadata** (URL, title, topics). User subscriptions & interests are private.

**Status definitions (tentative)**:

| Status | Condition |
|---|---|
| healthy | Recent fetch success, last article within 90 days |
| stale | Fetch succeeds but last article >90 days ago |
| failing | 3+ consecutive fetch failures |
| dead | 14+ days of failures, or persistent 404/410. Resurrection failed |
| revived | Resurrection succeeded (new URL or recovered). Returns to healthy after period |

Access patterns: subscription list, feed items (newest first), URL deduplication, topic catalog, status list (graveyard), domain verification status.

Reuse existing `rssdb` prototype (S3 storage, Atom/OPML generation) for **generated feed XML (F4) and OPML (F11)**.

## Resurrection (F10) Requirements

**Purpose**: Restore stopped/disappeared feeds when possible. If not, record and display the fact.

**Target**: Feeds with status stale/failing/dead. Limit resurrection attempts to once per day per feed, with total cap (tentative: 5 attempts).

**Procedure** (try in order):

1. Re-fetch original URL. Follow redirects (SSRF check each redirect), record new URL for permanent redirects (301/308).
2. Fetch page at feed's recorded `siteUrl`, re-discover feed from `<link rel="alternate">`.
3. Try common paths (/feed, /rss.xml, /atom.xml, /index.xml, etc.).
4. If candidate found, is valid, and deemed same feed as original (title/site match), mark as `revived`. Update subscription to new URL, notify user in next `get_digest`. Same-feed criteria: site match is **required** (tentative).
5. (Should) Search Internet Archive for clues about past feed URL or domain migration. **Get URL clues only, do not serve archived articles.** Check usage terms and rate limits.
6. If all fail, finalize as `dead`, record `tombstonedAt`. Lower rank in catalog search, do not hide completely. Add to graveyard.
7. Each graveyard entry has link: "Site owner? Verify DNS ownership and resurrect with new feed" (F4).

**Notes**:
- Resurrection involves fetching, so SSRF protection, rate limits, size caps apply same as normal fetching (§10).
- Avoid incorrect substitution (different site's feed) by verifying site match before update. Record results in `REVIVE#`.
- For demos/videos, **prepare "moved feed" and "stopped feed" on own domain**. Do not show third-party sites in graveyard.

## AWS Architecture (Free Tier Focused)

| Role | Service | Free Tier Status |
|---|---|---|
| API/MCP | **Lambda (Function URL) + CloudFront** | Lambda: 1M requests/month, 400K GB-sec always free. API Gateway avoided (no clear free quota). MCP implemented as **stateless Streamable HTTP**. Set reserved concurrency (tentative: 5) to prevent cost runaway |
| DB | **DynamoDB** | 25GB, 25 RCU, 25 WCU always free (provisioned capacity) |
| Scheduled fetch/resurrection | EventBridge Scheduler → Lambda | Free tier TBD |
| Static delivery/generated feeds | S3 + CloudFront | Free tier TBD |
| Certificates | ACM | Public certificates free |
| Semantic search (Could) | **S3 Vectors (Tokyo)** | No free tier. Pricing: $0.066/GB-month storage, ~$2.70/1M queries (Tokyo, as of 2026-06). 10K items × 1024-dim ≈ 40MB, so cost is minimal. Embedding generation (Bedrock) is separate cost |
| Operations | CloudWatch Logs, AWS Budgets | Budgets free tier TBD |

**"Free" reality**: AWS free tier structure varies by account type and signup period. Official page mentions $100 signup credit, up to $100 exploration credit, up to 6-month free trial, "Free and Paid plan". **Check your Billing dashboard for actual account status.** Set low-amount Budgets alerts.

**Public service cost limits (tentative)**: Cap total feeds, subscriptions per user, daily `discover_feeds`/`submit_feed` calls, minimum fetch interval (e.g., 1 hour).

Primary region: Tokyo (ap-northeast-1), except CloudFront certificates.

## Single-Page Web (F5)

Static site (S3 + CloudFront), no login, no PII. Catalog & graveyard fetched from public read-only API.

| Section | Content |
|---|---|
| Hero | "An espresso for dying RSS" tagline. Ghost & coffee motif |
| Setup | **API key generation button**, MCP config copy buttons (Kiro/Claude, URL: `https://api.rsspresso.kumagaias.com/mcp`), example prompts |
| Flow diagram | 4 panels: Discover → Read → Resurrect → Become Owner |
| **Catalog** | Browse/filter by topic, language, health. List shows title, topics, health, subscriber count. Demonstrates "has DB" for judges |
| **Graveyard** | List of dead feeds, resurrection success count/rate (revived). "Site owner? Verify ownership to resurrect" guidance |
| Owner guide | DNS verification steps (TXT record example) → RSS generation |
| Demo feeds | Publicly shareable demo feeds (own domain). "Moved" and "Stopped" scenarios |
| Footer | GitHub, video, Kiro guide, AI summary notice, license, privacy, **abuse/takedown contact**, `/bot` |

- Likely English-primary (judges), consider EN/JP toggle.
- Minimal animations (no flashing), ensure contrast, accessibility.
- Devpost "working URL" points here. **Catalog & graveyard browsable in browser without MCP environment.**

## Security & Reliability Requirements

| Item | Requirement |
|---|---|
| **SSRF prevention (critical)** | User-provided URLs fetched by Lambda: block private/link-local/loopback IPs (169.254.169.254 metadata, etc.). Check IP after DNS resolution, re-check after each redirect. http/https only, port restrictions, size limit, timeout. **Resurrection & generation fetches go through same gate** |
| **Prompt injection** | Feed content is untrusted external data. Strip HTML, truncate, mark as "external data" in MCP response. Flag prompt-like text (e.g., "ignore previous instructions") with `flags`. Server does not auto-execute destructive operations |
| Auth | Per-user API keys (hashed storage, revocable). Rate-limit key generation per IP. Catalog & graveyard read-only are public (no auth) |
| **Public catalog hygiene** | Catalog is public: guard against `submit_feed` abuse (phishing, inappropriate sites). Only register validated feeds, cap registration rate. Provide `report_feed` and takedown contact. Auto-hide after threshold reports, require human review (tentative) |
| Abuse prevention | Cap subscriptions, registrations, fetch calls per user. Rate-limit fetches per host. Prevent use as open proxy by requiring API key for fetch operations |
| Fetching etiquette | User-Agent with contact info (`/bot`). ETag/Last-Modified conditional fetching. Respect robots.txt & site terms. Back off on repeated failures |
| Generated feed delivery | Verified domain only, public pages only, text only. Owner can take down |
| Data retention | Store only title, link, brief summary. No full text. TTL deletion |
| Logging | No PII or API keys in logs |

## DNS Ownership Verification (F4) Requirements

1. `request_domain_verification(domain)`: Issue random token, instruct to set `_rsspresso-verify.<domain>` TXT to `rsspresso-verify=<token>`. Token expires (e.g., 48 hours) (tentative).
2. `verify_domain(domain)`: Query DNS TXT, verify token match, mark as verified. Use app resolver or DoH.
3. Verified domains only: `create_generated_feed` generates RSS from **public pages of that domain only**. Use sitemap update dates, page title/`og:description`, article link patterns. Do not follow redirects outside scope domain.
4. Re-verify periodically (e.g., every 30 days). Stop delivery if TXT disappears.
5. Limitations: DNS TXT proves "can operate this domain's DNS", not necessarily copyright ownership of all site content (hosting, collaborations). Disclose in UI & terms. Subdomain policy (tentative: verified host only, parent does not cover children).
6. Provide takedown contact.
7. (Could) `publish_item`: Verified domain owners can add articles via agent. Text only, length limit, links must be verified domain.

## Legal & Terms Review Items

| Item | Content | Action |
|---|---|---|
| Copyright | Article title, summary, body handling. Summarizing & redistributing others' articles | Store only title, link, brief summary. Always attribute source & link. No full text |
| Site terms & robots.txt | RSS may be public, but reuse terms vary by site. Some limit to personal/non-commercial | Follow fetch etiquette. Do not register prohibited sites. Check curation list terms |
| Public catalog | Publishing feed URLs, titles, topics | Metadata only. Provide report & takedown |
| Generated feeds (F4) | Owner-requested sites only. Do not generate for others' sites | §10 & §11 protections. Provide takedown contact |
| Internet Archive (F10 Should) | Usage terms, rate limits, automated access allowed | Verify terms before use. URL clues only, no archived articles |
| PII | User identification by API key only. No email collection | Minimize data collection, disclose in privacy policy |
| AI-generated disclosure | Summaries are AI-generated | Label as "AI summary" in UI & feeds |
| **Name** | **"rssPresso" RSS reader (Flutter, GitHub: iakmds/rsspresso) already exists** (different product, not MCP). Also "Feedpresso" (Chrome ext), "mcpresso" (PyPI) | Check GitHub repo name, npm, PyPI collisions. Describe as "rsspresso (MCP server)" to avoid confusion with existing reader |
| Kiroween terms | External AI/third-party API handling, eligibility, one prize per project | Read full Rules tab |
| Video | Do not show third-party trademarks/copyrighted material | Use own demo feeds on own domain only |

Not legal advice. Consult professionals before public operation.

## Novelty & Risks

| Item | Content |
|---|---|
| Competition | 20+ RSS MCPs (Appendix B of requirements doc). Read/save/discover/semantic-search/remote features already exist |
| Differentiation | ①Resurrection (health history, re-discovery, graveyard), ②Owner-verified generation (DNS check), ③Shared catalog + shared fetching |
| Closest competitors | **CheckRSS** (public remote MCP, discovery, 1,600+ directory) & **FeedKit** (444 catalog, health command). "Discovery, catalog, health check" alone insufficient for differentiation; **resurrection, verified generation, sharing, Japanese focus** provide edge |
| Not researched | MissionSquad/mcp-rss, CData RSS MCP, Reddit posts (couldn't access), full mcp.so/Smithery registry scan. **"Not found" ≠ "does not exist"** |
| Technical risks | ①Resurrection accuracy (incorrect feed substitution) → require site match. ②Non-RSS site generation accuracy → keep simple version. ③Lambda stateless MCP + CloudFront auth headers → verify connectivity by 11/30 |
| Operational risks | Public service: catalog abuse, key spam, cost runaway. Mitigate with caps, reporting, reserved concurrency (§8, §10) |
| Name risk | Same-name RSS reader exists (§12) |
| Cost | S3 Vectors & Bedrock have no free tier. Manage with caps & Budgets |
| Timeline | 6 days. F6 (search), F8 (curation), F12 (publishing), F11 may be cut. **F10 (resurrection) must not be cut** |

## Kiroween Submission Checklist

- [ ] Deadline met (JST 2026-12-05 07:00; **submit by 12-04 evening**)
- [ ] New project (no work before 10/30; `rssdb` prototype created today, verify new code)
- [ ] Public GitHub repo, LICENSE
- [ ] `.kiro` folder at repo root (not in `.gitignore`)
- [ ] Working URL (`https://rsspresso.kumagaias.com`)
- [ ] Public YouTube video ≤3 min (no third-party IP/trademarks)
- [ ] Kiro usage guide (specs, steering, hooks, MCP)
- [ ] Category: Resurrection
- [ ] Blog, social (#KiroweenHackathon26) for prize consideration
- [ ] Kiro credit application deadline (third-party site says 12/1)
- [ ] Eligibility (location, age)
- [ ] Before going public: AWS Budgets alerts & reserved concurrency configured

## Schedule

| Date | Work | Cut Line |
|---|---|---|
| 11/29 | Finalize requirements, verify Rules, **add DNS & ACM to `kumagaias-com-infra`**, DynamoDB design/create, SSRF-protected fetch (F1) minimal version | |
| 11/30 | MCP server skeleton (Lambda stateless Streamable HTTP) & connectivity test, API keys (F14), subscribe/digest (F2, F3), scheduled fetch (F7), catalog (F9) | If connectivity fails, consider API Gateway fallback |
| 12/1 | Health & **resurrection (F10)**, DNS verification (F4), verify Kiro credit deadline | F4 simplified (sitemap only). F10 Internet Archive cut |
| 12/2 | Single-page web (F5: catalog, graveyard), demo feeds (moved/stopped scenarios), deploy, `/bot` page, reporting (F13) | Cut F6. F11/F12 only if capacity remains |
| 12/3 | Video, write-up, README, blog, social | |
| 12/4 | Buffer day. Submit by evening | |

## Acceptance Criteria

1. `discover_feeds` on any RSS-enabled site URL finds, validates, and registers RSS.
2. With interests set, `get_digest` returns unread articles matching interests, with reason-why, respecting `budget_tokens`. Articles marked read.
3. **Same feed subscribed by 2 users fetched only once** (verify in logs).
4. **Demo moved feed** (old URL 404, site has new feed) → `resurrect_feed` finds new URL, status becomes `revived`, subscription updates. **Demo stopped feed** becomes `dead`, appears in graveyard.
5. Non-RSS site: set DNS TXT → verification passes → generated RSS subscribable in RSS reader. No TXT → rejected.
6. Internal IP URLs (e.g., 169.254.169.254, localhost) rejected by `discover_feeds` & `resurrect_feed` (test verify). Redirect to internal IP also rejected.
7. External article containing "ignore previous instructions..." is handled as external data, flagged, no server-side side effects.
8. `https://rsspresso.kumagaias.com` opens in browser, catalog & graveyard browsable without key. `https://api.rsspresso.kumagaias.com/mcp` accepts MCP client (Kiro or Claude) with key, tools callable.
9. Feed receiving threshold number of reports auto-hidden from catalog.
10. Runs within free tier, Budgets alerts & concurrency limits configured.
11. §14 checklist satisfied.

## Items to Verify (Priority Order)

1. Kiroween Rules tab full text (external AI/APIs, eligibility, one prize/project, novelty requirements)
2. Kiro credit application deadline (12/1 claim truth)
3. Lambda stateless Streamable HTTP MCP + CloudFront auth headers, Kiro MCP config (URL, header) syntax
4. Own AWS account free tier type & remaining (check Billing), DynamoDB on-demand handling
5. `kumagaias-com-infra` structure (IaC type, hosted zone, existing certs) & verify `api.rsspresso.kumagaias.com` spelling
6. Name collisions (GitHub repo, npm, PyPI, domains, trademarks)
7. EventBridge Scheduler, CloudFront, ACM, Budgets free tier coverage
8. Internet Archive usage terms (F10 Should)
9. Unresearched existing MCPs (MissionSquad/mcp-rss, CData, Reddit posts, registries)
10. DNS verification implementation (Lambda DNS queries)
11. Bedrock Tokyo model availability, Japanese embedding quality & pricing (if building F6)
12. Feed/curation list usage terms, copyright handling
