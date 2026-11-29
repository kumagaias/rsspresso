# rsspresso

> An espresso for dying RSS - Revive, discover, and read RSS feeds with AI agents

**Category**: Resurrection (Kiroween Hackathon 2026)

## Overview

RSS is convenient but dying due to challenges in discovering feeds, tracking broken or disappeared feeds, and following sites without RSS. **rsspresso** provides AI agents (Claude, Kiro) with MCP tools to solve these problems.

## Key Features

### 1. **Resurrection** 🪦➡️✨
- Feed health tracking (healthy/stale/failing/dead/revived)
- Automatic re-discovery of moved feeds
- Graveyard for dead feeds with resurrection stats

### 2. **Owner-Verified Generation** 🔐
- Generate RSS only after DNS ownership verification (TXT record)
- Respects site owners' consent

### 3. **Shared Catalog** 📚
- Community-grown feed catalog
- One fetch per feed, shared across all subscribers
- Searchable by topic and language

### 4. **Agent-Optimized** 🤖
- Token budget control for responses
- Reason-why explanation for each article
- Prompt injection warnings

### 5. **Public Remote MCP** 🌐
- No installation required
- URL + API key only
- Works with Kiro and Claude Desktop

## Quick Start

### For Users

1. **Get API Key**: Visit [https://d3stvcvf3ig7bf.cloudfront.net](https://d3stvcvf3ig7bf.cloudfront.net) and click "Generate Key"
   - **Note**: Custom domain (rsspresso.kumagaias.com) coming soon

2. **Add to Kiro**: Add to `~/.kiro/settings/mcp.json`:
```json
{
  "mcpServers": {
    "rsspresso": {
      "url": "https://axeb226voy5hl6oy3uclwurrxm0cnboz.lambda-url.ap-northeast-1.on.aws/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_API_KEY"
      }
    }
  }
}
```

3. **Try It**: Ask Kiro:
- "Find RSS feeds about Rust programming"
- "What's new in my subscriptions?"
- "Check if my favorite blog is still updating"

### For Developers

```bash
# Setup
make setup

# Install dependencies
make install

# Build
make build

# Test
make test

# Deploy
make deploy-prod
```

## Architecture

```
CloudFront (*.kumagaias.com wildcard certificate)
├── rsspresso.kumagaias.com (S3 Static)
└── api.rsspresso.kumagaias.com (Lambda Function URL)
     ├── MCP Endpoint (/mcp)
     ├── Catalog API (/v1/catalog)
     ├── Graveyard API (/v1/graveyard)
     └── Key Generation (/v1/keys)

DynamoDB (Single Table)
├── Users & Subscriptions
├── Feeds & Items
├── Catalog (Topics)
└── Health History

EventBridge Scheduler
├── Fetch Feeds (hourly)
├── Resurrect Feeds (daily)
└── Generate Feeds (hourly)
```

## MCP Tools

| Tool | Purpose |
|---|---|
| `search_catalog` | Find feeds by topic/language |
| `discover_feeds` | Find RSS from URL |
| `submit_feed` | Add feed to catalog |
| `subscribe` / `unsubscribe` | Manage subscriptions |
| `list_subscriptions` | View subscribed feeds |
| `set_interests` / `get_interests` | Configure preferences |
| `get_digest` | Get filtered articles |
| `check_feed_health` | Check feed status |
| `resurrect_feed` | Attempt feed revival |
| `request_domain_verification` | Start DNS verification |
| `verify_domain` | Complete verification |
| `create_generated_feed` | Generate RSS for verified domain |
| `report_feed` | Report abuse |

## Security

- **SSRF Protection**: Blocks private IPs (169.254.169.254, localhost, etc.)
- **Prompt Injection Detection**: Flags suspicious content
- **Rate Limiting**: Per-IP and per-user quotas
- **DNS Ownership Verification**: Required for feed generation
- **API Key Authentication**: Hashed with bcrypt
- **Cost Protection**: Reserved concurrency limit (5)

## Differentiation

Based on research of 20+ existing RSS MCPs:

| Feature | Existing MCPs | rsspresso |
|---|---|---|
| Feed fetching | ✅ Many | ✅ |
| Local DB | ✅ Several | ✅ Shared |
| Feed discovery | ✅ CheckRSS, etc. | ✅ |
| Catalog | ✅ CheckRSS (1600+), FeedKit (444) | ✅ Community-grown |
| Health check | ✅ FeedKit | ✅ With history |
| **Resurrection** | ❌ Not found | ✅ **Auto re-discovery** |
| **Owner consent** | ❌ Not found | ✅ **DNS verification** |
| **Shared fetching** | ❌ Single-user local | ✅ **One fetch for all** |

## Kiro Usage

This project demonstrates Kiro AI agent usage for development:

### Specs (`.kiro/specs/`)
- `requirements.md` - Detailed requirements analysis (English)
- `requirements_ja.md` - 要件分析（日本語）
- `design.md` - Architecture and component design (English)
- `design_ja.md` - アーキテクチャ設計（日本語）
- `tasks.md` - Task breakdown and schedule (English)
- `tasks_ja.md` - タスク分解とスケジュール（日本語）

### MCP Integration
- Streamable HTTP transport on AWS Lambda
- API key authentication via headers
- 13+ tools for feed management

### Development Workflow
- Steering guides in `~/.kiro/steering/` (global standards)
- Issue-based development (Early phase: commit only, no PR)
- Makefile commands for automation
- Tool version management with mise (`.tool-versions`)

### AI-Assisted Development
- Requirements gathering and analysis with Kiro
- Design review and architecture decisions
- Code generation and testing
- Documentation writing (English + Japanese)
- Deployment automation

## Project Structure

```
rsspresso/
├── .kiro/
│   └── specs/           # Requirements, design, tasks
├── backend/             # Lambda function (Node.js)
│   ├── src/
│   │   ├── handlers/    # MCP tool handlers
│   │   ├── lib/         # Core libraries
│   │   └── index.ts     # Lambda entry point
│   └── package.json
├── frontend/            # Static website
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── infra/               # Terraform IaC
│   ├── environments/
│   │   └── prod/
│   └── modules/
├── docs/                # Documentation
├── Makefile             # Build automation
└── README.md
```

## Testing

```bash
# Unit tests
make test-unit

# Integration tests
make test-integration

# Security tests
make test-security

# All tests
make test
```

## Contributing

This is a Kiroween Hackathon submission. Contributions welcome after the event!

1. Fork the repository
2. Create a feature branch (`git checkout -b feat/issue-N-feature`)
3. Commit changes (`git commit -m 'feat: Add feature (Refs #N)'`)
4. Push to branch (`git push origin feat/issue-N-feature`)
5. Open a Pull Request

## License

MIT License - see [LICENSE](LICENSE) file

## Links

- **Live Demo**: https://d3stvcvf3ig7bf.cloudfront.net (CloudFront)
- **MCP API**: https://axeb226voy5hl6oy3uclwurrxm0cnboz.lambda-url.ap-northeast-1.on.aws/mcp
- **GitHub**: https://github.com/yourusername/rsspresso
- **Video**: [YouTube link]
- **Blog**: [Blog post link]

**Status**: ✅ Deployed and operational (AWS ap-northeast-1)

## Acknowledgments

- Kiroween Hackathon 2026
- Model Context Protocol (MCP) by Anthropic
- Kiro AI Agent Platform
- AWS Free Tier

---

**Built with ☕ for the Resurrection category**
