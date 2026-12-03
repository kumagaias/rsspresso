# Kiro Workflows for RSSPresso

Common development workflows using Kiro AI agent.

---

## Workflow: Adding a New API Endpoint

### Step 1: Design (with Architecture Context)

```
#rsspresso-architecture
Add a new endpoint: GET /v1/feeds/{feedId}/stats
Returns: article count, last updated, fetch status
```

**Kiro will:**
1. Review architecture guidelines
2. Suggest API design following project conventions
3. Propose response format and error handling
4. Consider authentication and rate limiting

### Step 2: Implementation

```
Implement the /v1/feeds/{feedId}/stats endpoint
```

**Kiro will:**
1. Create handler in `backend/src/handlers/feed-stats.ts`
2. Add route in `backend/src/index.ts`
3. Implement DynamoDB query in `lib/dynamodb.ts` (if needed)
4. Follow 500-line file limit
5. Add proper error handling and logging

### Step 3: Testing

```
#testing-rsspresso
Add tests for feed-stats handler
```

**Kiro will:**
1. Create `backend/src/handlers/feed-stats.test.ts`
2. Mock DynamoDB calls
3. Test success, error, and edge cases
4. Follow testing patterns from project standards
5. Ensure 80%+ coverage for new code

### Step 4: Documentation

```
Update API documentation for feed-stats endpoint
```

**Kiro will:**
1. Update `docs/API.md` with endpoint details
2. Add example requests/responses
3. Document error codes
4. Update architecture docs if needed

### Step 5: Commit & Push

```
Commit and push changes
```

**Kiro will:**
1. Run tests via pre-commit hook
2. Create descriptive commit message
3. Push to current branch
4. Suggest creating PR if on feature branch

---

## Workflow: Fixing a Bug

### Step 1: Reproduce

```
The chat endpoint returns 500 when message is empty
Can you reproduce and fix?
```

**Kiro will:**
1. Read `backend/src/handlers/chat.ts`
2. Identify the issue
3. Check existing tests
4. Reproduce the bug in a test

### Step 2: Write Failing Test

```
#testing-rsspresso
Add a test for empty message in chat handler
```

**Kiro will:**
1. Add test case in `chat.test.ts`
2. Verify test fails (reproduces bug)
3. Follow testing standards

### Step 3: Fix

```
Fix the empty message handling
```

**Kiro will:**
1. Add input validation
2. Return 400 Bad Request for empty message
3. Update error message
4. Verify test now passes

### Step 4: Verify

```
Run all tests to ensure no regression
```

**Kiro will:**
1. Execute `npm test`
2. Check coverage impact
3. Verify no other tests broken

---

## Workflow: Improving Test Coverage

### Step 1: Check Coverage

```
Show me test coverage for lib/auth.ts
```

**Kiro will:**
1. Run `npm test -- --coverage lib/auth.ts`
2. Identify uncovered lines
3. Suggest missing test cases

### Step 2: Add Tests

```
#testing-rsspresso
Add tests for uncovered branches in lib/auth.ts
```

**Kiro will:**
1. Add tests for error paths
2. Test edge cases (expired tokens, malformed JWT)
3. Mock Cognito responses
4. Follow project testing patterns

### Step 3: Verify

```
Verify auth.ts coverage is now 90%+
```

**Kiro will:**
1. Run coverage report
2. Confirm target met
3. Suggest any remaining gaps

---

## Workflow: Deploying to Production

### Step 1: Verify Tests

```
Run full test suite before deployment
```

**Kiro will:**
1. Execute `make test`
2. Check unit tests (94 tests)
3. Run security audit (`npm audit`)
4. Report any failures

### Step 2: Review Changes

```
Show me all changes since last deployment
```

**Kiro will:**
1. Run `git log origin/main..HEAD`
2. Summarize commit messages
3. Highlight breaking changes
4. Check for sensitive data in commits

### Step 3: Deploy Infrastructure

```
#rsspresso-architecture
Deploy infrastructure changes to production
```

**Kiro will:**
1. Navigate to `infra/environments/prd/`
2. Run `terraform plan`
3. Show planned changes
4. Wait for confirmation before `terraform apply`

### Step 4: Deploy Application

```
Deploy backend Lambda and frontend to production
```

**Kiro will:**
1. Run Terraform apply (if not done in Step 3)
2. Wait for Lambda deployment
3. Upload frontend to S3
4. Invalidate CloudFront cache
5. Verify deployment success

### Step 5: Smoke Test

```
Run production smoke tests
```

**Kiro will:**
1. Test health endpoint
2. Verify authentication flow
3. Test critical endpoints (chat, catalog)
4. Check CloudWatch logs for errors

---

## Workflow: Investigating Production Issue

### Step 1: Check Logs

```
Check CloudWatch logs for errors in the last hour
```

**Kiro will:**
1. Use AWS CLI or console instructions
2. Filter for ERROR level
3. Group by error type
4. Identify patterns

### Step 2: Diagnose

```
#rsspresso-architecture
Chat endpoint has high latency - investigate
```

**Kiro will:**
1. Check CloudWatch metrics (Lambda duration)
2. Review DynamoDB query patterns
3. Check Bedrock API latency
4. Identify bottleneck

### Step 3: Fix

```
Optimize the identified bottleneck
```

**Kiro will:**
1. Implement fix (caching, query optimization, etc.)
2. Add tests for optimization
3. Verify improvement locally
4. Prepare deployment plan

### Step 4: Deploy Fix

```
Deploy hotfix to production
```

**Kiro will:**
1. Create hotfix branch
2. Commit fix with clear message
3. Run tests
4. Deploy to production
5. Verify fix in CloudWatch

---

## Workflow: Refactoring

### Step 1: Identify Target

```
The chat.ts handler is 350 lines - should we refactor?
```

**Kiro will:**
1. Read `backend/src/handlers/chat.ts`
2. Analyze complexity
3. Suggest refactoring plan (split into smaller functions/files)
4. Confirm before proceeding

### Step 2: Plan

```
#rsspresso-architecture
Create refactoring plan for chat handler
```

**Kiro will:**
1. Identify logical separation points
2. Propose new file structure
3. Ensure backward compatibility
4. Plan test updates

### Step 3: Execute

```
Refactor chat handler according to plan
```

**Kiro will:**
1. Create new files (if needed)
2. Move code incrementally
3. Update imports
4. Ensure tests still pass after each step

### Step 4: Verify

```
Verify all tests pass and coverage maintained
```

**Kiro will:**
1. Run full test suite
2. Check coverage didn't decrease
3. Run integration tests
4. Suggest any new tests needed

---

## Workflow: Adding a New Feature

### Step 1: Specification

```
Create spec for feed filtering by tag feature
```

**Kiro will:**
1. Create `.kiro/specs/feature/feed-tags.md`
2. Define requirements
3. Design API changes
4. Plan database schema changes
5. Wait for approval

### Step 2: Design Review

```
#rsspresso-architecture
Review feed tags design - any issues?
```

**Kiro will:**
1. Check against architecture principles
2. Verify DynamoDB design is optimal
3. Consider rate limiting needs
4. Suggest improvements

### Step 3: Implementation

```
Implement feed tags feature from spec
```

**Kiro will:**
1. Update DynamoDB schema (Terraform)
2. Add backend handlers
3. Update frontend UI
4. Add tests for all components
5. Update documentation

### Step 4: Testing

```
#testing-rsspresso
Add comprehensive tests for feed tags
```

**Kiro will:**
1. Unit tests for backend logic
2. Integration tests for API
3. Manual E2E test checklist
4. Ensure 80%+ coverage

### Step 5: Documentation

```
Document feed tags feature
```

**Kiro will:**
1. Update `README.md`
2. Update API documentation
3. Add usage examples
4. Update architecture docs

---

## Tips

### Context Management

**Include relevant steering:**
```
#rsspresso-architecture #testing-rsspresso
Your task here
```

**Reference specific files:**
```
Check backend/src/handlers/chat.ts for similar pattern
```

### Iterative Development

**Start small:**
```
Implement just the GET endpoint first
```

**Then expand:**
```
Now add POST, PUT, DELETE endpoints
```

### Verification

**Always verify after changes:**
```
Run tests and show me the results
```

**Check specific aspects:**
```
Verify DynamoDB queries are using keys, not scans
```

---

## Related Docs

- `.kiro/steering/rsspresso-architecture.md` - Architecture guidelines
- `.kiro/steering/testing-rsspresso.md` - Testing patterns
- `docs/API.md` - API documentation
- `README.md` - Project overview
