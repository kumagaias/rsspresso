# Manual PRD Deployment

The current production functions use ZIP packages. A GitHub Actions workflow exists for those functions, while the ECR migration below remains a manual, staged operation. The API and scheduler share one image; Terraform switches traffic to ECR-backed functions while retaining ZIP functions for rollback.

## Before You Start

- Use the deployment workstation and AWS profile that own the current production Terraform state.
- Docker, AWS CLI, Terraform, Node.js, and project versions are listed in `.tool-versions`.
- Production state uses S3 bucket `rsspresso-prd-tfstate`, key `rsspresso/prd/terraform.tfstate`, in `ap-northeast-1`; workload and state bucket are owned by account `843925270284`. S3 versioning, encryption, public-access blocks, TLS-only policy and native lockfiles are enabled. Verify the selected AWS profile and bucket owner before Terraform operations. State and `terraform.tfvars` contain sensitive material and must not be copied into Git.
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

Terraform retains the three most recently pushed images, regardless of tag. Do not publish multiple unused images while an older digest is active: the lifecycle policy can expire that digest and prevent Lambda from reactivating it. Keep the active digest among the newest three.

The publishing script checks the live API and scheduler digests before building. It refuses a push if either would fall outside the three-image retention window. Resolve that condition deliberately before publishing; do not bypass the check or assume an image remains available for rollback.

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

GitHub Actions currently targets ZIP functions and stops if either target is image-based. Before automating the ECR migration or Terraform plans in CI, make Terraform state remotely available with a reviewed migration and use a narrowly scoped AWS identity. Until then PRs run Terraform validation, and production plans must be reviewed from the state-owning checkout.

## Email Sign-In and API Token Setup

The Terraform stack creates a Cognito Essentials user pool and managed domain for email one-time codes. SES must have a verified `kumagaias.com` sending identity. A default managed login style must be assigned to the app client after its initial creation. See [email sign-in setup](COGNITO_EMAIL_LOGIN.md).

After activation, users sign in at `/account.html`. Each account can have one active MCP token. The API stores only hashes, returns the token once at issue/rotation, and invalidates the previous token during rotation. Tokens issued by the older anonymous endpoint stop working after this API is deployed; users must sign in and issue a new token.
