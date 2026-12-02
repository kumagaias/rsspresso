#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
AWS_REGION="ap-northeast-1"
EXPECTED_ACCOUNT_ID="843925270284"
REPOSITORY_NAME="rsspresso-lambda-prd"
IMAGE_TAG="${IMAGE_TAG:-latest}"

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
RELEASE_TAG="release-$(date -u +%Y%m%d%H%M%S)"

aws --profile "$AWS_PROFILE" --region "$AWS_REGION" ecr get-login-password \
  | docker login --username AWS --password-stdin "$REGISTRY"

docker build --pull --platform linux/amd64 \
  --file "$ROOT_DIR/backend/Dockerfile" \
  --tag "${REPOSITORY_URI}:${IMAGE_TAG}" \
  "$ROOT_DIR/backend"
docker tag "${REPOSITORY_URI}:${IMAGE_TAG}" "${REPOSITORY_URI}:${RELEASE_TAG}"
docker push "${REPOSITORY_URI}:${IMAGE_TAG}"
docker push "${REPOSITORY_URI}:${RELEASE_TAG}"

IMAGE_DIGEST="$(aws --profile "$AWS_PROFILE" --region "$AWS_REGION" ecr describe-images \
  --repository-name "$REPOSITORY_NAME" \
  --image-ids "imageTag=${IMAGE_TAG}" \
  --query 'imageDetails[0].imageDigest' --output text)"

printf 'Published %s@%s\n' "$REPOSITORY_URI" "$IMAGE_DIGEST"
printf 'Terraform resolves the configured image tag to this digest when you apply the PRD configuration.\n'
