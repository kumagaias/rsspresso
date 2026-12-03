# RSSPresso Troubleshooting Guide

Common issues and solutions for RSSPresso development and operations.

---

## Development Issues

### Tests Failing

**Issue: AWS SDK mock not working**
```
Error: Cannot find module '@aws-sdk/client-dynamodb'
```

**Solution:**
```bash
cd backend
npm install
```

**Issue: Mock client not resetting between tests**

**Solution:**
```typescript
import { mockClient } from 'aws-sdk-client-mock';

const ddbMock = mockClient(DynamoDBDocumentClient);

beforeEach(() => {
  ddbMock.reset(); // Important!
});
```

### TypeScript Errors

**Issue: Type mismatch in Lambda handler**

**Solution:**
Check `@types/aws-lambda` is installed:
```bash
cd backend
npm install --save-dev @types/aws-lambda
```

**Issue: "Property does not exist on type" error**

**Solution:**
Add proper type guards or type assertions:
```typescript
if (event.body) {
  const data = JSON.parse(event.body);
  // Now TypeScript knows event.body is not null
}
```

### Terraform Issues

**Issue: State lock error**
```
Error acquiring state lock
```

**Solution:**
Wait 5 minutes for auto-release, or force unlock (carefully):
```bash
cd infra/environments/prd
terraform force-unlock <LOCK_ID>
```

**Issue: Resource already exists**

**Solution:**
Import existing resource into Terraform state:
```bash
terraform import aws_dynamodb_table.feeds feeds-prd
```

---

## Production Issues

### Authentication Issues

**Issue: "Invalid token" error**

**Possible causes:**
1. Token expired (1 hour TTL)
2. Token from wrong Cognito User Pool
3. Token signature invalid

**Solutions:**
- Check token expiration in browser DevTools
- Verify Cognito User Pool ID in environment variables
- Try re-login to get fresh token

**Issue: Magic login email not received**

**Possible causes:**
1. Email in spam folder
2. SES sending limit reached
3. Email address not verified (sandbox mode)

**Solutions:**
- Check CloudWatch logs for SES errors
- Verify SES sending limits
- If in sandbox, verify recipient email in SES console

### API Errors

**Issue: 500 Internal Server Error**

**Debug steps:**
1. Check CloudWatch logs:
```bash
aws logs tail /aws/lambda/rsspresso-api-prd --follow
```

2. Look for error patterns:
- DynamoDB access denied → IAM role issue
- Bedrock quota exceeded → Rate limit reached
- Timeout → Lambda needs more memory/time

**Issue: 429 Too Many Requests**

**Cause:** Rate limit exceeded

**Solution:**
- Wait for rate limit window to reset
- Check DynamoDB rate-limits table for reset time
- Adjust rate limits if needed (in code)

**Issue: CORS error in browser**

**Cause:** API Gateway CORS configuration

**Solution:**
Check `infra/environments/prd/main.tf`:
```hcl
response_parameters = {
  "method.response.header.Access-Control-Allow-Origin" = "'*'"
}
```

### Feed Collection Issues

**Issue: Feeds not updating**

**Debug steps:**
1. Check EventBridge rule is enabled
2. Verify Lambda execution role has DynamoDB permissions
3. Check feed URL is accessible (not behind SSRF protection)
4. Look for errors in CloudWatch logs

**Issue: "SSRF protection: private IP blocked"**

**Cause:** Feed URL points to private IP

**Solution:**
This is intentional security protection. If legitimate:
- Use public domain name instead of IP
- Add exception in `lib/ssrf.ts` (carefully)

### Bedrock Chat Issues

**Issue: "Model quota exceeded"**

**Cause:** Bedrock API rate limit reached

**Solution:**
- Wait for quota reset
- Request quota increase in AWS Console
- Implement more aggressive rate limiting

**Issue: Chat returns empty response**

**Debug steps:**
1. Check Bedrock invocation in CloudWatch logs
2. Verify model ID is correct (Claude 3.5 Sonnet)
3. Check IAM permissions for Bedrock access
4. Verify message format matches Bedrock API spec

---

## Database Issues

### DynamoDB

**Issue: "ProvisionedThroughputExceededException"**

**Cause:** Too many reads/writes

**Solution:**
- Switch to on-demand billing mode
- Increase provisioned capacity
- Implement exponential backoff

**Issue: Items not found in query**

**Common mistakes:**
1. Using wrong partition key
2. Scanning instead of querying
3. Case-sensitive key mismatch

**Solution:**
Verify query uses correct keys:
```typescript
await ddb.query({
  TableName: 'feeds-prd',
  KeyConditionExpression: 'userId = :userId',
  ExpressionAttributeValues: {
    ':userId': userId  // Must match exactly
  }
});
```

---

## Infrastructure Issues

### Lambda

**Issue: Cold start timeout**

**Cause:** Lambda initialization takes too long

**Solutions:**
- Increase Lambda memory (also increases CPU)
- Use provisioned concurrency for critical functions
- Optimize imports (lazy load heavy dependencies)

**Issue: "Function code is too large"**

**Solutions:**
- Use Lambda layers for dependencies
- Remove unused dependencies
- Use ECR for container images (current approach)

### CloudFront

**Issue: Old content served after deployment**

**Cause:** CloudFront cache

**Solution:**
Invalidate cache:
```bash
aws cloudfront create-invalidation \
  --distribution-id <DIST_ID> \
  --paths "/*"
```

**Issue: 403 Forbidden on S3 origin**

**Cause:** S3 bucket policy or CloudFront OAI misconfigured

**Solution:**
Check `infra/environments/prd/frontend.tf`:
- Verify OAI configuration
- Check bucket policy allows CloudFront access

---

## Monitoring and Debugging

### CloudWatch Logs

**View Lambda logs:**
```bash
# Tail logs
aws logs tail /aws/lambda/rsspresso-api-prd --follow

# Search for errors
aws logs filter-log-events \
  --log-group-name /aws/lambda/rsspresso-api-prd \
  --filter-pattern "ERROR"
```

### CloudWatch Insights Queries

**Find all errors in last hour:**
```
fields @timestamp, @message
| filter @message like /ERROR/
| sort @timestamp desc
| limit 100
```

**Track API latency:**
```
fields @timestamp, duration
| stats avg(duration), max(duration), min(duration)
```

---

## Getting Help

### Internal Resources
- `.kiro/steering/rsspresso-architecture.md` - Architecture docs
- `docs/` - Detailed documentation
- `history/` - Development history and decisions

### External Resources
- AWS Lambda docs: https://docs.aws.amazon.com/lambda
- Bedrock API: https://docs.aws.amazon.com/bedrock
- DynamoDB best practices: https://docs.aws.amazon.com/dynamodb

### Ask Kiro

Include relevant context:
```
#rsspresso-architecture #rsspresso-troubleshooting
Error: [paste error message]
Context: [what you were doing]
Logs: [relevant CloudWatch logs]
```

---

## Preventive Measures

### Code Quality
- Run `make test` before every commit
- Review Terraform plans carefully
- Use type safety (TypeScript strict mode)

### Security
- Never commit secrets
- Rotate credentials regularly
- Review IAM policies for least privilege

### Monitoring
- Set up CloudWatch alarms
- Monitor costs (AWS Cost Explorer)
- Track key metrics (error rates, latency)

---

**Related guides:**
- `.kiro/hooks/on-error.md` - Error handling hooks
- `.kiro/steering/rsspresso-deployment.md` - Deployment procedures
