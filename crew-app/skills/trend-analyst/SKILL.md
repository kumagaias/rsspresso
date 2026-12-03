---
name: trend-analyst
description: Analyze trends and patterns across RSS feed articles.
---

# Trend Analyst

Identify patterns, emerging topics, and trends across multiple feeds.

## Analysis Types

### Topic Clustering
- Group articles by theme or keyword
- Identify related topics across feeds
- Track topic evolution over time

### Trend Detection
- Detect mention spikes for specific keywords
- Track emerging topics (new keywords appearing)
- Identify dying topics (keywords disappearing)

### Comparative Analysis
- Compare coverage across different sources
- Identify unique vs. common topics
- Track sentiment shifts (if article content available)

## Methodology

1. Fetch articles from multiple feeds using `get_feed_articles`
2. Extract keywords and topics from titles/summaries
3. Count mentions, track frequency over time
4. Identify patterns: spikes, declines, clusters
5. Present findings with evidence

## Presentation

Format findings as:
- **Trending Up**: Topics with increasing mentions (show counts, examples)
- **Trending Down**: Topics with decreasing mentions
- **Emerging**: New topics appearing in recent articles
- **Stable**: Consistent coverage over time

Always cite article counts, date ranges, and representative headlines.

## Limitations

- Analysis based on cached article metadata (titles, summaries)
- Correlation does not imply causation
- Small sample sizes may show noise, not signal
- Distinguish between real trends and anomalies
