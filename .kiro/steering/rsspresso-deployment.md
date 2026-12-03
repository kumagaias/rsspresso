# RSSPresso Deployment Guide

Deployment procedures and best practices for RSSPresso.

---

## Deployment Environments

### Production (prd)
- **URL**: https://rsspresso.kumagaias.com
- **Region**: us-east-1
- **Auto-deploy**: No (manual only)
- **Approval**: Required before terraform apply

### Staging (stag)
- **URL**: https://stag.rsspresso.kumagaias.com (if exists)
- **Region**: us-east-1
- **Auto-deploy**: No (manual only)
- **Purpose**: Pre-production testing

---

## Deployment Workflow

### 1. Pre-deployment Checks

```bash
# Run all tests
make test

# Check security
cd backend && npm audit

# Verify TypeScript compilation
cd backend && npx tsc --noEmit

# Review changes since last deployment
git log origin/main..HEAD --oneline
```

### 2. Backend Deployment

**Build and push container:**
```bash
cd backend
./scripts/push-container-image.sh
```

**Deploy Lambda:**
```bash
cd infra/environments/prd
terraform plan
# Review changes carefully
terraform apply
```

### 3. Frontend Deployment

**Upload to S3:**
```bash
cd infra/environments/prd
terraform apply  # Updates S3 bucket with frontend files
```

**Invalidate CloudFront cache:**
```bash
aws cloudfront create-invalidation \
  --distribution-id <DISTRIBUTION_ID> \
  --paths "/*"
```

### 4. Post-deployment Verification

**Health check:**
```bash
curl https://api.rsspresso.kumagaias.com/v1/health
```

**Test authentication:**
- Visit https://rsspresso.kumagaias.com
- Try login flow
- Verify token generation

**Test core features:**
- Add RSS feed
- Fetch articles
- Use AI chat
- Check feed collection (wait for scheduled run)

**Monitor logs:**
```bash
# Check CloudWatch logs for errors
aws logs tail /aws/lambda/rsspresso-api-prd --follow
```

---

## Rollback Procedure

### If deployment fails:

**Backend rollback:**
```bash
cd infra/environments/prd
# Revert to previous Lambda version
terraform state pull > backup.tfstate
# Restore previous Terraform state or redeploy previous container
```

**Frontend rollback:**
```bash
# Revert S3 objects to previous version (if versioning enabled)
aws s3api list-object-versions --bucket rsspresso-frontend-prd

# Restore specific file
aws s3api get-object \
  --bucket rsspresso-frontend-prd \
  --key index.html \
  --version-id <VERSION_ID> \
  index.html
```

---

## Infrastructure Changes

### Adding New Resources

1. Update Terraform files in `infra/environments/prd/`
2. Run `terraform plan` to preview changes
3. Review resource names, IAM policies, costs
4. Get approval for production changes
5. Run `terraform apply`
6. Verify resource creation in AWS Console
7. Update documentation

### Modifying Existing Resources

**Safe changes:**
- Environment variables
- Lambda memory/timeout
- DynamoDB auto-scaling settings
- CloudFront cache settings

**Risky changes (require extra caution):**
- Database schema changes
- IAM role modifications
- API Gateway route changes
- Cognito User Pool configuration

**Destructive changes (avoid in production):**
- Deleting DynamoDB tables
- Removing Lambda functions in use
- Changing encryption keys
- Deleting S3 buckets

---

## Deployment Checklist

Before deploying to production:

- [ ] All tests pass locally (`make test`)
- [ ] No security vulnerabilities (`npm audit`)
- [ ] Code reviewed and approved
- [ ] Terraform plan reviewed
- [ ] Breaking changes documented
- [ ] Rollback plan prepared
- [ ] Deployment window scheduled (if needed)
- [ ] Stakeholders notified

After deployment:

- [ ] Health check passes
- [ ] Core features verified
- [ ] No errors in CloudWatch logs
- [ ] Monitoring dashboards checked
- [ ] Documentation updated
- [ ] Deployment recorded in history/

---

## Emergency Deployment

For critical hotfixes:

1. Create hotfix branch from main
2. Make minimal changes (fix only)
3. Run tests
4. Fast-track review
5. Deploy to production immediately
6. Verify fix
7. Notify team
8. Post-mortem (if needed)

---

## Monitoring

**Key metrics to watch:**
- Lambda error rate
- API Gateway 4xx/5xx rates
- DynamoDB throttling
- Cognito authentication failures
- Bedrock API errors

**Alarms:**
- Set up CloudWatch alarms for critical metrics
- Configure SNS notifications
- Monitor for 5+ minutes after deployment

---

## Related Docs

- `docs/DEPLOYMENT.md` - Detailed deployment procedures
- `.kiro/steering/rsspresso-architecture.md` - Architecture overview
- `README.md` - Project overview
