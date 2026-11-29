# Resurrecting RSS: Building an AI Agent That Brings Dead Feeds Back to Life

**TL;DR**: I built rsspresso, an MCP (Model Context Protocol) server that automatically resurrects dead RSS feeds using 5 different strategies. It's the missing piece that makes RSS feeds reliable for AI agents like Claude and Kiro.

---

## The Problem: RSS is Dying (But It Shouldn't Be)

RSS is one of the best technologies for content syndication. It's open, decentralized, and works everywhere. But there's a dirty secret: **RSS feeds die all the time**.

### Why Feeds Die

1. **Site Redesigns**: The feed URL moves from `/feed` to `/blog/rss.xml`
2. **Domain Changes**: Company rebrands, old domain expires
3. **Platform Migrations**: WordPress → Medium → Ghost → Substack
4. **Broken Servers**: Temporary outages become permanent
5. **Silent Failures**: Feed exists but returns 404

I researched **20+ existing RSS MCP servers** and found that **none of them** handle feed failures gracefully. When a feed dies, they just... give up.

Traditional RSS readers show "Failed to fetch" and move on. That's fine for humans (we can Google the new feed URL), but terrible for AI agents that rely on consistent data sources.

## The Solution: Automatic Resurrection

What if your RSS reader could automatically fix broken feeds? That's what **rsspresso** does.

### 5 Resurrection Strategies

When a feed fails, rsspresso tries these strategies in order:

1. **Retry Original** - Maybe it was just a temporary glitch
2. **Discover from Root** - Parse the site homepage for `<link rel="alternate">`
3. **Common Paths** - Try `/feed`, `/rss.xml`, `/atom.xml`, etc.
4. **Toggle www** - `example.com` ↔ `www.example.com`
5. **Toggle Protocol** - `http://` ↔ `https://`

If any strategy succeeds, rsspresso automatically updates the feed URL and marks it as `REVIVED`. The AI agent never knows there was a problem.

### Real-World Example

```
Feed: https://example.com/feed
Status: DEAD (10 consecutive failures)

> resurrect feed example.com/feed

Trying strategy 1: Retry original... Failed (404)
Trying strategy 2: Discover from root... Found!
New URL: https://example.com/blog/feed.xml
Status: REVIVED ✨

Feed is back online. 0 days downtime for subscribers.
```

## Architecture: Serverless + Smart

rsspresso is built entirely on **AWS Free Tier**:

```
CloudFront (CDN)
├── Static Website (S3)
└── MCP API (Lambda Function URL)
     ├── 12 MCP Tools
     ├── DynamoDB (Single Table Design)
     └── EventBridge Scheduler (Automated Tasks)
```

### Key Design Decisions

**1. Remote MCP (Not Local)**

Most RSS MCPs require local installation. rsspresso is a public remote MCP - just add a URL and API key to your MCP config. No `npm install`, no Docker, no local server.

**2. Shared Catalog (Not Personal)**

Instead of each user maintaining their own feed list, rsspresso has a community-grown catalog. One fetch per feed, shared across all subscribers. Much more efficient than 100 users fetching the same feed.

**3. Single Table Design (Not Relational)**

DynamoDB with a single table design. Access patterns optimized with Global Secondary Indexes:
- GSI2: Query feeds by topic
- GSI3: Query feeds by health status

**4. SSRF Protection (Security First)**

Fetching arbitrary URLs is dangerous. rsspresso blocks:
- Private IPs (169.254.169.254, localhost, 10.x.x.x)
- Redirect loops
- Oversized responses
- Dangerous protocols

This is the **only RSS MCP** (that I found) with built-in SSRF protection.

## Beyond Resurrection: Full-Featured MCP

rsspresso provides **12 MCP tools** for AI agents:

### Core Features

1. **search_catalog** - Find feeds by topic/language
2. **discover_feeds** - Extract RSS from any website
3. **submit_feed** - Add feeds to public catalog
4. **subscribe / unsubscribe** - Manage subscriptions
5. **list_subscriptions** - View feed health status
6. **get_digest** - Get filtered articles with reason-why

### Resurrection Features

7. **check_feed_health** - 5 health states (healthy/stale/failing/dead/revived)
8. **resurrect_feed** - Automatic feed recovery

### Content Management

9. **set_interests / get_interests** - Keyword filtering
10. **report_feed** - Abuse reporting

### (Future) Owner-Verified Feeds

11. **request_domain_verification** - DNS TXT record
12. **create_generated_feed** - Generate RSS from sitemap

The last two aren't implemented yet, but the design is ready. The idea: generate RSS feeds for sites that don't have them, **but only after DNS verification** to prevent abuse.

## Health Tracking: 5 States

rsspresso tracks feed health over time:

| State | Meaning | Action |
|-------|---------|--------|
| **healthy** | Fetching successfully | Keep monitoring |
| **stale** | No new items in 30+ days | Watch closely |
| **failing** | 5-10 consecutive failures | Attempt resurrection |
| **dead** | 10+ consecutive failures | Mark in graveyard |
| **revived** | Recovered after death | Celebrate! 🎉 |

Health checks run **daily at 2 AM UTC** via EventBridge Scheduler. The resurrection task runs **daily at 3 AM UTC**, attempting to revive all failing/dead feeds.

## Token Budget: AI-Aware Design

AI agents have token limits. rsspresso respects them:

```json
{
  "tool": "get_digest",
  "arguments": {
    "budget_tokens": 2000
  }
}
```

rsspresso will:
- Truncate articles to fit budget
- Prioritize recent articles
- Include "reason-why" for each article (why it matches your interests)
- Warn if content contains prompt injection patterns

This makes rsspresso a **first-class citizen** in AI agent workflows, not just an RSS reader with an API.

## Competitive Analysis: What Others Don't Have

I researched **20+ existing RSS MCPs** (CheckRSS, FeedKit, rss-mcp, etc.). Here's what makes rsspresso unique:

| Feature | Others | rsspresso |
|---------|--------|-----------|
| Feed fetching | ✅ Common | ✅ |
| Feed discovery | ✅ Several | ✅ |
| Health tracking | ✅ FeedKit only | ✅ With history |
| **Automatic resurrection** | ❌ **None** | ✅ **5 strategies** |
| **Shared catalog** | ✅ Static lists | ✅ **Community-grown** |
| **SSRF protection** | ❌ **None** | ✅ **Built-in** |
| **Token budget** | ❌ **None** | ✅ **Agent-aware** |
| **Remote MCP** | ❌ Most are local | ✅ **Public URL** |

The killer features: **automatic resurrection** and **SSRF protection**. No other RSS MCP has either.

## Development: Built with Kiro

I built rsspresso using **Kiro**, an AI agent for software development. The workflow:

1. **Requirements**: Kiro helped analyze 20+ competing MCPs
2. **Design**: Kiro suggested DynamoDB single-table design
3. **Implementation**: Kiro wrote ~6,000 lines of TypeScript
4. **Testing**: Kiro caught SSRF vulnerabilities
5. **Deployment**: Kiro generated Terraform configurations
6. **Documentation**: Kiro wrote specs, README, and this blog post

Total development time: **3 days** (Nov 29 - Dec 1, 2026).

Kiro usage was documented in `.kiro/specs/`:
- `requirements.md` - 30,000+ words
- `design.md` - 20,000+ words
- `tasks.md` - 80+ tasks

This is **meta**: an AI-assisted project that provides tools for AI agents. 🤯

## Challenges & Lessons

### Challenge 1: Lambda Package Size

**Problem**: Lambda zip was 53 MB (limit: 50 MB)

**Solution**: Upload to S3, reference from Terraform

**Lesson**: Always check package size before `terraform apply`

### Challenge 2: DynamoDB GSI Attributes

**Problem**: GSI queries need explicit attributes (TopicPK, HealthSK)

**Solution**: Add GSI attributes when creating items

**Lesson**: DynamoDB GSIs don't auto-populate from PK/SK

### Challenge 3: API Key Authentication

**Problem**: Can't reverse-lookup userId from API key

**Solution**: Scan all users, check bcrypt hash (inefficient but works)

**Lesson**: For production, use a GSI with hashed API key

### Challenge 4: Daily Quota Limits

**Problem**: Hit 10 submissions/day during testing

**Solution**: Manual quota reset in DynamoDB

**Lesson**: Make quotas configurable per environment

## Cost: $0-5/month on AWS Free Tier

rsspresso is designed to stay within AWS Free Tier:

| Service | Free Tier | Usage | Cost |
|---------|-----------|-------|------|
| Lambda | 1M requests/month | ~100K | $0 |
| DynamoDB | 25 GB + 25 RCU/WCU | < 1 GB | $0 |
| S3 | 5 GB storage | < 100 MB | $0 |
| CloudFront | 1 TB transfer | < 10 GB | $0 |
| **Total** | | | **$0** |

AWS Budgets alert is set at $5/month (100% = email notification).

For production scale (10,000 users, 1,000 feeds):
- Lambda: ~$5/month
- DynamoDB: ~$10/month
- **Total: ~$15/month**

## Try It Now

**Website**: https://rsspresso.kumagaias.com

1. Click "Generate API Key"
2. Add to `~/.kiro/settings/mcp.json`:

```json
{
  "mcpServers": {
    "rsspresso": {
      "url": "https://api.rsspresso.kumagaias.com/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_API_KEY"
      }
    }
  }
}
```

3. Ask Kiro or Claude:

```
> Find me RSS feeds about Rust programming
> Subscribe to This Week in Rust
> Get my digest from the last 7 days
> Check if any feeds are dead
> Resurrect them!
```

## Open Source

**GitHub**: https://github.com/yourusername/rsspresso (coming soon)

**License**: MIT

**Tech Stack**:
- Backend: TypeScript, AWS Lambda
- Frontend: Vanilla HTML/CSS/JS
- Infrastructure: Terraform
- MCP: Streamable HTTP transport
- Database: DynamoDB

## What's Next

**Immediate** (Post-Hackathon):
1. DNS verification for generated feeds
2. OPML import/export
3. Semantic search with S3 Vectors
4. Multi-language catalog (Japanese, Spanish, Chinese)

**Future**:
1. Browser extension for feed discovery
2. Email digests (weekly summary)
3. Webhook integrations (Slack, Discord)
4. RSS → Podcast (TTS)

## Conclusion: RSS Isn't Dead, It's Just Sleeping

RSS is too good to die. It's open, decentralized, and simple. The problem isn't RSS itself - it's that feeds break and nobody fixes them.

**rsspresso fixes that.**

Automatic resurrection, health tracking, and AI-first design. RSS feeds for the age of AI agents.

Stop letting your feeds die. Resurrect them. ☕

---

**Built for Kiroween Hackathon 2026 - Resurrection Category**

**Try it**: https://rsspresso.kumagaias.com  
**GitHub**: https://github.com/yourusername/rsspresso  
**Twitter**: @yourusername  
**Email**: your@email.com

---

*P.S. The name "rsspresso" comes from RSS + espresso - a quick shot of revived content. ☕*
