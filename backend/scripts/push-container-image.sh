#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
AWS_REGION="ap-northeast-1"
EXPECTED_ACCOUNT_ID="843925270284"
REPOSITORY_NAME="rsspresso-lambda-prd"
IMAGE_TAG="${IMAGE_TAG:-release-$(date -u +%Y%m%d%H%M%S)}"

: "${AWS_PROFILE:?Set AWS_PROFILE to an explicit deployment profile}"

ACCOUNT_ID="$(aws --profile "$AWS_PROFILE" --region "$AWS_REGION" sts get-caller-identity --query Account --output text)"
if [[ "$ACCOUNT_ID" != "$EXPECTED_ACCOUNT_ID" ]]; then
  printf 'Refusing to publish to AWS account %s; expected %s.\n' "$ACCOUNT_ID" "$EXPECTED_ACCOUNT_ID" >&2
  exit 1
fi

aws --profile "$AWS_PROFILE" --region "$AWS_REGION" ecr describe-repositories \
  --repository-names "$REPOSITORY_NAME" >/dev/null

REGISTRY="${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"
REPOSITORY_URI="${REGISTRY}/${REPOSITORY_NAME}"

# Refuse a push if either live Lambda would fall outside the retention window.
# Fail closed if the lifecycle policy differs from the simple count-based rule.
RETENTION_COUNT="$(aws --profile "$AWS_PROFILE" --region "$AWS_REGION" ecr get-lifecycle-policy \
  --repository-name "$REPOSITORY_NAME" --query lifecyclePolicyText --output text | python3 -c '
import json, sys
rules = json.load(sys.stdin)["rules"]
assert len(rules) == 1
selection = rules[0]["selection"]
assert selection["tagStatus"] == "any" and selection["countType"] == "imageCountMoreThan"
assert rules[0]["action"]["type"] == "expire" and int(selection["countNumber"]) >= 3
print(int(selection["countNumber"]))
')"
RECENT_DIGESTS="$(aws --profile "$AWS_PROFILE" --region "$AWS_REGION" ecr describe-images \
  --repository-name "$REPOSITORY_NAME" \
  --query 'reverse(sort_by(imageDetails,&imagePushedAt))[*].imageDigest' --output text \
  | tr '\t' '\n' | head -n "$((RETENTION_COUNT - 1))")"
for FUNCTION_NAME in rsspresso-api-ecr-prd rsspresso-scheduler-ecr-prd; do
  ACTIVE_URI="$(aws --profile "$AWS_PROFILE" --region "$AWS_REGION" lambda get-function \
    --function-name "$FUNCTION_NAME" --query 'Code.ResolvedImageUri' --output text)"
  case "$ACTIVE_URI" in
    "$REPOSITORY_URI"@sha256:*) ACTIVE_DIGEST="${ACTIVE_URI##*@}" ;;
    *) printf 'Refusing to publish: unexpected active image for %s.\n' "$FUNCTION_NAME" >&2; exit 1 ;;
  esac
  if ! printf '%s\n' "$RECENT_DIGESTS" | rg -Fxq "$ACTIVE_DIGEST"; then
    printf 'Refusing to publish: %s image would leave the %s-image retention window.\n' "$FUNCTION_NAME" "$RETENTION_COUNT" >&2
    exit 1
  fi
done

DOCKER_HOST="${DOCKER_HOST:-$(docker context inspect --format '{{.Endpoints.docker.Host}}')}"
export DOCKER_HOST
TASK_DOCKER_CONFIG="$(mktemp -d "${TMPDIR:-/tmp}/rsspresso-docker.XXXXXX")"
trap 'rm -rf "$TASK_DOCKER_CONFIG"' EXIT

aws --profile "$AWS_PROFILE" --region "$AWS_REGION" ecr get-login-password \
  | docker --config "$TASK_DOCKER_CONFIG" login --username AWS --password-stdin "$REGISTRY"

docker build --pull --platform linux/amd64 \
  --file "$ROOT_DIR/backend/Dockerfile" \
  --tag "${REPOSITORY_URI}:${IMAGE_TAG}" \
  "$ROOT_DIR/backend"
trivy image --scanners vuln --severity HIGH,CRITICAL --exit-code 1 --quiet "${REPOSITORY_URI}:${IMAGE_TAG}"
docker --config "$TASK_DOCKER_CONFIG" push "${REPOSITORY_URI}:${IMAGE_TAG}"

IMAGE_DIGEST="$(aws --profile "$AWS_PROFILE" --region "$AWS_REGION" ecr describe-images \
  --repository-name "$REPOSITORY_NAME" \
  --image-ids "imageTag=${IMAGE_TAG}" \
  --query 'imageDetails[0].imageDigest' --output text)"

printf 'Published %s@%s\n' "$REPOSITORY_URI" "$IMAGE_DIGEST"
printf 'Terraform image tag: %s\n' "$IMAGE_TAG"
printf 'Terraform resolves the configured image tag to this digest when you apply the PRD configuration.\n'
