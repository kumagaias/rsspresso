#!/bin/bash
set -e

ACCOUNT_ID="843925270284"
REPO="kumagaias/rsspresso"
REGION="ap-northeast-1"
ROLE_NAME="GitHubActionsRole"

echo "🔧 Setting up IAM Role for GitHub Actions..."

# Create trust policy
cat > /tmp/github-trust-policy.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::${ACCOUNT_ID}:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com"
        },
        "StringLike": {
          "token.actions.githubusercontent.com:sub": "repo:${REPO}:*"
        }
      }
    }
  ]
}
EOF

# Create permissions policy
cat > /tmp/github-deploy-policy.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "S3Access",
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:ListBucket",
        "s3:DeleteObject"
      ],
      "Resource": [
        "arn:aws:s3:::rsspresso-lambda-prd-${ACCOUNT_ID}/*",
        "arn:aws:s3:::rsspresso-web-prd/*",
        "arn:aws:s3:::rsspresso-web-prd"
      ]
    },
    {
      "Sid": "LambdaAccess",
      "Effect": "Allow",
      "Action": [
        "lambda:UpdateFunctionCode",
        "lambda:GetFunction"
      ],
      "Resource": [
        "arn:aws:lambda:${REGION}:${ACCOUNT_ID}:function:rsspresso-api-prd",
        "arn:aws:lambda:${REGION}:${ACCOUNT_ID}:function:rsspresso-scheduler-prd"
      ]
    },
    {
      "Sid": "CloudFrontAccess",
      "Effect": "Allow",
      "Action": [
        "cloudfront:CreateInvalidation",
        "cloudfront:GetInvalidation"
      ],
      "Resource": "arn:aws:cloudfront::${ACCOUNT_ID}:distribution/*"
    }
  ]
}
EOF

# Check if OIDC provider exists
echo "📋 Checking OIDC provider..."
if ! aws iam get-open-id-connect-provider \
  --open-id-connect-provider-arn "arn:aws:iam::${ACCOUNT_ID}:oidc-provider/token.actions.githubusercontent.com" \
  > /dev/null 2>&1; then
  
  echo "📝 Creating OIDC provider..."
  aws iam create-open-id-connect-provider \
    --url https://token.actions.githubusercontent.com \
    --client-id-list sts.amazonaws.com \
    --thumbprint-list 6938fd4d98bab03faadb97b34396831e3780aea1
  echo "✅ OIDC provider created"
else
  echo "✅ OIDC provider already exists"
fi

# Check if role exists
echo "📋 Checking IAM role..."
if ! aws iam get-role --role-name "${ROLE_NAME}" > /dev/null 2>&1; then
  echo "📝 Creating IAM role..."
  aws iam create-role \
    --role-name "${ROLE_NAME}" \
    --assume-role-policy-document file:///tmp/github-trust-policy.json \
    --description "Role for GitHub Actions to deploy rsspresso"
  echo "✅ IAM role created"
else
  echo "✅ IAM role already exists"
  echo "⚠️  Updating trust policy..."
  aws iam update-assume-role-policy \
    --role-name "${ROLE_NAME}" \
    --policy-document file:///tmp/github-trust-policy.json
fi

# Attach policy
echo "📝 Attaching deploy policy..."
aws iam put-role-policy \
  --role-name "${ROLE_NAME}" \
  --policy-name GitHubActionsDeployPolicy \
  --policy-document file:///tmp/github-deploy-policy.json
echo "✅ Deploy policy attached"

# Get role ARN
ROLE_ARN=$(aws iam get-role --role-name "${ROLE_NAME}" --query 'Role.Arn' --output text)

# Cleanup
rm /tmp/github-trust-policy.json /tmp/github-deploy-policy.json

echo ""
echo "✅ Setup complete!"
echo ""
echo "📋 Add these secrets to GitHub:"
echo "   AWS_ROLE_ARN: ${ROLE_ARN}"
echo "   AWS_ACCOUNT_ID: ${ACCOUNT_ID}"
echo "   CLOUDFRONT_DISTRIBUTION_ID: E1CKI3CQJ4ZQBM"
echo ""
echo "🔗 Go to: https://github.com/${REPO}/settings/secrets/actions"
