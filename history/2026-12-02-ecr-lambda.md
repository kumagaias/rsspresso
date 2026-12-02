# ECR Lambda migration and deployment notes

## Goal

Prepare the API and scheduler Lambdas to share an ECR container image, document the manual production rollout, and leave GitHub Actions for a later phase.

## Progress and decisions

- ECR lifecycle retention now keeps the three most recently pushed images, including untagged images, as requested. Active digests must remain among the latest three.
- The production ECR repository and its lifecycle policy were created, and the scanned release candidate was pushed as `release-20261202-otp`. Traffic and scheduled targets were not switched. Temporary Docker registry credentials are cleaned up after publishing.
- AWS ECR image scan completed with no severity counts, and the live lifecycle policy was read back and confirmed to keep three images.
- Created the ECR-backed API and scheduler functions without switching traffic. The API was invoked directly in AWS and returned HTTP 200 with login disabled. The user accepted temporary MCP unavailability, but automatic approval review rejected the full Terraform switch plan because it also changes CloudFront, IAM, S3 policy, schedules and the existing API, and creates a public Lambda URL. No traffic switch was performed.
- After the user approved the complete switch plan, CloudFront and scheduled targets were switched to the ECR functions. CloudFront required origin request and cache policies for the viewer address and valid method combinations. Nova Micro required the APAC inference profile and corresponding model permissions; after correction, production chat answered in English and validated one RSS feed in Japanese. A manual scheduler invocation succeeded for 16 feeds with 437 new items and no fetch errors. Cognito login remains disabled and legacy MCP tokens are unavailable, as accepted for this rollout.
- Added a multi-stage Node.js Lambda image and an AWS-profile/account-checked ECR publishing script.
- Terraform stages the immutable-package migration by keeping the ZIP functions and creating new ECR-backed API and scheduler functions when `lambda_image_tag` is set. The API and scheduled targets switch together.
- Updated the README, manual deployment guide, and web chat guide to match the current implementation and custom domains. Removed obsolete direct Lambda Function URL examples.
- Added `lambda_image_tag = ""` to the example variables file; the empty default preserves ZIP Lambda behavior until the repository is created, image pushed, and reviewed Terraform plan applied.
- No GitHub Actions workflow was added. `make deploy-prd` and `make deploy-scheduler` publish the image only; Terraform and static-site deployment remain manual.
- Terraform has no remote backend block. The local state file and `terraform.tfvars` exist in the current checkout, but their contents were not read. Do not initialize/apply from a fresh clone or CI until state ownership and availability are addressed.

## Checks and limits

- Reviewed the relevant deployment, ECR, Lambda Function URL, CloudFront, scheduler, frontend, and chat source/configuration.
- Confirmed the production deployment guide documents the public ECR Function URL origin and the rollback path to ZIP functions.
- Did not read `infra/environments/prd/tfplan` or local `terraform.tfvars`/state contents.
- No AWS deploy, Terraform init/plan/apply, tests, or commits were run.

## Next steps

- Review the staged Terraform plan from the trusted deployment checkout before applying any production changes.
- After the ECR migration is live and state storage is suitable for CI, add a separately reviewed GitHub Actions workflow.
