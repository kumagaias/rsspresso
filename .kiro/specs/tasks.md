# Tasks: rsspresso

**Version**: v1.0 (2026-11-29)
**Timeline**: 2026-11-29 to 2026-12-04 (6 days)
**Submission Deadline**: 2026-12-05 07:00 JST

## Task List

### Phase 1: Foundation (Day 1 - 2026-11-29)

- [ ] **T1.1**: Project setup
  - [ ] Initialize Git repository
  - [ ] Create `.tool-versions` with mise (Node.js LTS, Terraform latest)
  - [ ] Create Makefile with standard commands
  - [ ] Set up project structure (backend/, frontend/, infra/, docs/)
  - [ ] Add LICENSE (MIT)
  - [ ] Create `.gitignore`

- [ ] **T1.2**: Infrastructure foundation
  - [ ] Check `kumagaias-com-infra` structure
  - [ ] Add Route53 records for `rsspresso.kumagaias.com` and `api.rsspresso.kumagaias.com`
  - [ ] Request ACM certificate (us-east-1) with both domains
  - [ ] Wait for DNS validation
  - [ ] Create Terraform modules structure

- [ ] **T1.3**: DynamoDB setup
  - [ ] Define table schema in Terraform
  - [ ] Create GSI2 (topic index)
  - [ ] Create GSI3 (status index)
  - [ ] Enable TTL
  - [ ] Apply Terraform for DynamoDB only
  - [ ] Test table creation

- [ ] **T1.4**: SSRF protection library
  - [ ] Implement IP range checker
  - [ ] Implement DNS resolver with IP validation
  - [ ] Implement redirect handler with re-validation
  - [ ] Add protocol/port restrictions
  - [ ] Add size limits and timeouts
  - [ ] Write unit tests
  - [ ] Test against known SSRF vectors (169.254.169.254, localhost, etc.)

- [ ] **T1.5**: Feed fetching core (F1 minimal)
  - [ ] Implement safe HTTP fetch with SSRF protection
  - [ ] Implement feed parser (RSS 2.0, Atom, RSS 1.0)
  - [ ] Implement feed validator
  - [ ] Implement URL normalization
  - [ ] Implement conditional fetching (ETag, Last-Modified)
  - [ ] Write unit tests
  - [ ] Manual test with real RSS feeds

**Day 1 Checkpoint**: SSRF-protected fetch working, DynamoDB created, ACM certificate validated

---

### Phase 2: MCP Server & Core Features (Day 2 - 2026-11-30)

- [ ] **T2.1**: Lambda setup
  - [ ] Create TypeScript project structure
  - [ ] Install dependencies (@modelcontextprotocol/sdk, aws-sdk, etc.)
  - [ ] Configure build (esbuild or tsc)
  - [ ] Create Lambda handler skeleton
  - [ ] Set up local testing (SAM or LocalStack)

- [ ] **T2.2**: MCP implementation
  - [ ] Implement Streamable HTTP transport
  - [ ] Test MCP protocol locally
  - [ ] Deploy Lambda Function URL
  - [ ] Test Lambda directly (curl)
  - [ ] If Streamable HTTP fails: prepare API Gateway fallback

- [ ] **T2.3**: API key authentication (F14)
  - [ ] Implement `/v1/keys` POST endpoint
  - [ ] Generate UUID keys
  - [ ] Hash with bcrypt, store in DynamoDB
  - [ ] Implement rate limiting by IP (DynamoDB or Lambda ephemeral cache)
  - [ ] Implement auth middleware for MCP endpoint
  - [ ] Test key generation and validation

- [ ] **T2.4**: Feed discovery tools (F1)
  - [ ] Implement `discover_feeds` tool
    - [ ] Check `<link rel="alternate">`
    - [ ] Try common paths (/feed, /rss.xml, /atom.xml)
    - [ ] Parse sitemap for feed links
    - [ ] Validate each candidate
    - [ ] Return list of valid feeds
  - [ ] Implement `submit_feed` tool
    - [ ] Validate feed URL
    - [ ] Check for duplicates (URL hash)
    - [ ] Extract topics (simple keyword extraction from title/description)
    - [ ] Detect language (heuristic or library)
    - [ ] Store in DynamoDB (FEED# and TOPIC# entries)
    - [ ] Enforce daily quota
  - [ ] Write tests
  - [ ] Test with real sites

- [ ] **T2.5**: Subscription management (F2)
  - [ ] Implement `subscribe` tool
    - [ ] Validate feed exists
    - [ ] Create USER#/SUB# entry
    - [ ] Increment subscriberCount on FEED#
  - [ ] Implement `unsubscribe` tool
    - [ ] Delete USER#/SUB# entry
    - [ ] Decrement subscriberCount
  - [ ] Implement `list_subscriptions` tool
    - [ ] Query USER#/SUB# entries
    - [ ] Fetch feed metadata
    - [ ] Return list with health status
  - [ ] Write tests

- [ ] **T2.6**: Interest management (F2)
  - [ ] Implement `set_interests` tool
    - [ ] Update USER#/PROFILE interests field
  - [ ] Implement `get_interests` tool
    - [ ] Return current interests
  - [ ] Write tests

- [ ] **T2.7**: Digest generation (F3)
  - [ ] Implement `get_digest` tool
    - [ ] Query unread items from subscribed feeds
    - [ ] Calculate relevance scores
    - [ ] Sort by score
    - [ ] Fit within token budget
    - [ ] Generate reason-why for each article
    - [ ] Mark items as read (update lastReadPosition)
    - [ ] Return formatted digest
  - [ ] Implement token estimation function
  - [ ] Implement interest matching algorithm
  - [ ] Write tests
  - [ ] Test with various budget_tokens values

**Day 2 Checkpoint**: MCP server deployed, tools callable from Kiro, subscriptions working

---

### Phase 3: Catalog & Scheduled Fetching (Day 2 Evening - 2026-11-30)

- [ ] **T3.1**: Catalog API (F9)
  - [ ] Implement `/v1/catalog` GET endpoint
    - [ ] Query by topic (GSI2)
    - [ ] Filter by language
    - [ ] Hide reported feeds (threshold check)
    - [ ] Sort by health score
    - [ ] Pagination
    - [ ] Return JSON
  - [ ] Implement `search_catalog` MCP tool (wraps API)
  - [ ] Add CloudFront caching (5 min)
  - [ ] Write tests
  - [ ] Test API directly

- [ ] **T3.2**: Scheduled feed fetching (F7)
  - [ ] Implement fetch scheduler Lambda
    - [ ] Query feeds due for refresh
    - [ ] Group by domain
    - [ ] Fetch with rate limiting
    - [ ] Parse and store items
    - [ ] Update feed metadata (lastFetched, lastItemAt, status)
    - [ ] Record health history
    - [ ] Handle errors (increment failCount, update status)
  - [ ] Create EventBridge schedule (hourly)
  - [ ] Deploy and test manually
  - [ ] Verify shared fetching (one fetch per feed)

- [ ] **T3.3**: Health status calculation (F10 partial)
  - [ ] Implement status determination logic
    - [ ] healthy: success + lastItemAt < 90 days
    - [ ] stale: success + lastItemAt > 90 days
    - [ ] failing: 3+ consecutive failures
    - [ ] dead: 14+ days failures or persistent 404/410
  - [ ] Update status after each fetch
  - [ ] Update status indexes (GSI3)
  - [ ] Write tests

- [ ] **T3.4**: Health check tool (F10)
  - [ ] Implement `check_feed_health` tool
    - [ ] Fetch feed metadata
    - [ ] Return status, lastItemAt, failCount, lastHttpStatus
  - [ ] Write tests

**Day 2 Evening Checkpoint**: Catalog browsable, scheduled fetching working, health status accurate

---

### Phase 4: Resurrection (Day 3 - 2026-12-01)

- [ ] **T4.1**: Resurrection core (F10)
  - [ ] Implement `resurrect_feed` tool
    - [ ] Check resurrection attempt cap (5 max)
    - [ ] Method 1: Re-fetch original URL, follow redirects
    - [ ] Method 2: Check siteUrl for new feed link
    - [ ] Method 3: Try common paths on site domain
    - [ ] Verify same-feed criteria (site match + title similarity)
    - [ ] Record resurrection attempt (REVIVE#)
    - [ ] Update feed status (revived or dead)
    - [ ] Update subscriptions to new URL if successful
    - [ ] Return result
  - [ ] Implement string similarity function (Levenshtein or fuzzy match)
  - [ ] Write tests
  - [ ] Test with demo feeds

- [ ] **T4.2**: Demo feeds for resurrection
  - [ ] Create demo site on own domain
    - [ ] "moved-feed": Old URL 404, site has new feed link
    - [ ] "stopped-feed": Old feed exists but no new items for 180 days
  - [ ] Deploy demo feeds to S3
  - [ ] Add DNS records
  - [ ] Test resurrection manually

- [ ] **T4.3**: Graveyard API (F10)
  - [ ] Implement `/v1/graveyard` GET endpoint
    - [ ] Query STATUS#dead (GSI3)
    - [ ] Count STATUS#revived
    - [ ] Calculate resurrection rate
    - [ ] Return JSON
  - [ ] Add CloudFront caching (10 min)
  - [ ] Write tests

- [ ] **T4.4**: Scheduled resurrection (F10)
  - [ ] Implement resurrection scheduler Lambda
    - [ ] Query feeds with status=failing or stale
    - [ ] Attempt resurrection for each
    - [ ] Respect daily cap per feed
  - [ ] Create EventBridge schedule (daily)
  - [ ] Deploy and test

**Day 3 Checkpoint**: Resurrection working, demo feeds created, graveyard populated

---

### Phase 5: DNS Verification & Generated Feeds (Day 3 Evening - 2026-12-01)

- [ ] **T5.1**: DNS verification (F4)
  - [ ] Implement `request_domain_verification` tool
    - [ ] Generate secure token
    - [ ] Store in DynamoDB (DOMAIN#/VERIFY)
    - [ ] Set expiration (48 hours)
    - [ ] Return TXT name and value
  - [ ] Implement `verify_domain` tool
    - [ ] Query DynamoDB for token
    - [ ] Check expiration
    - [ ] Resolve DNS TXT record
    - [ ] Verify token match
    - [ ] Update status to verified
  - [ ] Write tests (mocked DNS)

- [ ] **T5.2**: Generated feed creation (F4 simple)
  - [ ] Implement `create_generated_feed` tool
    - [ ] Verify domain ownership
    - [ ] Store generation rules (DOMAIN#/RULES)
    - [ ] Create FEED# entry
    - [ ] Return feed URL
  - [ ] Implement `list_generated_feeds` tool
  - [ ] Write tests

- [ ] **T5.3**: Feed generation scheduler (F4)
  - [ ] Implement generation Lambda
    - [ ] Query DOMAIN#/RULES entries
    - [ ] Fetch sitemap
    - [ ] Extract recent pages
    - [ ] Scrape title, summary, link
    - [ ] Store as FEED#/ITEM#
    - [ ] Generate Atom XML
    - [ ] Upload to S3
  - [ ] Create EventBridge schedule (hourly)
  - [ ] Deploy and test

- [ ] **T5.4**: Re-verification scheduler (F4)
  - [ ] Implement re-verification Lambda
    - [ ] Query verified domains (30+ days old)
    - [ ] Re-check DNS TXT
    - [ ] Update status or disable feed
  - [ ] Create EventBridge schedule (daily)
  - [ ] Deploy

**Day 3 Evening Checkpoint**: DNS verification working, generated feeds created

---

### Phase 6: Frontend (Day 4 - 2026-12-02)

- [ ] **T6.1**: HTML structure
  - [ ] Create `index.html`
    - [ ] Header with logo and nav
    - [ ] Hero section
    - [ ] Setup section with key generation
    - [ ] Flow diagram (4 panels)
    - [ ] Catalog section
    - [ ] Graveyard section
    - [ ] Owner guide section
    - [ ] Footer with links
  - [ ] Create `/bot.html` (crawler info)
  - [ ] Add i18n structure (data-i18n attributes)

- [ ] **T6.2**: CSS styling
  - [ ] Define color scheme (bright, coffee, RSS)
  - [ ] Create responsive layout (mobile-first)
  - [ ] Style feed cards (health status colors)
  - [ ] Create ghost + coffee icon (SVG)
  - [ ] Add accessibility features (high contrast, reduced motion)
  - [ ] Test on mobile, tablet, desktop

- [ ] **T6.3**: JavaScript functionality
  - [ ] Implement key generation
    - [ ] Call `/v1/keys` API
    - [ ] Display key (one-time only)
    - [ ] Save to localStorage
    - [ ] Update Kiro config template
  - [ ] Implement catalog browser
    - [ ] Fetch from `/v1/catalog`
    - [ ] Render feed cards
    - [ ] Add topic/language filters
    - [ ] Add pagination
  - [ ] Implement graveyard viewer
    - [ ] Fetch from `/v1/graveyard`
    - [ ] Render stats (dead, revived, rate)
    - [ ] Render feed cards
  - [ ] Implement language toggle (EN/JP)
  - [ ] Add i18n strings (JSON file)

- [ ] **T6.4**: S3 static site setup
  - [ ] Create S3 bucket (Terraform)
  - [ ] Configure bucket policy for CloudFront OAC
  - [ ] Upload HTML/CSS/JS/assets
  - [ ] Test S3 URL directly

- [ ] **T6.5**: CloudFront distribution
  - [ ] Create CloudFront distribution (Terraform)
    - [ ] Origin: S3 (static)
    - [ ] Origin: Lambda Function URL (API)
    - [ ] Default behavior → S3
    - [ ] `/mcp` behavior → Lambda
    - [ ] `/v1/*` behavior → Lambda
    - [ ] Viewer certificate with ACM cert
    - [ ] Aliases for both domains
  - [ ] Deploy and wait for distribution
  - [ ] Test both domains

**Day 4 Checkpoint**: Website live, catalog browsable, MCP setup works

---

### Phase 7: Reporting & Polish (Day 4 Evening - 2026-12-02)

- [ ] **T7.1**: Reporting (F13)
  - [ ] Implement `report_feed` tool
    - [ ] Create REPORT# entry
    - [ ] Check report count
    - [ ] Auto-hide if threshold reached (5 reports)
  - [ ] Implement `/v1/report` POST endpoint (optional web form)
  - [ ] Add abuse email to footer
  - [ ] Write tests

- [ ] **T7.2**: Prompt injection detection (F3)
  - [ ] Implement detection function
    - [ ] Check for injection patterns
    - [ ] Flag suspicious items
  - [ ] Add flags to digest responses
  - [ ] Add warning messages
  - [ ] Write tests

- [ ] **T7.3**: Rate limiting
  - [ ] Implement IP-based rate limiting (key generation)
  - [ ] Implement user-based quotas (discover, submit, digest)
  - [ ] Add daily quota reset
  - [ ] Return clear error messages
  - [ ] Write tests

- [ ] **T7.4**: CloudWatch setup
  - [ ] Add structured logging to Lambda
  - [ ] Create log groups
  - [ ] Create alarms (errors, throttles)
  - [ ] Create custom metrics (resurrection rate, etc.)
  - [ ] Set up Budgets alert (Terraform)

- [ ] **T7.5**: Documentation
  - [ ] Write README.md
    - [ ] Project description
    - [ ] Architecture diagram
    - [ ] Setup instructions
    - [ ] Kiro usage guide
    - [ ] Development guide
    - [ ] Deployment guide
    - [ ] License
  - [ ] Write ARCHITECTURE.md (detailed design)
  - [ ] Write API.md (endpoint documentation)
  - [ ] Update `/bot.html` with contact info

**Day 4 Evening Checkpoint**: All Must features complete, monitoring set up

---

### Phase 8: Testing & Deployment (Day 5 - 2026-12-03)

- [ ] **T8.1**: Integration testing
  - [ ] Test full MCP flow (Kiro → Lambda → DynamoDB)
  - [ ] Test all tools with real data
  - [ ] Test resurrection with demo feeds
  - [ ] Test DNS verification end-to-end
  - [ ] Test generated feed creation
  - [ ] Test catalog API
  - [ ] Test graveyard API

- [ ] **T8.2**: Security testing
  - [ ] Test SSRF protection (169.254.169.254, localhost, private IPs)
  - [ ] Test redirect to internal IP
  - [ ] Test prompt injection detection
  - [ ] Test rate limiting (key generation)
  - [ ] Test auth bypass attempts
  - [ ] Review logs for leaked secrets

- [ ] **T8.3**: E2E testing
  - [ ] User flow 1: Discover → Subscribe → Read
  - [ ] User flow 2: Check health → Resurrect
  - [ ] User flow 3: Verify domain → Create feed
  - [ ] User flow 4: Browse catalog → Subscribe
  - [ ] User flow 5: Report abuse

- [ ] **T8.4**: Load testing
  - [ ] Test 100 concurrent digest requests
  - [ ] Test 1000 feeds fetch cycle
  - [ ] Test catalog API under load
  - [ ] Verify caching works
  - [ ] Check Lambda concurrency limits

- [ ] **T8.5**: Final deployment
  - [ ] Run all tests (make test)
  - [ ] Deploy all Terraform resources
  - [ ] Verify website loads
  - [ ] Verify MCP connects from Kiro
  - [ ] Verify scheduled tasks trigger
  - [ ] Check CloudWatch metrics
  - [ ] Verify Budgets alert configured

**Day 5 Checkpoint**: All features tested, production deployment complete

---

### Phase 9: Content Creation (Day 5 Evening - 2026-12-03)

- [ ] **T9.1**: Demo video
  - [ ] Script video (3 minutes max)
    - [ ] 0:00-0:30 - Problem statement (RSS dying)
    - [ ] 0:30-1:00 - Solution overview (MCP + resurrection)
    - [ ] 1:00-1:30 - Demo: Discover feeds
    - [ ] 1:30-2:00 - Demo: Resurrection (show graveyard)
    - [ ] 2:00-2:30 - Demo: DNS verification & generation
    - [ ] 2:30-3:00 - Catalog browsing + call to action
  - [ ] Record screen capture
  - [ ] Record voiceover (or use text overlay)
  - [ ] Edit video
  - [ ] Add captions
  - [ ] Upload to YouTube (public, unlisted OK)
  - [ ] Verify no third-party IP shown

- [ ] **T9.2**: Blog post
  - [ ] Write article (800-1200 words)
    - [ ] Hook: RSS is dying
    - [ ] Problem: Discovery, staleness, no AI integration
    - [ ] Solution: rsspresso features
    - [ ] How it works (architecture)
    - [ ] Kiro usage guide
    - [ ] Resurrection demo
    - [ ] Catalog showcase
    - [ ] Call to action (try it, contribute)
  - [ ] Add screenshots
  - [ ] Add video embed
  - [ ] Publish to blog
  - [ ] Share on social (#KiroweenHackathon26)

- [ ] **T9.3**: Submission write-up
  - [ ] Devpost project description
  - [ ] Add screenshots
  - [ ] Add video link
  - [ ] Add GitHub link
  - [ ] Add live demo link
  - [ ] Explain Kiro usage (spec, steering, MCP)
  - [ ] Explain novelty (resurrection, ownership verification)
  - [ ] Explain technical challenges (SSRF, MCP on Lambda)

**Day 5 Evening Checkpoint**: Video, blog, and write-up complete

---

### Phase 10: Submission & Buffer (Day 6 - 2026-12-04)

- [ ] **T10.1**: Pre-submission checklist
  - [ ] Verify `.kiro` folder in repo root (not in .gitignore)
  - [ ] Verify LICENSE file
  - [ ] Verify README.md complete
  - [ ] Verify website live (`https://rsspresso.kumagaias.com`)
  - [ ] Verify MCP connectable from Kiro
  - [ ] Verify video public on YouTube
  - [ ] Verify GitHub repo public
  - [ ] Verify Budgets alert configured
  - [ ] Verify reserved concurrency set (5)
  - [ ] Verify no hardcoded secrets in code

- [ ] **T10.2**: Kiroween submission
  - [ ] Read Kiroween Rules tab (full text)
  - [ ] Verify eligibility (age, location)
  - [ ] Check Kiro credit application deadline (12/1 claim?)
  - [ ] Submit Devpost project
  - [ ] Add GitHub repo
  - [ ] Add video link
  - [ ] Add live demo URL
  - [ ] Select category: Resurrection
  - [ ] Submit before deadline (12/4 evening JST)

- [ ] **T10.3**: Social promotion
  - [ ] Tweet with #KiroweenHackathon26
  - [ ] LinkedIn post
  - [ ] Reddit (r/programming, r/rss)
  - [ ] Hacker News (Show HN)
  - [ ] Dev.to article

- [ ] **T10.4**: Buffer tasks (if time remains)
  - [ ] Implement OPML import/export (F11 Should)
    - [ ] `import_opml` tool
    - [ ] `export_opml` tool
    - [ ] Parse OPML XML
    - [ ] Create subscriptions
    - [ ] Return health status list
  - [ ] Implement semantic search (F6 Could)
    - [ ] Set up S3 Vectors
    - [ ] Generate embeddings (Bedrock)
    - [ ] Store in S3 Vectors
    - [ ] Implement `search` tool
  - [ ] Implement article publishing (F12 Could)
    - [ ] `publish_item` tool
    - [ ] Verify domain ownership
    - [ ] Validate link domain
    - [ ] Store as FEED#/ITEM#
  - [ ] Internet Archive lookup (F10 Should)
    - [ ] Check Archive.org terms
    - [ ] Implement Wayback Machine API client
    - [ ] Add as Method 4 in resurrection
  - [ ] Add more demo feeds
  - [ ] Improve frontend design
  - [ ] Add more i18n languages
  - [ ] Write more tests (increase coverage)

**Day 6 Checkpoint**: Submitted to Kiroween, all checklist items complete

---

## Priority Levels

- **P0 (Must)**: Core features required for submission
  - T1.1-T1.5 (Foundation)
  - T2.1-T2.7 (MCP core)
  - T3.1-T3.4 (Catalog & fetching)
  - T4.1-T4.3 (Resurrection)
  - T5.1-T5.3 (DNS verification)
  - T6.1-T6.5 (Frontend)
  - T7.1-T7.5 (Reporting & polish)
  - T8.1-T8.5 (Testing & deployment)
  - T9.1-T9.3 (Content creation)
  - T10.1-T10.2 (Submission)

- **P1 (Should)**: Important but can be simplified/cut
  - T10.4a (OPML import/export)
  - T10.4d (Internet Archive)
  - T5.4 (Re-verification scheduler)

- **P2 (Could)**: Nice-to-have, cut if time runs out
  - T10.4b (Semantic search)
  - T10.4c (Article publishing)
  - T10.4e (More demo feeds)
  - T10.4f (Frontend improvements)

## Risk Mitigation

| Risk | Mitigation |
|---|---|
| MCP Streamable HTTP not working on Lambda | Test early (Day 2 morning). If fails, switch to API Gateway |
| ACM certificate validation slow | Request immediately (Day 1 morning) |
| Resurrection accuracy low | Use strict same-feed criteria (site match required) |
| Generated feed scraping fragile | Keep simple (sitemap + basic selectors). Mark as MVP |
| Time runs out | Cut P2 tasks first, then P1. Never cut F10 (resurrection) |
| Cost overruns | Set Budgets alert at $5, reserved concurrency at 5 |
| SSRF bypass found | Test thoroughly (Day 1). Add more IP ranges if needed |
| Rate limiting not effective | Use DynamoDB TTL items for simple rate limiting |

## Testing Checkpoints

- **Day 1 End**: SSRF tests pass, DynamoDB accessible
- **Day 2 End**: MCP tools callable from Kiro, digest works
- **Day 3 End**: Resurrection demo successful, DNS verification works
- **Day 4 End**: Website loads, catalog browsable
- **Day 5 End**: All integration tests pass, deployment complete

## Daily Commits

Commit at end of each day with descriptive messages:
- Day 1: `feat: SSRF protection and feed fetching core`
- Day 2: `feat: MCP server with subscription and digest tools`
- Day 3: `feat: Resurrection and DNS verification`
- Day 4: `feat: Frontend and reporting`
- Day 5: `test: Integration tests and production deployment`
- Day 6: `docs: Video, blog, and submission`

## Success Criteria

All acceptance criteria from requirements.md must pass:
1. ✅ discover_feeds finds and validates RSS
2. ✅ get_digest returns filtered articles with reason-why
3. ✅ Shared fetching (one fetch per feed, verify in logs)
4. ✅ Resurrection demo (moved feed found, stopped feed in graveyard)
5. ✅ DNS verification (TXT required)
6. ✅ SSRF protection (internal IPs rejected)
7. ✅ Prompt injection handling (flagged, no side effects)
8. ✅ Website accessible, catalog browsable, MCP connectable
9. ✅ Report threshold auto-hides feeds
10. ✅ Within free tier, Budgets & concurrency limits set
11. ✅ Submission checklist complete
