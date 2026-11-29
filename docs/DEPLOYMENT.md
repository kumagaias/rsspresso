# Deployment Guide

This guide walks you through deploying rsspresso to AWS.

## Prerequisites

1. **AWS Account** with admin access
2. **AWS CLI** configured (`aws configure`)
3. **Terraform** 1.17+ installed (`mise install`)
4. **Node.js** 26+ installed (`mise install`)
5. **Domain**: `kumagaias.com` (or your own domain)

## Pre-deployment Checklist

- [ ] AWS credentials configured
- [ ] Domain DNS managed by Route53 (or manual DNS access)
- [ ] Email address ready for budget alerts
- [ ] `.tool-versions` tools installed (`mise install`)

## Step 1: Configure Terraform Variables

```bash
cd infra/environments/prd
cp terraform.tfvars.example terraform.tfvars
```

Edit `terraform.tfvars`:

```hcl
aws_region = "ap-northeast-1"  # Your preferred region
alert_email = "your-email@example.com"  # For budget alerts
```

## Step 2: Build Lambda Functions

```bash
# From project root
make build
```

This creates:
- `infra/environments/prd/lambda.zip` (API Lambda)
- `infra/environments/prd/scheduler.zip` (Scheduled tasks)

## Step 3: Deploy Infrastructure

```bash
make deploy-prd
```

This will:
1. Run tests
2. Initialize Terraform
3. Show deployment plan
4. Apply infrastructure changes (after confirmation)

Expected resources:
- DynamoDB table
- 2 Lambda functions (API + Scheduler)
- Lambda Function URL
- S3 bucket for static website
- CloudFront distribution
- ACM certificate (pending validation)
- EventBridge schedules (3)
- IAM roles and policies
- Budget alert

**Note**: Initial deployment takes ~5-10 minutes.

## Step 4: DNS Validation for ACM Certificate

After deployment, Terraform outputs DNS validation records:

```bash
cd infra/environments/prd
terraform output acm_certificate_validation
```

### Option A: Route53 (Automated)

If your domain is in Route53, add these records:

```bash
# Get validation records
terraform output -json acm_certificate_validation | jq .

# Add to kumagaias-com-infra (if using separate infra repo)
# Or create records manually in Route53 console
```

### Option B: Manual DNS

Add CNAME records to your DNS provider:

```
Name: _abc123.rsspresso.kumagaias.com
Type: CNAME
Value: _xyz456.acm-validations.aws.
```

**Wait for validation**: 5-30 minutes. Check status:

```bash
aws acm describe-certificate \
  --certificate-arn $(terraform output -raw acm_certificate_arn) \
  --region us-east-1 \
  --query 'Certificate.Status'
```

## Step 5: Add DNS Records for Domains

After ACM validation, add A/AAAA records for your domains:

### Route53 Example

```hcl
# rsspresso.kumagaias.com -> CloudFront
resource "aws_route53_record" "rsspresso" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "rsspresso.kumagaias.com"
  type    = "A"

  alias {
    name                   = aws_cloudfront_distribution.main.domain_name
    zone_id                = aws_cloudfront_distribution.main.hosted_zone_id
    evaluate_target_health = false
  }
}

# api.rsspresso.kumagaias.com -> CloudFront
resource "aws_route53_record" "api" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "api.rsspresso.kumagaias.com"
  type    = "A"

  alias {
    name                   = aws_cloudfront_distribution.main.domain_name
    zone_id                = aws_cloudfront_distribution.main.hosted_zone_id
    evaluate_target_health = false
  }
}
```

Get CloudFront domain:

```bash
terraform output cloudfront_domain
```

## Step 6: Deploy Frontend

Upload static website to S3:

```bash
# From project root
aws s3 sync frontend/ s3://rsspresso-web-prd/ \
  --exclude "*.md" \
  --exclude ".DS_Store"
```

Verify upload:

```bash
aws s3 ls s3://rsspresso-web-prd/
```

## Step 7: Test Deployment

### Test Lambda Function URL (Direct)

```bash
# Get Lambda URL
LAMBDA_URL=$(cd infra/environments/prd && terraform output -raw lambda_function_url)

# Test health endpoint
curl "$LAMBDA_URL/v1/catalog"
```

### Test CloudFront (After DNS propagation)

```bash
# Wait for DNS propagation (5-30 minutes)
dig rsspresso.kumagaias.com

# Test website
curl https://rsspresso.kumagaias.com/

# Test API
curl https://api.rsspresso.kumagaias.com/v1/catalog
```

### Test MCP Endpoint

```bash
# Generate API key
curl -X POST https://api.rsspresso.kumagaias.com/v1/keys

# Test MCP with API key
curl -X POST https://api.rsspresso.kumagaias.com/mcp \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/list"
  }'
```

## Step 8: Configure Kiro

Add to `~/.kiro/settings/mcp.json`:

```json
{
  "mcpServers": {
    "rsspresso": {
      "url": "https://api.rsspresso.kumagaias.com/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_API_KEY"
      }
    }
  }
}
```

Restart Kiro and test:

```
Ask Kiro: "Search rsspresso catalog for rust programming feeds"
```

## Monitoring

### CloudWatch Logs

```bash
# API Lambda logs
aws logs tail /aws/lambda/rsspresso-api-prd --follow

# Scheduler Lambda logs
aws logs tail /aws/lambda/rsspresso-scheduler-prd --follow
```

### DynamoDB Metrics

```bash
# Check table metrics
aws dynamodb describe-table --table-name rsspresso-prd \
  --query 'Table.{Items:ItemCount,Size:TableSizeBytes}'
```

### Cost Monitoring

Check AWS Budgets in console or:

```bash
aws budgets describe-budget \
  --account-id $(aws sts get-caller-identity --query Account --output text) \
  --budget-name rsspresso-monthly
```

## Scheduled Tasks

The following tasks run automatically:

| Task | Schedule | Purpose |
|------|----------|---------|
| `fetch-feeds` | Hourly | Fetch all subscribed feeds |
| `health-check` | Daily 2 AM UTC | Check feed health status |
| `resurrect-feeds` | Daily 3 AM UTC | Attempt to resurrect dead feeds |

View scheduler logs:

```bash
aws logs tail /aws/lambda/rsspresso-scheduler-prd --follow
```

## Updating Deployment

After code changes:

```bash
# 1. Build new Lambda packages
make build

# 2. Apply changes
cd infra/environments/prd
terraform apply

# 3. Upload new frontend (if changed)
aws s3 sync frontend/ s3://rsspresso-web-prd/

# 4. Invalidate CloudFront cache (if needed)
DISTRIBUTION_ID=$(terraform output -raw cloudfront_distribution_id)
aws cloudfront create-invalidation \
  --distribution-id $DISTRIBUTION_ID \
  --paths "/*"
```

## Rollback

If deployment fails:

```bash
# 1. Check Terraform state
cd infra/environments/prd
terraform show

# 2. Destroy specific resource
terraform destroy -target=aws_lambda_function.api

# 3. Or destroy everything
terraform destroy
```

## Troubleshooting

### ACM Certificate Stuck in "Pending Validation"

- Check DNS records are correct
- Wait 30 minutes
- Check NS records for your domain
- Try `dig _validation.rsspresso.kumagaias.com CNAME`

### Lambda Function URL Returns 500

- Check Lambda logs: `aws logs tail /aws/lambda/rsspresso-api-prd`
- Verify DynamoDB table exists
- Check IAM permissions

### CloudFront Returns 403

- Check S3 bucket policy
- Verify OAC is configured correctly
- Check CloudFront cache behavior paths

### MCP Connection Fails in Kiro

- Verify API key is valid
- Test endpoint with curl first
- Check CORS headers
- Verify JSON-RPC format

## Cost Estimates

**AWS Free Tier (First 12 months):**
- Lambda: 1M requests/month free
- DynamoDB: 25 GB storage + 25 RCU/WCU free
- S3: 5 GB storage + 20,000 GET requests free
- CloudFront: 1 TB data transfer free

**After Free Tier:**
- Lambda: ~$0.20 per 1M requests
- DynamoDB: ~$1.25 per GB/month
- S3: ~$0.023 per GB/month
- CloudFront: ~$0.085 per GB (first 10 TB)

**Budgets Alert**: Email notification at $4 (80%) and $5 (100%)

## Security Notes

- API keys hashed with bcrypt (cost factor 12)
- SSRF protection blocks private IPs
- CORS restricted to known origins
- Lambda has minimal IAM permissions
- CloudFront uses TLS 1.2+
- No public S3 access (OAC only)

## Clean Up

To destroy all resources:

```bash
cd infra/environments/prd
terraform destroy
```

**Note**: This deletes all data permanently. Export important data first.

## Next Steps

1. Populate catalog with feeds: `make seed-catalog` (TODO)
2. Create demo feeds for resurrection showcase
3. Monitor logs and metrics
4. Adjust EventBridge schedules if needed
5. Create CloudWatch dashboards

## Support

- **GitHub Issues**: https://github.com/yourusername/rsspresso/issues
- **Documentation**: https://github.com/yourusername/rsspresso/docs
- **MCP Docs**: https://modelcontextprotocol.io/

---

**Last Updated**: 2026-11-29
