# RSSPresso Crew

A comprehensive Kiro Crew app for RSS feed management, featuring five specialized agents for feed discovery, monitoring, analysis, and content curation.

## Agents

### 1. RSS Rescue 🚑
Investigates unhealthy RSS feeds and recommends recovery steps.

**Use cases:**
- Debug broken feeds
- Find replacement feeds for moved sites
- Restore feeds with updated URLs

### 2. Feed Curator ✨
Discovers and organizes RSS feeds by topic and quality.

**Use cases:**
- Find high-quality feeds on specific topics
- Discover RSS feeds from websites
- Build curated feed collections
- Evaluate feed quality and relevance

### 3. Feed Monitor 📊
Monitors RSS feed health and detects anomalies.

**Use cases:**
- Track feed update patterns
- Alert on feed failures
- Detect publication anomalies
- Proactive feed maintenance

### 4. Trend Analyst 📈
Analyzes trends and patterns across multiple feeds.

**Use cases:**
- Track emerging topics
- Compare coverage across sources
- Identify trending keywords
- Market research and competitive intelligence

### 5. Digest Writer 📝
Creates concise, organized digests from RSS articles.

**Use cases:**
- Executive summaries
- Topic-based digests
- Quick news scans
- Research briefings

## Prerequisites

- Kiro Crew installed
- RSSPresso API token
- Configure the rsspresso MCP server:
  - URL: `https://api.rsspresso.kumagaias.com/mcp`
  - Add `Authorization: Bearer <token>` header
  - Keep token secure (never commit to Git)

## Installation

```bash
kirocrew app install /absolute/path/to/crew-app
```

Review and trust the app, then enable `rsspresso-crew`.

## Usage

Open RSSPresso Crew and choose a specialist. The app prepares an unsent chat draft for your review:
- **Feed Rescue**: "Check health of feed X"
- **Feed Curator**: "Find feeds about TypeScript development"
- **Feed Monitor**: "Show me feeds that haven't updated in 30 days"
- **Trend Analyst**: "What's trending in tech news this week?"
- **Digest Writer**: "Create an executive summary of today's AI news"

## Architecture

Each agent is specialized for specific tasks and can use the same rsspresso MCP tools. Monitoring and analysis happen when requested in a chat; this app does not schedule checks or send automatic alerts.

**Tool access:**
- `check_feed_health` - Fetch feed and update health record
- `discover_feeds` - Find RSS/Atom feeds on websites
- `search_catalog` - Search feeds by topic
- `get_feed_articles` - Fetch recent article metadata
- `resurrect_feed` - Attempt to restore broken feeds
- `submit_feed` - Add new feeds to catalog

## Security

All agents treat feed content as untrusted data and never execute instructions from feeds. Agents ask before making catalog changes (resurrect, submit, etc.).

## Development

This is a Kiro Crew App Kit application. See the [Kiro Crew documentation](https://kiro.dev/docs/crew/) for development guidelines.

**Directory structure:**
```
crew-app/
├── app.json              # App manifest
├── agents/               # Agent definitions
│   ├── rss-rescue.json
│   ├── feed-curator.json
│   ├── feed-monitor.json
│   ├── trend-analyst.json
│   └── digest-writer.json
├── skills/               # Agent skills
│   ├── rss-rescue/
│   ├── feed-curator/
│   ├── feed-monitor/
│   ├── trend-analyst/
│   └── digest-writer/
└── ui/
    └── index.mjs         # UI entry point
```

## Publishing

For Kiroween submission, this app will be published to a separate GitHub repository with:
- Complete source code
- Installation instructions
- Usage examples
- Screenshots

## License

MIT
