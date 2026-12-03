# RSSPresso Testing Standards

Testing conventions and patterns specific to RSSPresso project.

---

## Test Organization

### Directory Structure

```
backend/src/
├── handlers/
│   ├── chat.ts
│   ├── chat.test.ts           # Co-located with implementation
│   ├── articles.ts
│   └── articles.test.ts
└── lib/
    ├── auth.ts
    ├── auth.test.ts
    ├── dynamodb.ts
    └── dynamodb.test.ts
```

**Convention**: Test files are co-located with implementation files using `.test.ts` suffix.

---

## Test Structure

### AAA Pattern (Arrange-Act-Assert)

```typescript
describe('chatHandler', () => {
  it('should return AI response for valid request', async () => {
    // Arrange
    const event = createAPIGatewayEvent({
      body: JSON.stringify({ message: 'Hello' }),
      headers: { Authorization: 'Bearer valid-token' }
    });
    mockBedrockClient.on(InvokeModelCommand).resolves({
      body: createBedrockResponse('Hi there!')
    });

    // Act
    const response = await chatHandler(event);

    // Assert
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({
      response: 'Hi there!',
      usage: expect.any(Object)
    });
  });
});
```

---

## Mocking Patterns

### AWS SDK Mocking

Use `aws-sdk-client-mock` for mocking AWS services:

```typescript
import { mockClient } from 'aws-sdk-client-mock';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';

const ddbMock = mockClient(DynamoDBDocumentClient);

beforeEach(() => {
  ddbMock.reset();
});

it('should fetch user data from DynamoDB', async () => {
  ddbMock.on(GetCommand).resolves({
    Item: { userId: '123', email: 'user@example.com' }
  });

  const user = await getUser('123');
  
  expect(user).toEqual({ userId: '123', email: 'user@example.com' });
  expect(ddbMock.calls()).toHaveLength(1);
});
```

### Cognito Mocking

```typescript
import { mockClient } from 'aws-sdk-client-mock';
import { CognitoIdentityProviderClient, AdminGetUserCommand } from '@aws-sdk/client-cognito-identity-provider';

const cognitoMock = mockClient(CognitoIdentityProviderClient);

it('should verify Cognito user exists', async () => {
  cognitoMock.on(AdminGetUserCommand).resolves({
    Username: 'user@example.com',
    UserAttributes: [
      { Name: 'sub', Value: 'user-123' },
      { Name: 'email', Value: 'user@example.com' }
    ]
  });

  const user = await getCognitoUser('user@example.com');
  
  expect(user.sub).toBe('user-123');
});
```

### Bedrock Mocking

```typescript
import { mockClient } from 'aws-sdk-client-mock';
import { BedrockRuntimeClient, InvokeModelCommand } from '@aws-sdk/client-bedrock-runtime';

const bedrockMock = mockClient(BedrockRuntimeClient);

const createBedrockResponse = (content: string) => {
  return new TextEncoder().encode(JSON.stringify({
    type: 'message',
    content: [{ type: 'text', text: content }],
    usage: { input_tokens: 10, output_tokens: 20 }
  }));
};

it('should get AI response from Bedrock', async () => {
  bedrockMock.on(InvokeModelCommand).resolves({
    body: createBedrockResponse('This is an AI response')
  });

  const response = await getAIResponse('User question');
  
  expect(response).toBe('This is an AI response');
});
```

---

## Test Helpers

### API Gateway Event Factory

```typescript
export function createAPIGatewayEvent(options: {
  body?: string;
  headers?: Record<string, string>;
  pathParameters?: Record<string, string>;
  queryStringParameters?: Record<string, string>;
}): APIGatewayProxyEvent {
  return {
    body: options.body || null,
    headers: options.headers || {},
    pathParameters: options.pathParameters || null,
    queryStringParameters: options.queryStringParameters || null,
    httpMethod: 'POST',
    path: '/test',
    requestContext: {
      requestId: 'test-request-id',
      accountId: '123456789012',
      stage: 'test',
      requestTime: new Date().toISOString(),
      requestTimeEpoch: Date.now(),
      identity: {} as any,
      protocol: 'HTTP/1.1',
      resourcePath: '/test',
      authorizer: null
    } as any,
    isBase64Encoded: false,
    resource: '/test',
    stageVariables: null,
    multiValueHeaders: {},
    multiValueQueryStringParameters: null
  };
}
```

### JWT Token Factory

```typescript
export function createValidToken(userId: string = 'test-user-123'): string {
  // Note: In real tests, use a proper JWT library or mock token validation
  return Buffer.from(JSON.stringify({
    sub: userId,
    email: 'test@example.com',
    exp: Math.floor(Date.now() / 1000) + 3600
  })).toString('base64');
}
```

---

## Coverage Targets

### Overall Coverage
- **Target**: 60%+ overall
- **New code**: 80%+
- **Critical paths**: 80%+ (auth, chat, feed collection)

### Per-Component Targets

| Component | Coverage Target | Priority |
|-----------|----------------|----------|
| `lib/auth.ts` | 90%+ | Critical |
| `lib/cognito.ts` | 80%+ | Critical |
| `lib/chat-ai.ts` | 80%+ | Critical |
| `lib/dynamodb.ts` | 70%+ | High |
| `lib/feed-parser.ts` | 80%+ | High |
| `handlers/*` | 60%+ | Medium |
| `lib/ssrf.ts` | 90%+ | Critical |
| `lib/rateLimit.ts` | 80%+ | High |

---

## Test Categories

### Unit Tests

**Purpose**: Test individual functions in isolation.

**Examples:**
- `lib/auth.test.ts` - Token validation, user ID extraction
- `lib/feed-parser.test.ts` - RSS/Atom parsing
- `lib/ssrf.test.ts` - SSRF protection validation

**Run**: `npm test`

### Integration Tests

**Purpose**: Test multiple components together.

**Examples:**
- `handlers/chat.test.ts` - Chat handler with mocked Bedrock
- `handlers/catalog.test.ts` - Catalog handler with mocked DynamoDB
- `index.test.ts` - API Gateway routing

**Run**: `npm test` (included in unit tests)

### E2E Tests (Manual)

**Purpose**: Test full user workflows on real infrastructure.

**Checklist:**
- [ ] Sign up with email
- [ ] Verify magic link login
- [ ] Add RSS feed
- [ ] View articles
- [ ] Chat with AI
- [ ] Generate digest
- [ ] Remove feed
- [ ] Logout

**Environment**: Use `stag` environment for E2E testing before production deployment.

---

## Common Test Patterns

### Testing Error Handling

```typescript
it('should return 401 for missing authorization header', async () => {
  const event = createAPIGatewayEvent({ body: '{}' });
  
  const response = await chatHandler(event);
  
  expect(response.statusCode).toBe(401);
  expect(JSON.parse(response.body)).toEqual({
    error: 'Unauthorized',
    message: 'Missing authorization header'
  });
});
```

### Testing Rate Limiting

```typescript
it('should return 429 when rate limit exceeded', async () => {
  const event = createAPIGatewayEvent({
    body: JSON.stringify({ message: 'Hello' }),
    headers: { Authorization: 'Bearer valid-token' }
  });
  
  // Mock rate limit exceeded
  ddbMock.on(GetCommand).resolves({
    Item: { 
      scope: 'chat:user-123',
      count: 10,
      resetAt: Date.now() + 3600000
    }
  });
  
  const response = await chatHandler(event);
  
  expect(response.statusCode).toBe(429);
  expect(JSON.parse(response.body).error).toBe('RateLimitExceeded');
});
```

### Testing Input Validation

```typescript
it('should return 400 for invalid URL', async () => {
  const event = createAPIGatewayEvent({
    body: JSON.stringify({ url: 'not-a-url' }),
    headers: { Authorization: 'Bearer valid-token' }
  });
  
  const response = await discoverHandler(event);
  
  expect(response.statusCode).toBe(400);
  expect(JSON.parse(response.body)).toEqual({
    error: 'InvalidRequest',
    message: 'Invalid URL format'
  });
});
```

### Testing SSRF Protection

```typescript
it('should block private IP addresses', async () => {
  const privateUrls = [
    'http://localhost/feed.xml',
    'http://127.0.0.1/feed.xml',
    'http://192.168.1.1/feed.xml',
    'http://10.0.0.1/feed.xml'
  ];
  
  for (const url of privateUrls) {
    expect(() => validateFeedUrl(url)).toThrow('Private IP addresses are not allowed');
  }
});
```

---

## Running Tests

### Commands

```bash
# Run all tests
npm test

# Run tests with coverage
npm test -- --coverage

# Run specific test file
npm test -- chat.test.ts

# Run tests in watch mode
npm test -- --watch

# Run tests with verbose output
npm test -- --verbose
```

### Pre-commit Hook

Tests are automatically run before every commit via pre-commit hook.

**Location**: `.git/hooks/pre-commit`

```bash
#!/bin/sh
make test-unit
```

---

## Best Practices

### Do's
- ✅ Test behavior, not implementation
- ✅ Use descriptive test names (`should return 401 for missing auth`)
- ✅ Mock external dependencies (AWS services)
- ✅ Test error paths
- ✅ Test edge cases (empty strings, null values, large inputs)
- ✅ Keep tests independent (no shared state)
- ✅ Clean up mocks in `beforeEach`/`afterEach`

### Don'ts
- ❌ Don't test private functions directly (test through public API)
- ❌ Don't rely on test execution order
- ❌ Don't use real AWS services in unit tests
- ❌ Don't share state between tests
- ❌ Don't write flaky tests (non-deterministic behavior)
- ❌ Don't skip tests (fix or remove them)

---

## Troubleshooting

### Issue: Tests failing with AWS SDK errors

**Solution**: Ensure all AWS SDK clients are mocked:

```typescript
import { mockClient } from 'aws-sdk-client-mock';

const ddbMock = mockClient(DynamoDBDocumentClient);
const cognitoMock = mockClient(CognitoIdentityProviderClient);
const bedrockMock = mockClient(BedrockRuntimeClient);

beforeEach(() => {
  ddbMock.reset();
  cognitoMock.reset();
  bedrockMock.reset();
});
```

### Issue: Coverage not meeting target

**Solution**: 
1. Run `npm test -- --coverage` to see uncovered lines
2. Add tests for untested branches
3. Focus on critical paths first (auth, chat, feed collection)

### Issue: Slow tests

**Solution**:
1. Check for unnecessary async operations
2. Mock external services properly
3. Avoid real HTTP requests
4. Use Jest's `--maxWorkers` flag to parallelize

---

**Related guides:**
- [Unresolved steering reference: file:testing-standards.md (outsideRoot)] - General testing standards
- [Unresolved steering reference: file:rsspresso-architecture.md (resolved)] - RSSPresso architecture
