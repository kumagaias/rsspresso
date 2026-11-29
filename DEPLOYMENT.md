# rsspresso Deployment Summary

**Date**: 2026-11-29
**Status**: ✅ Deployed to Production

## Infrastructure

### AWS Resources

| Resource | Name/ID | Endpoint |
|---|---|---|
| Lambda Function | rsspresso-api-prod | https://czae5dulvzobcfcvz5urjgx75m0aqbdg.lambda-url.ap-northeast-1.on.aws/ |
| DynamoDB Table | rsspresso-prod | ap-northeast-1 |
| S3 Bucket | rsspresso-web-prod | ap-northeast-1 |
| CloudFront Distribution | E380GFUMC0E7HP | d23nrsy1nsaos6.cloudfront.net |
| Custom Domain (Web) | rsspresso.kumagaias.com | https://rsspresso.kumagaias.com |
| Custom Domain (API) | api.rsspresso.kumagaias.com | https://api.rsspresso.kumagaias.com |

### DNS Records

- `rsspresso.kumagaias.com` → CloudFront (A record alias to d23nrsy1nsaos6.cloudfront.net)
- `api.rsspresso.kumagaias.com` → CloudFront (A record alias to d23nrsy1nsaos6.cloudfront.net)
- ACM validation records for certificate

### Security

- API Key authentication (bcrypt hashed)
- CORS enabled for public access
- Reserved concurrency removed (minimum 10 unreserved required)
- Budget alert at $5/month
- SSL/TLS via ACM certificate
- No production dependency vulnerabilities

## Deployment Steps Completed

1. ✅ Built backend Lambda function (355KB bundled)
2. ✅ Fixed TypeScript compilation issues
3. ✅ Created Terraform infrastructure
4. ✅ Requested and validated ACM certificate
5. ✅ Deployed Lambda, DynamoDB, S3, CloudFront
6. ✅ Added DNS records for custom domains
7. ✅ Uploaded frontend to S3
8. ✅ Verified CloudFront distribution
9. ✅ Tested custom domain access

## API Endpoints

### Working

- ✅ `POST /v1/keys` - Generate API key
  ```bash
  curl -X POST https://api.rsspresso.kumagaias.com/v1/keys \
    -H "Content-Type: application/json"
  ```

### Not Yet Tested

- ⏳ `POST /mcp` - MCP JSON-RPC endpoint (authentication issue)
- ⏳ `GET /v1/catalog` - Public catalog API
- ⏳ `GET /v1/graveyard` - Public graveyard API

## Known Issues

1. **API Key Authentication** - User lookup logic needs fix
   - Issue: Authentication extracts userId from API key but they're separate UUIDs
   - Impact: Cannot authenticate MCP requests
   - Solution: Need to implement proper key-to-user mapping

2. **Empty Catalog** - No feeds in database yet
   - Issue: No scheduled fetching implemented
   - Impact: Catalog and graveyard endpoints return empty results
   - Solution: Manually add sample feeds or implement scheduled jobs

3. **No Tests** - Test suite not implemented
   - Early phase MVP, tests deferred
   - Using `--passWithNoTests` flag

## Verification Commands

```bash
# Test website
curl -I https://rsspresso.kumagaias.com/

# Test API key generation
curl -X POST https://api.rsspresso.kumagaias.com/v1/keys \
  -H "Content-Type: application/json"

# Test MCP endpoint (after auth fix)
curl -X POST https://api.rsspresso.kumagaias.com/mcp \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'

# Check CloudFront status
aws cloudfront get-distribution --id E380GFUMC0E7HP | jq -r '.Distribution.Status'

# Check Lambda logs
aws logs tail /aws/lambda/rsspresso-api-prod --since 10m --follow
```

## Cost Estimate

**Monthly Cost**: $0-5 (Free Tier)

- Lambda: Free (< 1M requests/month)
- DynamoDB: Free (< 25GB, < 25 RCU/WCU)
- S3: Free (< 5GB storage)
- CloudFront: Free (< 1TB transfer)
- ACM: Free (public certificates)
- Route53: ~$0.50/month (hosted zone)
- **Budget Alert**: $5/month (80% and 100% notifications)

## Next Steps

1. Fix API key authentication
2. Test all MCP tools end-to-end
3. Populate catalog with sample feeds
4. Implement feed health checking
5. Add scheduled feed fetching (EventBridge)
6. Implement resurrection logic
7. Add monitoring and alarms
8. Write unit and integration tests

## Rollback Plan

```bash
# Destroy all infrastructure
cd infra/environments/prod
terraform destroy

# Remove DNS records
aws route53 change-resource-record-sets \
  --hosted-zone-id Z07869662KYISKK7V91RO \
  --change-batch file://rollback-dns.json

# Delete ACM certificate
aws acm delete-certificate \
  --certificate-arn arn:aws:acm:us-east-1:843925270284:certificate/9ca09364-b134-46fb-a2f9-fc7c0857bf20 \
  --region us-east-1
```

---

**Deployed by**: Kiro AI Agent
**Repository**: https://github.com/yourusername/rsspresso
**Live Site**: https://rsspresso.kumagaias.com
