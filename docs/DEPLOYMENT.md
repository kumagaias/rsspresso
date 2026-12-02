# Manual PRD Deployment

Production deployment is manual. There is no GitHub Actions workflow yet. The API and scheduler use one Docker image stored in ECR; Terraform switches traffic to new ECR-backed Lambda functions while retaining the ZIP functions for rollback.

## Before You Start

- Use the deployment workstation and AWS profile that own the current production Terraform state.
- Docker, AWS CLI, Terraform, Node.js, and project versions are listed in `.tool-versions`.
- `infra/environments/prd` currently has no remote Terraform backend configuration. Terraform therefore uses local state. The state and `terraform.tfvars` are ignored files and must not be copied into Git. Do not run Terraform from a fresh clone or CI until the existing state is safely available and selected.
- Review every Terraform plan before applying it. No deployment is performed by `make deploy-prd` or `make deploy-scheduler`.

## 1. Select and Check the AWS Account

```bash
export AWS_PROFILE=<deployment-profile>
aws --profile "$AWS_PROFILE" sts get-caller-identity
```

The image publishing script refuses to publish unless the account is `843925270284` and the repository exists in `ap-northeast-1`.

## 2. Create the ECR Repository

From the checkout that has the expected production state:

```bash
cd infra/environments/prd
terraform init
terraform workspace show
terraform state list
terraform plan
```

Confirm the state/workspace and review that plan before applying. With the default `lambda_image_tag = ""`, Terraform creates the ECR repository and policies while leaving the ZIP Lambdas active.

```bash
terraform apply
```

If the plan proposes recreating the production stack or unrelated data resources, stop and resolve the state mismatch before applying.

## 3. Build and Publish the Shared Image

From the repository root:

```bash
make build
make publish-lambda-image
```

`make publish-lambda-image` requires `AWS_PROFILE`, verifies the AWS account, builds for `linux/amd64`, and pushes a unique timestamped `release-*` tag. It prints the immutable image digest. The ECR repository must already exist.

`make deploy-prd` and `make deploy-scheduler` currently publish this same image; they do not run Terraform or update a Lambda directly.

## 4. Activate ECR-backed Lambdas

Set this value in the ignored local `infra/environments/prd/terraform.tfvars`:

```hcl
lambda_image_tag = "release-YYYYMMDDHHMMSS"
```

Then, from `infra/environments/prd`, review the plan and apply only after confirming the intended changes:

```bash
terraform plan
terraform apply
```

Terraform resolves the tag to an ECR digest and configures both new Lambda functions with that digest. The API origin and scheduled-task targets switch to the ECR functions. The old ZIP functions remain available; the old API Function URL changes to IAM authorization while ECR is active. The new ECR API Function URL is public and is used as the CloudFront origin.

## 5. Upload the Frontend and Clear CloudFront

After the infrastructure plan has been applied, upload static files and invalidate the distribution:

```bash
cd <repository-root>
aws --profile "$AWS_PROFILE" --region ap-northeast-1 s3 sync frontend/ s3://rsspresso-web-prd/ \
  --exclude "*.js.map" \
  --exclude "node_modules/*" \
  --exclude ".DS_Store" \
  --cache-control "public, max-age=3600"

DISTRIBUTION_ID=$(cd infra/environments/prd && terraform output -raw cloudfront_distribution_id)
aws --profile "$AWS_PROFILE" --region us-east-1 cloudfront create-invalidation \
  --distribution-id "$DISTRIBUTION_ID" \
  --paths "/*"
```

The public site is `https://rsspresso.kumagaias.com`; the API and MCP endpoints use `https://api.rsspresso.kumagaias.com`.

## Roll Back to the ZIP Functions

Set `lambda_image_tag = ""` (or remove it to use the default), then review the Terraform plan. The plan switches CloudFront and EventBridge back to the ZIP functions and removes the ECR-backed Lambda functions. The ECR repository and images remain. Apply only after checking that the plan does not alter unrelated production resources.

## GitHub Actions

GitHub Actions is a future improvement, not part of the current deployment. Before moving deployment into CI, make Terraform state remotely available with a reviewed migration and use a narrowly scoped AWS identity. Keep PR checks to `terraform plan`; only a reviewed production branch should be able to apply infrastructure and publish production artifacts.

## Google Sign-In and API Token Setup

The Terraform stack creates a Cognito user pool and hosted domain. The Google identity provider and its OAuth secret are configured manually in Cognito; the Google secret is never stored in Terraform state. See [Google sign-in setup](COGNITO_GOOGLE_LOGIN.md) for the two-stage setup and callback URLs.

After activation, users sign in at `/account.html`. Each account can have one active MCP token. The API stores only hashes, returns the token once at issue/rotation, and invalidates the previous token during rotation. Tokens issued by the older anonymous endpoint stop working after this API is deployed; users must sign in and issue a new token.
