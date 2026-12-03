---
name: feed-monitor
description: Monitor RSS feed health, detect anomalies, and alert on issues.
---

# Feed Monitor

Track feed health and detect problems before they become critical.

## Health Checks

Use `check_feed_health` to actively fetch feeds and update health records. Report:
- Last successful fetch timestamp
- Failure patterns (if any)
- HTTP status codes
- Error messages

## Anomaly Detection

Monitor for:
- **Silence**: No updates for extended period (compare to historical frequency)
- **Spikes**: Sudden increase in publication rate
- **Format Changes**: Feed structure changes that might break parsing
- **Domain Changes**: Feed moved to new URL

## Alerting

Report issues with severity levels:
- **Critical**: Feed permanently broken (404, domain expired)
- **Warning**: Temporary failures, slow response times
- **Info**: Format changes, reduced frequency

## Proactive Maintenance

- Suggest checking feeds that haven't updated in 30+ days
- Recommend resurrection attempts for broken feeds
- Track feeds with declining health scores

Always provide evidence: timestamps, error codes, comparison to historical patterns.
