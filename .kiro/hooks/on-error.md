# On-error Hook

Guidance when errors occur during development.

---

## Common Error Patterns

### AWS SDK Errors in Tests

**Error**: `Cannot find module '@aws-sdk/client-*'`

**Solution**:
```bash
cd backend
npm install
```

**Error**: `AWS SDK client not mocked`

**Solution**: Add mock setup:
```typescript
import { mockClient } from 'aws-sdk-client-mock';
const ddbMock = mockClient(DynamoDBDocumentClient);
beforeEach(() => ddbMock.reset());
```

See: `.kiro/steering/testing-rsspresso.md`

---

### TypeScript Compilation Errors

**Error**: `Cannot find name 'APIGatewayProxyEvent'`

**Solution**:
```bash
cd backend
npm install --save-dev @types/aws-lambda
```

**Error**: `Type 'X' is not assignable to type 'Y'`

**Solution**: Check strict type checking. Use type guards:
```typescript
if (typeof value === 'string') {
  // TypeScript knows value is string here
}
```

---

### Terraform Errors

**Error**: `Error acquiring state lock`

**Solution**:
```bash
# Wait 5 minutes for lock to release, or force unlock (if safe)
cd infra/environments/prd
terraform force-unlock <lock-id>
```

**Error**: `ValidationException: The provided key element does not match the schema`

**Solution**: Check DynamoDB table schema matches code expectations.

See: `docs/DYNAMODB-SCHEMA.md`

---

### Lambda Deployment Errors

**Error**: `ResourceConflictException: Function is being updated`

**Solution**: Wait 30 seconds, retry deployment.

**Error**: `Code size exceeds maximum allowed`

**Solution**: 
1. Remove unused dependencies
2. Use Lambda layers for large dependencies
3. Optimize bundle size

---

### Frontend Errors

**Error**: `CORS error when calling API`

**Solution**: Check API Gateway CORS configuration in `infra/environments/prd/main.tf`

**Error**: `Cognito token expired`

**Solution**: Implement token refresh logic or redirect to login.

---

## Troubleshooting Process

1. Read error message carefully
2. Check this hook for common patterns
3. Search project docs (`.kiro/steering/`, `docs/`)
4. Check CloudWatch Logs (for Lambda errors)
5. Consult AWS documentation
6. Ask Kiro for help with specific error

## Related Docs

- `.kiro/steering/rsspresso-architecture.md` - Architecture overview
- `.kiro/steering/testing-rsspresso.md` - Testing patterns
- `docs/TROUBLESHOOTING.md` - Detailed troubleshooting guide
