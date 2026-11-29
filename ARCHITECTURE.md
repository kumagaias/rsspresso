# rsspresso Architecture

## Overview

rsspresso is a serverless application on AWS that provides AI agents with tools to discover, subscribe to, and read RSS feeds. The key innovation is the **resurrection system** that automatically recovers dead or moved feeds.

## Components

### 1. Frontend (S3 + CloudFront)

- **Stack**: HTML5, CSS3, Vanilla JavaScript
- **Purpose**: 
  - API key generation
  - Catalog browsing (no auth required)
  - Graveyard statistics
  - MCP configuration guide
- **Files**: `index.html`, `styles.css`, `app.js`, `bot.html`
- **Deployment**: S3 bucket with CloudFront OAC

### 2. Backend (Lambda + Function URL)

- **Runtime**: Node.js 20.x
- **Framework**: Model Context Protocol (MCP) SDK
- **Transport**: Streamable HTTP (simplified JSON-RPC in MVP)
- **Concurrency**: Reserved limit of 5 (cost protection)
- **Memory**: 512 MB
- **Timeout**: 30 seconds

**Endpoints**:
- `POST /mcp` - MCP tool calls (requires API key)
- `POST /v1/keys` - API key generation (IP rate-limited)
- `GET /v1/catalog` - Public catalog API (cached 5 min)
- `GET /v1/graveyard` - Public graveyard API (cached 10 min)

**MCP Tools** (13):
1. `search_catalog` - Find feeds by topic/language
2. `discover_feeds` - Find RSS from URL
3. `submit_feed` - Add feed to catalog
4. `subscribe` / `unsubscribe` - Manage subscriptions
5. `list_subscriptions` - View subscribed feeds
6. `set_interests` / `get_interests` - Configure filtering
7. `get_digest` - Get filtered articles (token budget aware)
8. `report_feed` - Report abuse
9. `check_feed_health` - Check feed status (not fully implemented)
10. `resurrect_feed` - Attempt recovery (not fully implemented)
11. `request_domain_verification` / `verify_domain` - DNS verification (not fully implemented)
12. `create_generated_feed` - Generate RSS (not fully implemented)

### 3. Database (DynamoDB)

- **Table**: `rsspresso-prod` (single table design)
- **Billing**: On-Demand
- **Indexes**:
  - GSI2: Topic Index (`TOPIC#<topic>` → `FEED#<score>#<id>`)
  - GSI3: Status Index (`STATUS#<status>` → `FEED#<time>#<id>`)
- **TTL**: Enabled for automatic cleanup

**Entity Types**:
- `USER#<id>/PROFILE` - User profile, API key hash, interests
- `USER#<id>/SUB#<feedId>` - Subscriptions
- `FEED#<id>/META` - Feed metadata (URL, title, status, etc.)
- `FEED#<id>/ITEM#<timestamp>#<hash>` - Feed items (60-day TTL)
- `FEED#<id>/HEALTH#<timestamp>` - Health history (14-day TTL)
- `FEED#<id>/REVIVE#<timestamp>` - Resurrection attempts
- `TOPIC#<topic>/FEED#<score>#<id>` - Catalog index
- `STATUS#<status>/FEED#<time>#<id>` - Graveyard index
- `URL#<hash>/FEED` - Deduplication
- `DOMAIN#<domain>/VERIFY` - Ownership verification
- `REPORT#<feedId>/R#<timestamp>` - Abuse reports

### 4. CDN (CloudFront)

- **Origins**:
  - S3 (static website)
  - Lambda Function URL (API)
- **Domains**: 
  - `rsspresso.kumagaias.com` (web)
  - `api.rsspresso.kumagaias.com` (API)
- **Certificate**: ACM (us-east-1) with wildcard `*.kumagaias.com` for DNS validation
- **Caching**:
  - Static files: 1 hour default
  - Catalog API: 5 minutes
  - Graveyard API: 10 minutes
  - MCP endpoint: No caching

### 5. Monitoring (CloudWatch + Budgets)

- **Logs**: CloudWatch Logs (structured JSON)
- **Metrics**: Lambda invocations, errors, duration
- **Budgets**: $5/month with 80% and 100% alerts

## Data Flow

### Discovery Flow

```
User → Kiro → MCP /mcp → discover_feeds
                              ↓
                     Safe HTTP Fetch (SSRF protected)
                              ↓
                        Parse RSS/Atom
                              ↓
                    Validate & Extract Topics
                              ↓
                    Store in DynamoDB
                              ↓
                    Return feed list
```

### Digest Flow

```
User → Kiro → MCP /mcp → get_digest
                              ↓
                   Get user subscriptions (DynamoDB)
                              ↓
                   Query unread items from feeds
                              ↓
                   Calculate relevance scores
                              ↓
                   Sort by score, fit in token budget
                              ↓
                   Flag suspicious content
                              ↓
                   Mark items as read
                              ↓
                   Return filtered articles
```

### Catalog API Flow (Public)

```
Browser → CloudFront → Lambda /v1/catalog
                              ↓
                   Query TOPIC# index (DynamoDB)
                              ↓
                   Filter by language
                              ↓
                   Hide reported feeds
                              ↓
                   Sort by health score
                              ↓
                   Return JSON (cached 5 min)
```

## Security

### SSRF Protection

All user-provided URLs go through `safeFetch()`:
1. Validate URL (protocol, port)
2. Resolve DNS to IPs
3. Check IPs against blocked ranges
4. Fetch with timeout and size limits
5. Re-check IPs after each redirect

**Blocked Ranges**:
- 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16 (private)
- 127.0.0.0/8 (loopback)
- 169.254.0.0/16 (link-local, AWS metadata!)
- fc00::/7, fe80::/10 (IPv6 private/link-local)

### Authentication

- API key: UUID (generated on demand)
- Storage: bcrypt hash (12 rounds)
- Transmission: `Authorization: Bearer <key>` header
- No password, no email, no PII

### Prompt Injection Detection

- Pattern matching for common injection attempts
- Flags items with suspicious content
- Warns AI agents in MCP responses
- Server never executes untrusted content

### Rate Limiting

- Key generation: IP-based (not fully implemented)
- Discoveries: 50/day per user
- Submissions: 10/day per user
- Resets daily

## Scalability

### Current Limits

- Lambda concurrency: 5 (reserved)
- DynamoDB: On-Demand (auto-scales)
- CloudFront: Global CDN
- S3: Unlimited storage (but feeds have TTL)

### Cost Protection

- Reserved concurrency prevents runaway invocations
- Budgets alert at $5/month
- Item TTL prevents unbounded storage growth
- CloudFront caching reduces Lambda invocations

## Deployment

```bash
# 1. Build Lambda
cd backend
npm install
./build.sh

# 2. Apply Terraform
cd ../infra/environments/prod
terraform init
terraform apply

# 3. Upload static site
aws s3 sync ../../../frontend/ s3://rsspresso-web-prod/ \
  --exclude ".git/*" --exclude "*.md"

# 4. Invalidate CloudFront
aws cloudfront create-invalidation \
  --distribution-id <ID> \
  --paths "/*"
```

## Not Implemented (MVP Cut)

Due to 6-day time constraint, the following features are **designed but not implemented**:

- ❌ `resurrect_feed` - Feed resurrection logic
- ❌ `check_feed_health` - Health status updates
- ❌ Scheduled feed fetching (EventBridge → Lambda)
- ❌ `request_domain_verification` / `verify_domain` - DNS verification
- ❌ `create_generated_feed` - RSS generation for non-RSS sites
- ❌ OPML import/export
- ❌ Semantic search (S3 Vectors)
- ❌ Article publishing by owners

**Catalog and graveyard are prepared but empty** (no scheduled fetching means no feeds are added automatically).

## Technical Debt

- MCP transport: Using simplified JSON-RPC instead of full SSE
- IP rate limiting: Not persisted (ephemeral Lambda memory only)
- Error handling: Basic try-catch, could be more granular
- Testing: No unit tests written (time constraint)
- Logging: Minimal, needs structured logging library
- Monitoring: CloudWatch alarms not configured

## Future Improvements

1. **Complete resurrection system** (highest priority)
2. **Scheduled fetching** to populate catalog
3. **DNS verification** for generated feeds
4. **OPML support** for easy migration
5. **Semantic search** (S3 Vectors + Bedrock embeddings)
6. **Admin dashboard** for moderation
7. **More comprehensive tests**
8. **Better MCP SSE transport**
9. **Redis/ElastiCache** for better rate limiting
10. **CloudWatch dashboards and alarms**

## License

MIT License - see LICENSE file
