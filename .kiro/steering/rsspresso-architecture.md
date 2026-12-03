# RSSPresso Architecture

RSSPresso-specific architecture guidelines and conventions.

---

## System Overview

RSSPresso is a serverless RSS feed aggregator and AI-powered chat application built on AWS infrastructure.

**Core Components:**
- **Frontend**: Static HTML/JS/CSS hosted on S3 + CloudFront
- **Backend**: AWS Lambda + API Gateway (REST API)
- **Storage**: DynamoDB (feeds, articles, user data)
- **Authentication**: Amazon Cognito (email-based passwordless auth)
- **AI Chat**: Amazon Bedrock (Claude 3.5 Sonnet)
- **Scheduled Tasks**: EventBridge + Lambda (feed collection)

---

## Architecture Principles

### Serverless-First
- Use Lambda for all backend logic
- Avoid long-running processes
- Design for cold starts (< 1s initialization)
- Use provisioned concurrency for critical paths

### Cost-Optimization
- Use DynamoDB on-demand pricing
- Implement aggressive caching (CloudFront, API responses)
- Rate limit expensive operations (AI chat, feed collection)
- Batch operations where possible

### Security-by-Default
- All APIs require authentication (except health check)
- Use Cognito for user identity
- Implement CORS properly
- Validate all inputs
- Use HTTPS everywhere
- Never expose AWS credentials

---

## Component Guidelines

### Frontend

**File Organization:**
```
frontend/
├── index.html          # Landing page
├── account.html        # User account management
├── chat.html          # AI chat interface
├── bot.html           # Feed bot management
├── app.js             # Main application logic
├── account.js         # Account page logic
├── chat-ui.js         # Chat UI components
├── token-ui.js        # Token management UI
├── cognito-email.js   # Cognito email auth
├── i18n.js           # Internationalization
├── styles.css        # Main styles
├── layout.css        # Layout utilities
├── account.css       # Account page styles
└── components.css    # Reusable components
```

**Best Practices:**
- Keep each file under 500 lines
- Use vanilla JavaScript (no frameworks)
- Implement progressive enhancement
- Use semantic HTML
- Follow Web Content Accessibility Guidelines (WCAG)
- Optimize for mobile-first

### Backend

**File Organization:**
```
backend/src/
├── index.ts                    # API Gateway Lambda handler
├── collect-scheduled.ts        # Scheduled feed collection
├── handlers/                   # API endpoint handlers
│   ├── articles.ts
│   ├── catalog.ts
│   ├── catalog-count.ts
│   ├── catalog-pagination.ts
│   ├── chat.ts
│   ├── chat-articles.ts
│   ├── digest.ts
│   ├── discover.ts
│   └── health.ts
└── lib/                        # Shared libraries
    ├── auth.ts                 # Authentication
    ├── cognito.ts              # Cognito integration
    ├── cognito-broker.ts       # Cognito token management
    ├── token-vault.ts          # Secure token storage
    ├── dynamodb.ts             # DynamoDB operations
    ├── feed-parser.ts          # RSS/Atom parsing
    ├── feed-discovery.ts       # Feed URL discovery
    ├── feed-catalog.ts         # Feed catalog management
    ├── feed-candidate.ts       # Feed candidate scoring
    ├── chat-ai.ts              # Bedrock chat integration
    ├── chat-messages.ts        # Chat message formatting
    ├── email-token.ts          # Email token generation
    ├── email-token-messages.ts # Email message templates
    ├── rateLimit.ts            # Rate limiting
    ├── cache-policy.ts         # Cache headers
    ├── ssrf.ts                 # SSRF protection
    └── http.ts                 # HTTP utilities
```

**Best Practices:**
- One handler per API endpoint
- Keep handlers thin (business logic in lib/)
- Each file under 500 lines
- Test coverage: 60%+ overall, 80%+ for new code
- Use TypeScript strict mode
- Implement proper error handling
- Log errors with context (never log secrets)
- Use structured logging

### Infrastructure

**File Organization:**
```
infra/environments/prd/
├── main.tf           # API Gateway, Lambda, EventBridge
├── auth.tf           # Cognito User Pool and clients
├── collection.tf     # Feed collection scheduling
├── storage.tf        # DynamoDB tables
├── frontend.tf       # S3, CloudFront distribution
├── variables.tf      # Input variables
├── outputs.tf        # Output values
└── terraform.tfvars  # Environment-specific values (gitignored)
```

**Best Practices:**
- Use Terraform modules for reusable components
- Separate resources by logical grouping
- Use descriptive resource names with environment prefix
- Tag all resources with Environment, Project, ManagedBy
- Use data sources for external resources
- Enable versioning on S3 buckets
- Enable point-in-time recovery on DynamoDB tables
- Use least-privilege IAM policies

---

## API Design

### Endpoint Convention

```
GET    /v1/health              # Health check (no auth)
GET    /v1/catalog             # List user's feeds
POST   /v1/catalog             # Add feed
DELETE /v1/catalog/{id}        # Remove feed
GET    /v1/catalog/count       # Get feed count
GET    /v1/articles            # List articles
POST   /v1/discover            # Discover feed from URL
POST   /v1/digest              # Generate AI digest
POST   /v1/chat                # AI chat
POST   /v1/chat/articles       # Get articles for chat context
GET    /v1/keys                # Get API keys (Cognito tokens)
```

### Authentication

- Use `Authorization: Bearer <token>` header
- Token = Cognito ID token (JWT)
- Validate token on every request
- Extract `sub` (user ID) from token claims
- Use user ID as partition key in DynamoDB

### Error Handling

**Standard Error Response:**
```json
{
  "error": "InvalidRequest",
  "message": "Feed URL is required"
}
```

**HTTP Status Codes:**
- `200` - Success
- `400` - Bad Request (client error)
- `401` - Unauthorized (missing or invalid token)
- `403` - Forbidden (valid token, insufficient permissions)
- `429` - Too Many Requests (rate limit exceeded)
- `500` - Internal Server Error (unexpected error)

### Rate Limiting

**Limits:**
- `/v1/chat`: 10 requests per hour per user
- `/v1/discover`: 20 requests per hour per user
- `/v1/catalog` (POST): 100 requests per day per user
- `/v1/digest`: 10 requests per day per user

**Rate Limit Response:**
```json
{
  "error": "RateLimitExceeded",
  "message": "Too many requests",
  "limit": 10,
  "resetAt": "2026-12-03T12:00:00Z"
}
```

---

## Database Schema

### DynamoDB Tables

**feeds-prd**
- Partition Key: `userId` (String)
- Sort Key: `feedId` (String)
- Attributes: `url`, `title`, `siteUrl`, `addedAt`, `lastFetchedAt`, `status`

**articles-prd**
- Partition Key: `userId#feedId` (String)
- Sort Key: `publishedAt#articleId` (String)
- Attributes: `title`, `url`, `summary`, `content`, `author`
- GSI: `userId-publishedAt-index` for user's recent articles

**rate-limits-prd**
- Partition Key: `scope` (String, e.g., `chat:user:123`)
- Sort Key: `timestamp` (Number, TTL)
- Attributes: `count`, `resetAt`

---

## Testing Strategy

### Unit Tests
- Test all lib/ functions
- Mock external dependencies (DynamoDB, Bedrock, Cognito)
- Use Jest with TypeScript

### Integration Tests
- Test API handlers with real AWS SDK calls (mocked)
- Test error handling paths
- Test rate limiting behavior

### E2E Tests (Manual)
- Test full user flow: sign up → add feed → chat
- Test on real AWS environment (dev/stag)

### Coverage Targets
- Overall: 60%+
- New code: 80%+
- Critical paths (auth, chat, feed collection): 80%+

---

## Deployment

### Environments
- `dev` - Development (auto-deploy on push to `develop` branch)
- `stag` - Staging (manual deploy, pre-production testing)
- `prd` - Production (manual deploy after stag verification)

### Deployment Flow
1. Run tests locally: `make test`
2. Commit and push to feature branch
3. Create PR, verify CI/CD checks
4. Merge to `main`
5. Deploy to `stag`: `cd infra/environments/stag && terraform apply`
6. Verify in staging
7. Deploy to `prd`: `cd infra/environments/prd && terraform apply`
8. Verify in production
9. Monitor CloudWatch logs and metrics

### Rollback
- Frontend: Invalidate CloudFront cache, revert S3 objects
- Backend: Redeploy previous Lambda version
- Infrastructure: `terraform apply` with previous state

---

## Monitoring

### Key Metrics
- API Gateway 4xx/5xx error rate
- Lambda duration and cold start rate
- DynamoDB throttled requests
- Cognito authentication errors
- Bedrock API errors and latency

### Alarms
- API error rate > 5% for 5 minutes
- Lambda errors > 10 in 5 minutes
- DynamoDB throttling > 0

### Logging
- Structured JSON logs
- Include `requestId`, `userId`, `operation`
- Never log tokens, passwords, or PII
- Use CloudWatch Log Insights for analysis

---

## Security

### Authentication Flow
1. User enters email
2. Backend generates magic link token
3. Email sent with magic link
4. User clicks link, frontend exchanges token for Cognito tokens
5. Frontend stores ID token in localStorage
6. All API requests include `Authorization: Bearer <token>` header

### Input Validation
- Validate all user inputs
- Use allowlists for enums
- Validate URLs against SSRF attacks
- Sanitize HTML/XML from feeds
- Validate email format

### Secrets Management
- Never commit secrets to git
- Use environment variables for secrets
- Use AWS Secrets Manager for sensitive values
- Rotate secrets regularly

---

## Performance

### Frontend Optimization
- Minify JS/CSS (manual or build step)
- Use CloudFront caching (1 hour for static assets)
- Lazy load images
- Use async/defer for scripts
- Optimize for Core Web Vitals

### Backend Optimization
- Use DynamoDB batch operations
- Implement response caching
- Optimize Lambda memory allocation
- Use Lambda layers for shared dependencies
- Minimize cold start impact (< 1s)

### Feed Collection
- Batch feed fetches (up to 10 concurrent)
- Use conditional requests (If-Modified-Since, If-None-Match)
- Cache parsed feeds
- Skip unchanged feeds

---

## Troubleshooting

### Common Issues

**Issue: Chat not working**
- Check Bedrock API quota
- Verify IAM permissions for Lambda
- Check rate limiting in DynamoDB

**Issue: Feed not updating**
- Check EventBridge rule enabled
- Verify Lambda execution role
- Check feed URL accessibility (SSRF protection)

**Issue: Authentication failing**
- Verify Cognito User Pool configuration
- Check token expiration
- Verify CORS headers

**Issue: High DynamoDB costs**
- Check for table scans (should use queries)
- Verify on-demand pricing enabled
- Check for unused GSIs

---

**Related guides:**
- [Unresolved steering reference: file:tech.md (outsideRoot)] - General technical practices
- [Unresolved steering reference: file:security-policies.md (outsideRoot)] - Security guidelines
- [Unresolved steering reference: file:deployment-workflow.md (outsideRoot)] - Deployment workflow
