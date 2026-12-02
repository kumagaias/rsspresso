#!/bin/bash
set -e

echo "🔐 Setting GitHub Secrets..."
echo ""
echo "First, authenticate with GitHub CLI:"
echo "  gh auth login -h github.com"
echo ""
read -p "Press Enter after authentication is complete..."

cd /Users/akihisakumagai/Work/rsspresso

# Set secrets
gh secret set AWS_ROLE_ARN --body "arn:aws:iam::843925270284:role/GitHubActionsRole"
gh secret set AWS_ACCOUNT_ID --body "843925270284"
gh secret set CLOUDFRONT_DISTRIBUTION_ID --body "E1CKI3CQJ4ZQBM"

echo ""
echo "✅ All secrets set!"
echo ""
echo "Verify:"
gh secret list
