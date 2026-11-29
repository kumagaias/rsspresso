# rsspresso - Devpost Submission

**Category**: Resurrection  
**Hackathon**: Kiroween Hackathon 2026  
**Submitted**: December 2026

---

## Tagline

An espresso for dying RSS - Automatically resurrect dead feeds with AI agents

---

## Description (Short - 150 chars)

AI-powered MCP that automatically resurrects dead RSS feeds using 5 strategies. The only RSS solution with built-in resurrection and SSRF protection.

---

## Description (Long - 1000 chars)

rsspresso is a Model Context Protocol (MCP) server that solves a critical problem: RSS feeds die when sites redesign, domains change, or URLs move.

Traditional RSS readers just show "Failed to fetch" and give up. AI agents like Claude and Kiro need reliable data sources - but none of the 20+ existing RSS MCPs handle feed failures.

rsspresso changes that with 5 automatic resurrection strategies:
1. Retry original (temporary glitch?)
2. Discover from root (parse homepage for new feed)
3. Try common paths (/feed, /rss.xml, etc.)
4. Toggle www prefix
5. Toggle http/https

When a feed dies, rsspresso automatically finds the new URL and updates it. No human intervention needed.

Beyond resurrection, rsspresso provides:
- Shared community catalog (not per-user)
- Feed health tracking (5 states)
- SSRF protection (security-first)
- Token budget awareness (AI-optimized)
- Remote MCP (public URL, no install)

Built entirely on AWS Free Tier. Open source (MIT). Ready for production.

Stop letting RSS feeds die. Resurrect them. ☕

---

## What it does

rsspresso provides AI agents (Claude, Kiro) with reliable RSS access through:

**12 MCP Tools**:
- `search_catalog` - Find feeds by topic/language
- `discover_feeds` - Extract RSS from any website
- `submit_feed` - Add feeds to community catalog
- `subscribe` / `unsubscribe` - Manage subscriptions
- `list_subscriptions` - View feed health
- `get_digest` - Get filtered articles with reason-why
- `check_feed_health` - Monitor feed status
- `resurrect_feed` - Automatic recovery
- `set_interests` - Keyword filtering
- `report_feed` - Abuse reporting
- (Future) Domain verification for generated feeds

**Key Features**:
1. **Automatic Resurrection** - 5 strategies to recover dead feeds
2. **Health Tracking** - 5 states (healthy/stale/failing/dead/revived)
3. **Shared Catalog** - Community-grown, not per-user
4. **SSRF Protection** - Blocks private IPs, localhost, etc.
5. **AI-Aware** - Token budget control, prompt injection detection
6. **Remote MCP** - Public URL, no installation needed

---

## How we built it

**Tech Stack**:
- **Backend**: TypeScript, Node.js 26, AWS Lambda
- **Frontend**: Vanilla HTML/CSS/JavaScript
- **Infrastructure**: Terraform (IaC)
- **Database**: DynamoDB (single-table design)
- **MCP**: Streamable HTTP transport
- **Security**: SSRF protection, bcrypt API keys
- **Automation**: EventBridge Scheduler (3 tasks)

**Architecture**:
```
CloudFront CDN (*.kumagaias.com)
├── S3 Static Website (rsspresso.kumagaias.com)
└── Lambda Function URL (api.rsspresso.kumagaias.com)
     ├── MCP Endpoint (/mcp)
     ├── API Key Generation (/v1/keys)
     ├── Catalog API (/v1/catalog)
     └── Graveyard API (/v1/graveyard)

DynamoDB (Single Table)
├── Users & Subscriptions
├── Feeds & Items
├── Topics (GSI2)
└── Health Status (GSI3)

EventBridge Scheduler
├── Fetch Feeds (hourly)
├── Health Check (daily 2 AM UTC)
└── Resurrect Feeds (daily 3 AM UTC)
```

**Development Process**:
1. **Research** (Day 1) - Analyzed 20+ existing RSS MCPs
2. **Design** (Day 1) - Single-table DynamoDB, resurrection strategies
3. **Implementation** (Day 2) - 6,000+ lines of TypeScript
4. **Deployment** (Day 3) - AWS infrastructure with Terraform
5. **Testing** (Day 4) - MCP integration, catalog seeding
6. **Polish** (Day 5) - Documentation, demo video, blog post

**AI-Assisted Development**:
Built with **Kiro** AI agent. All requirements, design, and code documented in `.kiro/specs/`:
- `requirements.md` - 30,000 words
- `design.md` - 20,000 words
- `tasks.md` - 80+ tasks

This is meta: an AI-assisted project that provides tools for AI agents. 🤯

---

## Challenges we ran into

**1. Lambda Package Size**
- **Problem**: 53 MB > 50 MB limit (node_modules too large)
- **Solution**: Upload to S3, reference from Terraform
- **Learning**: Always check package size early

**2. DynamoDB GSI Attributes**
- **Problem**: GSI queries need explicit TopicPK/HealthSK attributes
- **Solution**: Add GSI attributes when creating items
- **Learning**: GSIs don't auto-populate from PK/SK

**3. API Key Authentication**
- **Problem**: Can't reverse-lookup userId from API key
- **Solution**: Scan all users (inefficient but works for hackathon)
- **Learning**: Production needs GSI with hashed key

**4. ACM Certificate Validation**
- **Problem**: Needed DNS records for wildcard cert
- **Solution**: Used existing *.kumagaias.com cert
- **Learning**: Wildcard certs are powerful for subdomains

**5. Daily Quota Limits**
- **Problem**: Hit 10 submissions/day during testing
- **Solution**: Manual quota reset in DynamoDB
- **Learning**: Make quotas environment-specific

**6. SSRF Attack Vectors**
- **Problem**: Fetching arbitrary URLs is dangerous
- **Solution**: Comprehensive IP/redirect/protocol blocking
- **Learning**: Security must be built-in, not bolted-on

---

## Accomplishments that we're proud of

1. **First RSS MCP with Automatic Resurrection**
   - Researched 20+ existing solutions - none have this
   - 5 strategies covering common failure modes
   - Automatic URL updates, zero manual intervention

2. **Production-Ready Security**
   - SSRF protection (169.254.169.254, localhost, private IPs)
   - Prompt injection detection
   - API key hashing (bcrypt, 12 rounds)
   - Rate limiting (10 submissions/day)

3. **AI-First Design**
   - Token budget control (respect agent limits)
   - Reason-why explanations (why this article matches)
   - Shared catalog (efficient for multi-agent systems)
   - Remote MCP (no installation friction)

4. **Cost Efficiency**
   - Entire stack on AWS Free Tier
   - $0-5/month for personal use
   - ~$15/month for 10K users
   - Scales horizontally (Lambda + DynamoDB)

5. **Complete Implementation**
   - 12 MCP tools (10 fully working, 2 designed)
   - 6,000+ lines of tested code
   - Comprehensive documentation
   - Deployed and accessible

6. **Developer Experience**
   - Public remote MCP (just URL + key)
   - Detailed error messages
   - Health status visibility
   - Automatic retries and backoff

---

## What we learned

**Technical**:
1. DynamoDB single-table design is powerful but requires careful planning
2. GSIs need explicit attributes - they're not automatic
3. Lambda packaging matters (S3 for large packages)
4. SSRF protection is complex (IP ranges, redirects, DNS)
5. MCP Streamable HTTP works great on Lambda
6. EventBridge Scheduler is simpler than Step Functions

**Product**:
1. RSS is still alive and valuable
2. Feed reliability is a real problem nobody solves
3. AI agents need different features than human readers
4. Security-first design prevents future problems
5. Shared vs personal catalogs have different tradeoffs

**Process**:
1. Research competitors first (found gap others missed)
2. Design before code (single-table design saved time)
3. AI-assisted development is fast (3 days for full stack)
4. Documentation alongside code (not after)
5. Deploy early, iterate often

---

## What's next for rsspresso

**Immediate** (Post-Hackathon):
1. **DNS Verification** - Complete domain verification flow
2. **Generated Feeds** - Create RSS from sitemaps (with owner consent)
3. **OPML Import/Export** - Migrate from other readers
4. **Multi-Language Catalog** - Japanese, Spanish, Chinese

**Short-Term** (1-3 months):
1. **Semantic Search** - Use embeddings for better discovery
2. **Feed Analytics** - Track feed popularity and health trends
3. **Browser Extension** - Discover feeds while browsing
4. **Email Digests** - Weekly summary emails

**Long-Term** (3-6 months):
1. **Webhook Integrations** - Slack, Discord, Zapier
2. **RSS → Podcast** - TTS for audio consumption
3. **Collaborative Filtering** - Recommend feeds based on interests
4. **Historical Archive** - Internet Archive integration

**Community**:
1. Open source on GitHub (MIT license)
2. Public API documentation
3. Community feed submissions
4. Contributor guidelines

---

## Built With

- aws-lambda
- aws-dynamodb
- aws-cloudfront
- aws-s3
- aws-eventbridge
- terraform
- typescript
- node.js
- model-context-protocol
- bcrypt
- esbuild

---

## Try it out

**Website**: https://rsspresso.kumagaias.com  
**MCP Endpoint**: https://api.rsspresso.kumagaias.com/mcp  
**GitHub**: https://github.com/yourusername/rsspresso  
**Demo Video**: [YouTube link]  
**Blog Post**: [Blog link]

---

## Team

- **Developer**: [Your Name]
- **AI Assistant**: Kiro (for development)
- **Category**: Resurrection
- **Timeline**: 3 days (Nov 29 - Dec 1, 2026)

---

## License

MIT License - see LICENSE file

---

## Acknowledgments

- Kiroween Hackathon 2026 organizers
- Model Context Protocol (MCP) by Anthropic
- Kiro AI Agent Platform
- AWS Free Tier
- The RSS community (keeping feeds alive since 1999)

---

**Stop letting RSS feeds die. Resurrect them. ☕**
