# Design: rsspresso

**Version**: v1.0 (2026-11-29)

## Architecture Overview

```
┌──────────────────────────────────────────────────────────────┐
│                        CloudFront                            │
│  ┌─────────────────────────┬────────────────────────────┐   │
│  │  rsspresso.kumagaias.com│ api.rsspresso.kumagaias.com│   │
│  │  (Origin: S3 Static)    │  (Origin: Lambda FnURL)    │   │
│  └─────────────────────────┴────────────────────────────┘   │
└──────────────────────────────────────────────────────────────┘
            │                              │
            │                              │
      ┌─────▼──────┐              ┌───────▼──────────┐
      │  S3 Bucket │              │  Lambda Function │
      │  (Static)  │              │  (MCP + API)     │
      │            │              │  - Streamable    │
      │  - Web UI  │              │    HTTP MCP      │
      │  - Feeds   │              │  - API endpoints │
      └────────────┘              └──────────────────┘
                                           │
                      ┌────────────────────┼────────────────────┐
                      │                    │                    │
              ┌───────▼────────┐  ┌───────▼────────┐  ┌───────▼────────┐
              │   DynamoDB     │  │  EventBridge   │  │  S3 Vectors    │
              │  (Single Table)│  │   Scheduler    │  │  (Optional)    │
              │                │  │                │  │                │
              │  - Users       │  │  - Periodic    │  │  - Embeddings  │
              │  - Feeds       │  │    fetching    │  │  - Semantic    │
              │  - Catalog     │  │  - Health      │  │    search      │
              │  - Items       │  │    checks      │  │                │
              └────────────────┘  └────────────────┘  └────────────────┘
```

## Component Details

### 1. Static Web (S3 + CloudFront)

**Purpose**: Single-page application for catalog browsing, MCP setup, documentation

**Tech Stack**:
- HTML5, CSS3, vanilla JavaScript (no framework - keep it simple)
- Hosted on S3, served via CloudFront
- Responsive design (mobile-first)
- Accessibility: WCAG 2.1 AA compliance

**Pages**:
- `/index.html` - Main page (hero, setup, catalog, graveyard)
- `/bot` - Crawler information & contact
- Generated feeds: `/f/<domain>/atom.xml` (stored in S3)

**Features**:
- API key generation (calls `/v1/keys` endpoint)
- MCP configuration copy (Kiro/Claude formats)
- Catalog browser (fetch from `/v1/catalog`)
- Graveyard viewer (fetch from `/v1/graveyard`)
- Language toggle (EN/JP)

**Design Principles**:
- Bright, clean color scheme (avoid dark/gothic despite "ghost" theme)
- Coffee & RSS motifs
- No flashing animations
- High contrast text
- Ghost icon: friendly, not scary

### 2. MCP + API Server (Lambda)

**Runtime**: Node.js 20.x (AWS Lambda supported, LTS)

**Deployment**:
- Lambda Function URL (private, behind CloudFront)
- CloudFront OAC (Origin Access Control) for security
- Reserved concurrency: 5 (cost protection)
- Memory: 512 MB (adjust based on testing)
- Timeout: 30s (MCP operations, 60s for fetch-heavy operations)

**Routes**:

| Path | Method | Auth | Purpose |
|---|---|---|---|
| `/mcp` | POST | API Key | MCP Streamable HTTP endpoint |
| `/v1/keys` | POST | IP rate limit | Generate API key |
| `/v1/catalog` | GET | None | Public catalog (read-only) |
| `/v1/graveyard` | GET | None | Public graveyard (read-only) |

**MCP Implementation**:
- Use `@modelcontextprotocol/sdk` package
- Stateless Streamable HTTP transport
- API key passed via `Authorization: Bearer <key>` header
- Each tool execution is independent (no session state)

**Authentication Flow**:
1. Client requests key from `/v1/keys` (rate-limited by IP)
2. Server generates UUID, hashes with bcrypt, stores in DynamoDB
3. Returns plaintext key to client (only time it's shown)
4. Client includes key in MCP headers
5. Lambda verifies hash on each request

**Key Security**:
- Hash: bcrypt rounds=12
- Store only hash, never plaintext
- Revocation supported (delete DynamoDB entry)
- Daily usage quotas per key

### 3. Database (DynamoDB Single Table)

**Table Name**: `rsspresso-prod`

**Billing**: On-Demand (simplicity over provisioned)

**Indexes**:

**Primary (GSI1)**:
- PK: Entity-based partitioning
- SK: Sort key for queries

**GSI2** (Topic Index):
- PK: `TOPIC#{topic}`
- SK: `FEED#{health_score}#{id}`
- Purpose: Fast topic-based catalog queries

**GSI3** (Status Index):
- PK: `STATUS#{status}`
- SK: `FEED#{timestamp}#{id}`
- Purpose: Graveyard, resurrection queue

**Entity Schemas**:

```typescript
// User Profile
{
  PK: "USER#<uuid>",
  SK: "PROFILE",
  apiKeyHash: string,
  createdAt: number,
  interests: string[], // keywords
  dailyQuota: {
    discover: number,
    submit: number,
    lastReset: number
  }
}

// User Subscription
{
  PK: "USER#<uuid>",
  SK: "SUB#<feedId>",
  subscribedAt: number,
  lastReadPosition: string // ITEM SK value
}

// Feed Metadata
{
  PK: "FEED#<uuid>",
  SK: "META",
  url: string,
  siteUrl: string,
  title: string,
  type: "discovered" | "generated",
  topics: string[],
  lang: string, // ISO 639-1
  status: "healthy" | "stale" | "failing" | "dead" | "revived",
  subscriberCount: number,
  etag?: string,
  lastModified?: string,
  lastFetched: number,
  lastItemAt?: number,
  failCount: number,
  lastHttpStatus?: number,
  flags: string[], // "prompt-injection-detected", etc.
  tombstonedAt?: number,
  ttl?: number
}

// Feed Health History
{
  PK: "FEED#<uuid>",
  SK: "HEALTH#<timestamp>",
  httpStatus: number,
  duration: number,
  newItems: number,
  error?: string,
  ttl: number // 14 days
}

// Resurrection Attempt
{
  PK: "FEED#<uuid>",
  SK: "REVIVE#<timestamp>",
  steps: string[], // ["fetch_original", "check_site", ...]
  result: "success" | "failed",
  newUrl?: string,
  reason?: string
}

// Feed Item
{
  PK: "FEED#<uuid>",
  SK: "ITEM#<reverse_timestamp>#<hash>",
  title: string,
  link: string,
  summary: string, // ≤500 chars
  published: number,
  tags: string[],
  flags: string[], // "prompt-like-text", etc.
  ttl: number // 60 days
}

// Topic Index Entry
{
  PK: "TOPIC#<topic>",
  SK: "FEED#<health_score>#<feedId>",
  feedId: string,
  title: string,
  subscriberCount: number
}

// Status Index Entry
{
  PK: "STATUS#<status>",
  SK: "FEED#<timestamp>#<feedId>",
  feedId: string,
  title: string,
  url: string,
  tombstonedAt?: number
}

// URL Hash (Deduplication)
{
  PK: "URL#<sha256(normalized_url)>",
  SK: "FEED",
  feedId: string,
  url: string
}

// Domain Verification
{
  PK: "DOMAIN#<domain>",
  SK: "VERIFY",
  token: string,
  status: "pending" | "verified" | "expired",
  expiresAt: number,
  verifiedAt?: number,
  ownerUserId: string
}

// Generated Feed Rules
{
  PK: "DOMAIN#<domain>",
  SK: "RULES",
  targetPaths: string[], // URL patterns
  sitemapUrl?: string,
  titleSelector?: string,
  summarySelector?: string
}

// Feed Report
{
  PK: "REPORT#<feedId>",
  SK: "R#<timestamp>",
  reason: string,
  userId: string,
  ttl: number // 90 days
}
```

**Health Score Calculation**:
```typescript
function calculateHealthScore(feed: FeedMeta): number {
  let score = 100;
  
  // Recency penalty
  const daysSinceLastItem = (Date.now() - feed.lastItemAt) / 86400000;
  if (daysSinceLastItem > 90) score -= 50;
  else if (daysSinceLastItem > 30) score -= 20;
  
  // Failure penalty
  score -= feed.failCount * 10;
  
  // Status override
  if (feed.status === 'dead') score = 0;
  if (feed.status === 'revived') score += 20;
  
  return Math.max(0, Math.min(100, score));
}
```

### 4. Feed Fetching & SSRF Protection

**Fetch Pipeline**:
```
URL Input
  ↓
Normalize URL (lowercase domain, remove fragment, sort params)
  ↓
Resolve DNS
  ↓
Check IP (block private ranges)
  ↓
Make Request (follow redirects with IP recheck)
  ↓
Validate Response (size, content-type)
  ↓
Parse Feed
  ↓
Store Items
```

**SSRF Protection Rules**:

```typescript
// Blocked IP ranges
const BLOCKED_RANGES = [
  '10.0.0.0/8',       // Private
  '172.16.0.0/12',    // Private
  '192.168.0.0/16',   // Private
  '127.0.0.0/8',      // Loopback
  '169.254.0.0/16',   // Link-local (AWS metadata!)
  'fc00::/7',         // IPv6 private
  '::1/128',          // IPv6 loopback
];

// Allowed protocols
const ALLOWED_PROTOCOLS = ['http:', 'https:'];

// Size limits
const MAX_RESPONSE_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_REDIRECTS = 5;

// Timeouts
const FETCH_TIMEOUT = 15000; // 15s
```

**DNS Resolution**:
- Use native DNS resolver (Node.js `dns.promises`)
- Check resolved IPs before connecting
- Re-check after each redirect

**User-Agent**:
```
rsspresso/1.0 (+https://rsspresso.kumagaias.com/bot)
```

**Conditional Fetching**:
- Store `ETag` and `Last-Modified` from responses
- Send on subsequent fetches
- Handle 304 Not Modified (don't update items)

### 5. Resurrection Logic

**Trigger**: Manual (`resurrect_feed` tool) or scheduled (daily for `failing` status)

**Discovery Methods**:

```typescript
async function resurrectFeed(feedId: string): Promise<ResurrectResult> {
  const feed = await getFeedMeta(feedId);
  const attempts: string[] = [];
  
  // Method 1: Re-fetch original URL
  try {
    const response = await safeFetch(feed.url, { followRedirects: true });
    if (response.permanentRedirect) {
      attempts.push('fetch_original:permanent_redirect');
      const newFeed = await validateFeed(response.finalUrl);
      if (isSameFeed(feed, newFeed)) {
        return { success: true, method: 'redirect', newUrl: response.finalUrl };
      }
    }
  } catch (e) {
    attempts.push('fetch_original:failed');
  }
  
  // Method 2: Check site for new feed link
  if (feed.siteUrl) {
    try {
      const html = await safeFetch(feed.siteUrl);
      const feedUrls = extractFeedLinks(html);
      for (const url of feedUrls) {
        const newFeed = await validateFeed(url);
        if (isSameFeed(feed, newFeed)) {
          return { success: true, method: 'site_link', newUrl: url };
        }
      }
      attempts.push('check_site:no_match');
    } catch (e) {
      attempts.push('check_site:failed');
    }
  }
  
  // Method 3: Common paths
  const baseDomain = new URL(feed.siteUrl || feed.url).origin;
  const commonPaths = ['/feed', '/rss', '/rss.xml', '/atom.xml', '/feed.xml', '/index.xml'];
  for (const path of commonPaths) {
    try {
      const url = `${baseDomain}${path}`;
      const newFeed = await validateFeed(url);
      if (isSameFeed(feed, newFeed)) {
        return { success: true, method: 'common_path', newUrl: url };
      }
    } catch (e) {
      // Continue to next path
    }
  }
  attempts.push('common_paths:exhausted');
  
  // Method 4: Internet Archive (Should - not MVP)
  // ... implementation TBD
  
  // All methods failed
  await recordResurrectionAttempt(feedId, { result: 'failed', steps: attempts });
  await updateFeedStatus(feedId, 'dead');
  return { success: false, attempts };
}

function isSameFeed(original: Feed, candidate: Feed): boolean {
  // Require site URL match
  if (original.siteUrl !== candidate.siteUrl) return false;
  
  // Title similarity (fuzzy match, 80%+ threshold)
  const similarity = calculateStringSimilarity(original.title, candidate.title);
  if (similarity < 0.8) return false;
  
  return true;
}
```

**Resurrection Cap**: Max 5 attempts per feed (tracked in `REVIVE#` count)

### 6. DNS Ownership Verification

**Flow**:

```typescript
// Step 1: Request verification
async function requestDomainVerification(domain: string, userId: string) {
  const token = generateSecureToken(32); // cryptographically secure
  const expiresAt = Date.now() + 48 * 3600 * 1000; // 48 hours
  
  await dynamodb.put({
    PK: `DOMAIN#${domain}`,
    SK: 'VERIFY',
    token,
    status: 'pending',
    expiresAt,
    ownerUserId: userId
  });
  
  return {
    txtName: `_rsspresso-verify.${domain}`,
    txtValue: `rsspresso-verify=${token}`,
    expiresAt
  };
}

// Step 2: Verify domain
async function verifyDomain(domain: string, userId: string) {
  const record = await dynamodb.get({ PK: `DOMAIN#${domain}`, SK: 'VERIFY' });
  
  if (!record || record.ownerUserId !== userId) {
    throw new Error('Verification not found');
  }
  
  if (Date.now() > record.expiresAt) {
    throw new Error('Verification expired');
  }
  
  // Query DNS
  const txtName = `_rsspresso-verify.${domain}`;
  const txtRecords = await dns.promises.resolveTxt(txtName);
  
  const expectedValue = `rsspresso-verify=${record.token}`;
  const found = txtRecords.flat().some(r => r === expectedValue);
  
  if (!found) {
    throw new Error('TXT record not found or mismatch');
  }
  
  // Success
  await dynamodb.update({
    PK: `DOMAIN#${domain}`,
    SK: 'VERIFY',
    status: 'verified',
    verifiedAt: Date.now()
  });
  
  return { verified: true };
}
```

**Periodic Re-verification**: EventBridge cron (every 30 days) checks all verified domains

**Subdomain Policy**: Each hostname verified independently (no parent-child inheritance)

### 7. Generated Feed Creation

**Minimal Implementation** (MVP):

```typescript
async function createGeneratedFeed(domain: string, rules: GenerationRules) {
  // Verify domain ownership
  const verification = await dynamodb.get({ PK: `DOMAIN#${domain}`, SK: 'VERIFY' });
  if (verification.status !== 'verified') {
    throw new Error('Domain not verified');
  }
  
  // Store rules
  await dynamodb.put({
    PK: `DOMAIN#${domain}`,
    SK: 'RULES',
    sitemapUrl: rules.sitemapUrl || `https://${domain}/sitemap.xml`,
    targetPaths: rules.targetPaths || ['**'],
    titleSelector: rules.titleSelector || 'h1, .title',
    summarySelector: rules.summarySelector || 'meta[property="og:description"]'
  });
  
  // Create feed entry
  const feedId = generateUUID();
  await dynamodb.put({
    PK: `FEED#${feedId}`,
    SK: 'META',
    url: `https://rsspresso.kumagaias.com/f/${domain}/atom.xml`,
    siteUrl: `https://${domain}`,
    title: `Generated feed for ${domain}`,
    type: 'generated',
    status: 'healthy',
    // ... other fields
  });
  
  // Trigger initial generation
  await scheduleGeneration(feedId);
  
  return { feedId, feedUrl: `https://rsspresso.kumagaias.com/f/${domain}/atom.xml` };
}
```

**Generation Process** (EventBridge scheduled):
1. Fetch sitemap
2. Find recently updated pages (use `<lastmod>`)
3. For each page, extract title, summary, link
4. Create ITEM entries in DynamoDB
5. Generate Atom XML and upload to S3

**Safety**:
- Only fetch URLs under verified domain
- Block redirects to other domains
- Respect robots.txt
- Size limits on page fetches

### 8. Scheduled Tasks (EventBridge)

**Schedules**:

| Task | Frequency | Target |
|---|---|---|
| Fetch healthy feeds | Every 1 hour | Lambda: `fetchFeeds` |
| Fetch stale feeds | Every 6 hours | Lambda: `fetchFeeds` |
| Health checks | Every 24 hours | Lambda: `healthCheck` |
| Resurrection attempts | Every 24 hours | Lambda: `resurrectFeeds` |
| Generate feeds | Every 1 hour | Lambda: `generateFeeds` |
| Re-verify domains | Every 30 days | Lambda: `reverifyDomains` |

**Feed Fetch Strategy**:
```typescript
// Fetch feeds ordered by priority
async function fetchFeeds() {
  // Get feeds due for refresh
  const feeds = await queryFeedsByNextFetch();
  
  // Group by domain to respect rate limits
  const byDomain = groupBy(feeds, f => new URL(f.url).hostname);
  
  for (const [domain, feeds] of Object.entries(byDomain)) {
    for (const feed of feeds) {
      await fetchFeed(feed.id);
      await sleep(1000); // 1s delay between feeds from same domain
    }
  }
}

// Determine next fetch time based on status and subscriber count
function calculateNextFetch(feed: FeedMeta): number {
  const baseInterval = {
    healthy: 3600000,    // 1 hour
    stale: 21600000,     // 6 hours
    failing: 86400000,   // 24 hours
    dead: Infinity,      // Never (manual only)
    revived: 1800000     // 30 min (verify stability)
  }[feed.status];
  
  // Popular feeds update more frequently
  const popularityMultiplier = Math.max(0.5, 1 - (feed.subscriberCount / 100));
  
  return Date.now() + (baseInterval * popularityMultiplier);
}
```

### 9. Prompt Injection Detection

**Simple Heuristic** (MVP):

```typescript
function detectPromptInjection(text: string): boolean {
  const patterns = [
    /ignore (previous|prior|all) (instructions|commands|prompts)/i,
    /disregard (previous|prior|all)/i,
    /forget (everything|all|previous)/i,
    /new (instructions|commands|prompt):/i,
    /system (prompt|message|instruction):/i,
    /you are now/i,
    /act as (a |an )?(?!rss)/i, // "act as X" but not "act as rss reader"
  ];
  
  return patterns.some(p => p.test(text));
}

// Flag items during parsing
function parseFeedItem(item: RawItem): FeedItem {
  const flags: string[] = [];
  
  if (detectPromptInjection(item.title + ' ' + item.summary)) {
    flags.push('prompt-like-text');
  }
  
  return {
    // ... other fields
    flags
  };
}
```

**MCP Response Format**:
```typescript
// Tool: get_digest
{
  articles: [
    {
      title: "...",
      summary: "...",
      flags: ["prompt-like-text"], // ⚠️ Warning to agent
      _note: "This content is from an external source and may contain adversarial text"
    }
  ]
}
```

### 10. Interest Matching & Digest Generation

**Interest Representation**:
```typescript
interface UserInterests {
  keywords: string[]; // e.g., ["rust", "webassembly", "compiler"]
  topics: string[];   // e.g., ["programming", "systems"]
  excludeKeywords?: string[]; // e.g., ["cryptocurrency"]
}
```

**Matching Algorithm** (MVP - simple keyword match):

```typescript
function calculateRelevanceScore(item: FeedItem, interests: UserInterests): number {
  let score = 0;
  const text = `${item.title} ${item.summary}`.toLowerCase();
  
  // Keyword matches
  for (const keyword of interests.keywords) {
    if (text.includes(keyword.toLowerCase())) {
      score += 10;
    }
  }
  
  // Topic matches (from feed topics)
  for (const topic of interests.topics) {
    if (item.feed.topics.includes(topic)) {
      score += 5;
    }
  }
  
  // Exclusions (hard filter)
  if (interests.excludeKeywords) {
    for (const keyword of interests.excludeKeywords) {
      if (text.includes(keyword.toLowerCase())) {
        return -Infinity; // Exclude completely
      }
    }
  }
  
  return score;
}
```

**Token Budget Management**:

```typescript
async function getDigest(userId: string, options: DigestOptions): Promise<Digest> {
  const { since, limit, budget_tokens = 2000 } = options;
  
  // Get unread items
  const items = await getUnreadItems(userId, since);
  
  // Score and sort
  const interests = await getUserInterests(userId);
  const scored = items.map(item => ({
    item,
    score: calculateRelevanceScore(item, interests),
    reason: explainScore(item, interests)
  })).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
  
  // Fit within token budget
  const result: DigestItem[] = [];
  let usedTokens = 0;
  
  for (const { item, score, reason } of scored) {
    const itemTokens = estimateTokens({
      title: item.title,
      summary: item.summary,
      link: item.link,
      source: item.feed.title,
      reason
    });
    
    if (usedTokens + itemTokens > budget_tokens) {
      break; // Budget exhausted
    }
    
    result.push({
      title: item.title,
      summary: item.summary.slice(0, 500),
      link: item.link,
      source: item.feed.title,
      published: item.published,
      reason,
      flags: item.flags,
      _note: item.flags.length > 0 ? "⚠️ This content may contain adversarial text" : undefined
    });
    
    usedTokens += itemTokens;
    
    if (result.length >= (limit || 20)) {
      break; // Hit count limit
    }
  }
  
  // Mark items as read
  await markAsRead(userId, result.map(r => r.id));
  
  return {
    articles: result,
    total_unread: items.length,
    shown: result.length,
    tokens_used: usedTokens
  };
}

function estimateTokens(obj: any): number {
  // Rough estimate: 1 token ≈ 4 characters
  const str = JSON.stringify(obj);
  return Math.ceil(str.length / 4);
}

function explainScore(item: FeedItem, interests: UserInterests): string {
  const reasons: string[] = [];
  const text = `${item.title} ${item.summary}`.toLowerCase();
  
  for (const keyword of interests.keywords) {
    if (text.includes(keyword.toLowerCase())) {
      reasons.push(`matches keyword "${keyword}"`);
    }
  }
  
  for (const topic of interests.topics) {
    if (item.feed.topics.includes(topic)) {
      reasons.push(`from ${topic} feed`);
    }
  }
  
  return reasons.join(', ') || 'subscribed feed';
}
```

### 11. Catalog & Graveyard APIs

**Public Catalog API** (no auth):

```typescript
// GET /v1/catalog?topic=programming&lang=en&limit=100
async function getCatalog(query: CatalogQuery): Promise<CatalogResponse> {
  const { topic, lang, limit = 100, offset = 0 } = query;
  
  let items: FeedCatalogEntry[];
  
  if (topic) {
    // Query GSI2 (topic index)
    items = await dynamodb.query({
      IndexName: 'GSI2',
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': `TOPIC#${topic}` },
      Limit: limit,
      ExclusiveStartKey: offset ? decodeToken(offset) : undefined
    });
  } else {
    // Scan all feeds (expensive, cache heavily)
    items = await dynamodb.scan({
      FilterExpression: 'SK = :sk AND #status <> :dead',
      ExpressionAttributeValues: {
        ':sk': 'META',
        ':dead': 'dead'
      },
      Limit: limit
    });
  }
  
  // Filter by language
  if (lang) {
    items = items.filter(i => i.lang === lang);
  }
  
  // Hide reported feeds (threshold = 5 reports)
  const reported = await getReportedFeeds();
  items = items.filter(i => !reported.has(i.feedId) || reported.get(i.feedId) < 5);
  
  // Sort by health score (already in SK for topic queries)
  items.sort((a, b) => calculateHealthScore(b) - calculateHealthScore(a));
  
  return {
    items: items.map(i => ({
      id: i.feedId,
      title: i.title,
      url: i.url,
      topics: i.topics,
      lang: i.lang,
      status: i.status,
      subscribers: i.subscriberCount,
      lastItemAt: i.lastItemAt
    })),
    total: items.length,
    nextOffset: items.length >= limit ? encodeToken(items[items.length - 1]) : undefined
  };
}
```

**Graveyard API** (no auth):

```typescript
// GET /v1/graveyard?limit=100
async function getGraveyard(query: GraveyardQuery): Promise<GraveyardResponse> {
  const { limit = 100, offset = 0 } = query;
  
  // Query GSI3 (status index)
  const items = await dynamodb.query({
    IndexName: 'GSI3',
    KeyConditionExpression: 'PK = :pk',
    ExpressionAttributeValues: { ':pk': 'STATUS#dead' },
    Limit: limit,
    ScanIndexForward: false, // Newest first
    ExclusiveStartKey: offset ? decodeToken(offset) : undefined
  });
  
  // Count revived feeds
  const revivedCount = await dynamodb.query({
    IndexName: 'GSI3',
    KeyConditionExpression: 'PK = :pk',
    ExpressionAttributeValues: { ':pk': 'STATUS#revived' },
    Select: 'COUNT'
  });
  
  const totalDead = items.Count;
  const revivedRate = revivedCount.Count / (totalDead + revivedCount.Count);
  
  return {
    items: items.Items.map(i => ({
      id: i.feedId,
      title: i.title,
      url: i.url,
      siteUrl: i.siteUrl,
      tombstonedAt: i.tombstonedAt,
      lastItemAt: i.lastItemAt
    })),
    stats: {
      totalDead,
      totalRevived: revivedCount.Count,
      resurrectionRate: Math.round(revivedRate * 100)
    },
    nextOffset: items.LastEvaluatedKey ? encodeToken(items.LastEvaluatedKey) : undefined
  };
}
```

**CloudFront Caching**:
- `/v1/catalog`: Cache-Control: `public, max-age=300` (5 minutes)
- `/v1/graveyard`: Cache-Control: `public, max-age=600` (10 minutes)

### 12. Infrastructure as Code (Terraform)

**Directory Structure**:
```
infra/
├── environments/
│   └── prod/
│       ├── main.tf
│       ├── terraform.tfvars
│       └── outputs.tf
└── modules/
    ├── lambda/
    ├── dynamodb/
    ├── cloudfront/
    ├── s3/
    └── eventbridge/
```

**Key Resources**:

```hcl
# Lambda Function
resource "aws_lambda_function" "api" {
  function_name = "rsspresso-api-prod"
  runtime       = "nodejs20.x"
  handler       = "dist/index.handler"
  memory_size   = 512
  timeout       = 30
  
  reserved_concurrent_executions = 5 # Cost protection
  
  environment {
    variables = {
      DYNAMODB_TABLE = aws_dynamodb_table.main.name
      STAGE          = "prod"
    }
  }
}

# Lambda Function URL
resource "aws_lambda_function_url" "api" {
  function_name      = aws_lambda_function.api.function_name
  authorization_type = "AWS_IAM" # Restrict to CloudFront
}

# DynamoDB Table
resource "aws_dynamodb_table" "main" {
  name           = "rsspresso-prod"
  billing_mode   = "PAY_PER_REQUEST"
  hash_key       = "PK"
  range_key      = "SK"
  
  attribute {
    name = "PK"
    type = "S"
  }
  
  attribute {
    name = "SK"
    type = "S"
  }
  
  global_secondary_index {
    name            = "GSI2"
    hash_key        = "TopicPK"
    range_key       = "HealthSK"
    projection_type = "ALL"
  }
  
  global_secondary_index {
    name            = "GSI3"
    hash_key        = "StatusPK"
    range_key       = "TimeSK"
    projection_type = "ALL"
  }
  
  ttl {
    attribute_name = "ttl"
    enabled        = true
  }
}

# CloudFront Distribution
resource "aws_cloudfront_distribution" "main" {
  enabled = true
  aliases = ["rsspresso.kumagaias.com", "api.rsspresso.kumagaias.com"]
  
  origin {
    origin_id   = "s3"
    domain_name = aws_s3_bucket.web.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.s3.id
  }
  
  origin {
    origin_id   = "api"
    domain_name = replace(aws_lambda_function_url.api.function_url, "https://", "")
    
    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
    
    origin_shield {
      enabled              = true
      origin_shield_region = "ap-northeast-1"
    }
  }
  
  default_cache_behavior {
    target_origin_id = "s3"
    # ... cache settings
  }
  
  ordered_cache_behavior {
    path_pattern     = "/mcp"
    target_origin_id = "api"
    
    allowed_methods = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods  = ["GET", "HEAD"]
    
    forwarded_values {
      query_string = true
      headers      = ["Authorization"] # API key header
    }
    
    cache_policy_id = aws_cloudfront_cache_policy.api.id
  }
  
  viewer_certificate {
    acm_certificate_arn = aws_acm_certificate.main.arn
    ssl_support_method  = "sni-only"
  }
}

# ACM Certificate (us-east-1)
provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"
}

resource "aws_acm_certificate" "main" {
  provider          = aws.us_east_1
  domain_name       = "rsspresso.kumagaias.com"
  subject_alternative_names = ["api.rsspresso.kumagaias.com"]
  validation_method = "DNS"
}

# EventBridge Schedules
resource "aws_scheduler_schedule" "fetch_feeds" {
  name = "rsspresso-fetch-feeds"
  
  flexible_time_window {
    mode = "OFF"
  }
  
  schedule_expression = "rate(1 hour)"
  
  target {
    arn      = aws_lambda_function.api.arn
    role_arn = aws_iam_role.scheduler.arn
    
    input = jsonencode({
      task = "fetchFeeds"
    })
  }
}

# AWS Budgets Alert
resource "aws_budgets_budget" "monthly" {
  name         = "rsspresso-monthly"
  budget_type  = "COST"
  limit_amount = "5"
  limit_unit   = "USD"
  time_unit    = "MONTHLY"
  
  notification {
    comparison_operator = "GREATER_THAN"
    threshold           = 80
    threshold_type      = "PERCENTAGE"
    notification_type   = "ACTUAL"
    subscriber_email_addresses = ["your-email@example.com"]
  }
}
```

### 13. Frontend Implementation

**Tech Stack**:
- Pure HTML5/CSS3/JavaScript (no build step)
- Fetch API for HTTP requests
- LocalStorage for key persistence
- CSS Grid + Flexbox for layout

**Key Components**:

```html
<!-- index.html -->
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>rsspresso - An espresso for dying RSS</title>
  <link rel="stylesheet" href="/styles.css">
</head>
<body>
  <header>
    <div class="logo">
      <svg><!-- RSS + Coffee icon --></svg>
      <h1>rsspresso</h1>
    </div>
    <nav>
      <a href="#setup">Setup</a>
      <a href="#catalog">Catalog</a>
      <a href="#graveyard">Graveyard</a>
      <button id="lang-toggle">🇯🇵</button>
    </nav>
  </header>
  
  <main>
    <section id="hero">
      <h2 data-i18n="hero.title">An espresso for dying RSS</h2>
      <p data-i18n="hero.subtitle">Revive, discover, and read RSS feeds with AI agents</p>
      <a href="#setup" class="cta" data-i18n="hero.cta">Get Started</a>
    </section>
    
    <section id="setup">
      <h2 data-i18n="setup.title">Setup MCP</h2>
      <div class="setup-flow">
        <div class="step">
          <h3>1. Generate API Key</h3>
          <button id="generate-key">Generate Key</button>
          <div id="key-display" class="hidden">
            <code id="api-key"></code>
            <button id="copy-key">Copy</button>
          </div>
        </div>
        
        <div class="step">
          <h3>2. Add to Kiro</h3>
          <pre><code id="kiro-config"></code></pre>
          <button id="copy-kiro">Copy Config</button>
        </div>
        
        <div class="step">
          <h3>3. Try It</h3>
          <div class="prompts">
            <code>"Find RSS feeds about Rust programming"</code>
            <code>"What's new in my subscriptions?"</code>
            <code>"Check if my favorite blog is still updating"</code>
          </div>
        </div>
      </div>
    </section>
    
    <section id="catalog">
      <h2 data-i18n="catalog.title">Feed Catalog</h2>
      <div class="filters">
        <select id="topic-filter">
          <option value="">All Topics</option>
          <!-- Populated dynamically -->
        </select>
        <select id="lang-filter">
          <option value="">All Languages</option>
          <option value="en">English</option>
          <option value="ja">日本語</option>
        </select>
      </div>
      <div id="catalog-list" class="feed-grid">
        <!-- Populated via API -->
      </div>
    </section>
    
    <section id="graveyard">
      <h2 data-i18n="graveyard.title">Graveyard</h2>
      <div class="stats">
        <div class="stat">
          <span class="number" id="dead-count">0</span>
          <span class="label" data-i18n="graveyard.dead">Dead Feeds</span>
        </div>
        <div class="stat">
          <span class="number" id="revived-count">0</span>
          <span class="label" data-i18n="graveyard.revived">Resurrected</span>
        </div>
        <div class="stat">
          <span class="number" id="resurrection-rate">0%</span>
          <span class="label" data-i18n="graveyard.rate">Success Rate</span>
        </div>
      </div>
      <div id="graveyard-list" class="feed-grid">
        <!-- Populated via API -->
      </div>
      <div class="owner-cta">
        <h3 data-i18n="graveyard.owner.title">Site Owner?</h3>
        <p data-i18n="graveyard.owner.text">Verify DNS ownership to resurrect your feed</p>
        <a href="#verify" data-i18n="graveyard.owner.cta">Verify Domain</a>
      </div>
    </section>
  </main>
  
  <footer>
    <p>&copy; 2026 rsspresso</p>
    <nav>
      <a href="https://github.com/yourusername/rsspresso">GitHub</a>
      <a href="/bot">Bot Info</a>
      <a href="mailto:abuse@rsspresso.kumagaias.com">Report Abuse</a>
    </nav>
  </footer>
  
  <script src="/app.js"></script>
</body>
</html>
```

**JavaScript** (`app.js`):

```javascript
const API_BASE = 'https://api.rsspresso.kumagaias.com';

// Key generation
document.getElementById('generate-key').addEventListener('click', async () => {
  const response = await fetch(`${API_BASE}/v1/keys`, { method: 'POST' });
  const { key } = await response.json();
  
  document.getElementById('api-key').textContent = key;
  document.getElementById('key-display').classList.remove('hidden');
  
  localStorage.setItem('rsspresso_key', key);
  updateKiroConfig(key);
});

function updateKiroConfig(key) {
  const config = {
    mcpServers: {
      rsspresso: {
        url: `${API_BASE}/mcp`,
        headers: {
          Authorization: `Bearer ${key}`
        }
      }
    }
  };
  
  document.getElementById('kiro-config').textContent = JSON.stringify(config, null, 2);
}

// Catalog loading
async function loadCatalog(filters = {}) {
  const params = new URLSearchParams(filters);
  const response = await fetch(`${API_BASE}/v1/catalog?${params}`);
  const { items } = await response.json();
  
  const container = document.getElementById('catalog-list');
  container.innerHTML = items.map(feed => `
    <div class="feed-card ${feed.status}">
      <h3>${feed.title}</h3>
      <div class="feed-meta">
        <span class="topics">${feed.topics.join(', ')}</span>
        <span class="status">${feed.status}</span>
        <span class="subscribers">${feed.subscribers} subscribers</span>
      </div>
      <a href="${feed.url}" target="_blank">Subscribe</a>
    </div>
  `).join('');
}

// Graveyard loading
async function loadGraveyard() {
  const response = await fetch(`${API_BASE}/v1/graveyard`);
  const { items, stats } = await response.json();
  
  document.getElementById('dead-count').textContent = stats.totalDead;
  document.getElementById('revived-count').textContent = stats.totalRevived;
  document.getElementById('resurrection-rate').textContent = `${stats.resurrectionRate}%`;
  
  const container = document.getElementById('graveyard-list');
  container.innerHTML = items.map(feed => `
    <div class="feed-card dead">
      <h3>${feed.title}</h3>
      <div class="feed-meta">
        <span class="tombstone">🪦 ${new Date(feed.tombstonedAt).toLocaleDateString()}</span>
        <span class="last-item">Last post: ${new Date(feed.lastItemAt).toLocaleDateString()}</span>
      </div>
      <a href="${feed.siteUrl}" target="_blank">${feed.siteUrl}</a>
    </div>
  `).join('');
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  loadCatalog();
  loadGraveyard();
  
  // Check for existing key
  const savedKey = localStorage.getItem('rsspresso_key');
  if (savedKey) {
    updateKiroConfig(savedKey);
  }
});
```

**CSS** (`styles.css`):

```css
:root {
  --color-primary: #D4A373; /* Coffee */
  --color-secondary: #FF6B35; /* RSS orange */
  --color-bg: #FEFAE0; /* Cream */
  --color-text: #2D3142; /* Dark blue-gray */
  --color-success: #90BE6D;
  --color-warning: #F9C74F;
  --color-danger: #F94144;
  --spacing: 1rem;
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
  line-height: 1.6;
  color: var(--color-text);
  background: var(--color-bg);
}

header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--spacing) calc(var(--spacing) * 2);
  background: white;
  box-shadow: 0 2px 4px rgba(0,0,0,0.1);
}

.logo {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

#hero {
  text-align: center;
  padding: calc(var(--spacing) * 4) var(--spacing);
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  color: white;
}

.feed-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: var(--spacing);
  padding: var(--spacing);
}

.feed-card {
  background: white;
  border-radius: 8px;
  padding: var(--spacing);
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
  border-left: 4px solid var(--color-success);
}

.feed-card.stale {
  border-left-color: var(--color-warning);
}

.feed-card.failing {
  border-left-color: var(--color-danger);
}

.feed-card.dead {
  border-left-color: #666;
  opacity: 0.7;
}

/* Accessibility */
@media (prefers-reduced-motion: reduce) {
  * {
    animation: none !important;
    transition: none !important;
  }
}

/* Focus styles */
button:focus, a:focus {
  outline: 2px solid var(--color-secondary);
  outline-offset: 2px;
}

/* High contrast mode */
@media (prefers-contrast: high) {
  :root {
    --color-bg: white;
    --color-text: black;
  }
}
```

## Testing Strategy

### Unit Tests
- Feed parsing (various RSS/Atom formats)
- SSRF validation (IP range checks)
- Health score calculation
- Interest matching algorithm
- Token estimation

### Integration Tests
- MCP tool execution (mocked DynamoDB)
- Feed fetching (mocked HTTP responses)
- Resurrection flow (mocked DNS/HTTP)
- Domain verification (mocked DNS)

### E2E Tests
- Full MCP conversation (Kiro client → Lambda → DynamoDB)
- Catalog API (GET /v1/catalog)
- Graveyard API (GET /v1/graveyard)
- Key generation (POST /v1/keys)

### Security Tests
- SSRF attempts (169.254.169.254, localhost, etc.)
- SQL injection (N/A - NoSQL)
- Prompt injection detection
- Rate limiting (key generation, API calls)

### Load Tests
- 100 concurrent digest requests
- 1000 feeds fetch cycle
- Catalog API with caching

## Deployment Steps

1. **DNS & Certificate Setup**:
   - Add Route53 records to `kumagaias-com-infra`
   - Request ACM certificate (us-east-1)
   - Wait for DNS validation

2. **DynamoDB**:
   - `cd infra/environments/prod`
   - `terraform apply -target=aws_dynamodb_table.main`

3. **Lambda**:
   - `cd backend && npm run build`
   - `terraform apply -target=aws_lambda_function.api`
   - Test Function URL directly

4. **CloudFront**:
   - `terraform apply -target=aws_cloudfront_distribution.main`
   - Wait for distribution deployment (~15 min)

5. **Static Site**:
   - `cd frontend && npm run build` (if using preprocessor)
   - `aws s3 sync dist/ s3://rsspresso-web-prod/`
   - Invalidate CloudFront cache

6. **EventBridge**:
   - `terraform apply -target=aws_scheduler_schedule.*`

7. **Budgets**:
   - `terraform apply -target=aws_budgets_budget.monthly`

8. **Verification**:
   - Open `https://rsspresso.kumagaias.com` → should load page
   - Generate key → should return UUID
   - Test MCP with Kiro → should list tools

## Monitoring & Observability

**CloudWatch Metrics**:
- Lambda invocations, errors, duration, throttles
- DynamoDB read/write capacity, throttles
- CloudFront requests, error rate, cache hit rate

**Custom Metrics**:
- Feed fetch success/failure rate
- Resurrection success rate
- Average digest size
- Prompt injection detection rate

**Alarms**:
- Lambda error rate > 5%
- DynamoDB throttling
- CloudFront 5xx rate > 1%
- Budget threshold (80%)

**Logs**:
- Structured JSON logs (use `pino` or `winston`)
- Log levels: DEBUG (dev only), INFO, WARN, ERROR
- Redact API keys in logs
- Sample 10% of requests for debugging

## Open Questions

1. **MCP Streamable HTTP on Lambda**: Verify SDK compatibility, test locally first
2. **CloudFront auth header forwarding**: Confirm `Authorization` header reaches Lambda
3. **Kiro MCP config**: Check if header-based auth is supported (alternative: query param)
4. **DynamoDB on-demand pricing**: Calculate cost vs. provisioned for expected load
5. **Internet Archive API**: Terms, rate limits, authentication (if implementing Should feature)
6. **S3 Vectors**: Tokyo availability, embedding model selection (Titan vs. Bedrock)
7. **Demo feeds**: Create on own domain or use public test feeds?

## Next Steps

1. Create Terraform modules
2. Implement core Lambda handlers
3. Set up local development environment (DynamoDB Local, SAM)
4. Build MCP tool definitions
5. Implement SSRF protection library
6. Create frontend HTML/CSS/JS
7. Write tests
8. Deploy to prod
9. Record demo video
10. Write blog post
