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

# A push adds a new image to a repository retaining only the newest three.
# Refuse if either live Lambda would fall outside that retention window.
RECENT_DIGESTS="$(aws --profile "$AWS_PROFILE" --region "$AWS_REGION" ecr describe-images \
  --repository-name "$REPOSITORY_NAME" \
  --query 'reverse(sort_by(imageDetails,&imagePushedAt))[:2].imageDigest' --output text)"
for FUNCTION_NAME in rsspresso-api-ecr-prd rsspresso-scheduler-ecr-prd; do
  ACTIVE_URI="$(aws --profile "$AWS_PROFILE" --region "$AWS_REGION" lambda get-function \
    --function-name "$FUNCTION_NAME" --query 'Code.ResolvedImageUri' --output text)"
  case "$ACTIVE_URI" in
    "$REPOSITORY_URI"@sha256:*) ACTIVE_DIGEST="${ACTIVE_URI##*@}" ;;
    *) printf 'Refusing to publish: unexpected active image for %s.\n' "$FUNCTION_NAME" >&2; exit 1 ;;
  esac
  if ! printf '%s\n' "$RECENT_DIGESTS" | tr '\t' '\n' | rg -Fxq "$ACTIVE_DIGEST"; then
    printf 'Refusing to publish: %s image would leave the three-image retention window.\n' "$FUNCTION_NAME" >&2
    exit 1
  fi
done

DOCKER_HOST="${DOCKER_HOST:-$(docker context inspect --format '{{.Endpoints.docker.Host}}')}"
export DOCKER_HOST
DOCKER_CONFIG="$(mktemp -d "${TMPDIR:-/tmp}/rsspresso-docker.XXXXXX")"
export DOCKER_CONFIG
trap 'rm -rf "$DOCKER_CONFIG"' EXIT

aws --profile "$AWS_PROFILE" --region "$AWS_REGION" ecr get-login-password \
  | docker login --username AWS --password-stdin "$REGISTRY"

docker build --pull --platform linux/amd64 \
  --file "$ROOT_DIR/backend/Dockerfile" \
  --tag "${REPOSITORY_URI}:${IMAGE_TAG}" \
  "$ROOT_DIR/backend"
docker push "${REPOSITORY_URI}:${IMAGE_TAG}"

IMAGE_DIGEST="$(aws --profile "$AWS_PROFILE" --region "$AWS_REGION" ecr describe-images \
  --repository-name "$REPOSITORY_NAME" \
  --image-ids "imageTag=${IMAGE_TAG}" \
  --query 'imageDetails[0].imageDigest' --output text)"

printf 'Published %s@%s\n' "$REPOSITORY_URI" "$IMAGE_DIGEST"
printf 'Terraform image tag: %s\n' "$IMAGE_TAG"
printf 'Terraform resolves the configured image tag to this digest when you apply the PRD configuration.\n'
