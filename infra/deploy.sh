#!/usr/bin/env bash
# Build the pipeline image, push it to ECR, and deploy the Free Tier stack.
#
# Human prerequisites (HUMAN_TASKS.md HT-001/HT-003):
#   - AWS account with Free Plan, credentials in the environment or `aws configure`
#   - awscli v2 and aws-sam-cli installed
#
# Usage: ./deploy.sh [--guided]
set -euo pipefail

REGION="${AWS_REGION:-ap-south-1}"
STACK="${STACK_NAME:-bharatscreen}"
REPO="${ECR_REPO:-bharatscreen-bio}"
TAG="${IMAGE_TAG:-$(git rev-parse --short HEAD 2>/dev/null || echo dev)}"
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"

need() { command -v "$1" >/dev/null 2>&1 || { echo "missing: $1" >&2; exit 1; }; }
need aws; need docker; need sam

echo "==> Checking AWS identity"
ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
echo "    account $ACCOUNT · region $REGION"

echo "==> Ensuring ECR repository $REPO"
aws ecr describe-repositories --repository-names "$REPO" --region "$REGION" >/dev/null 2>&1 || \
  aws ecr create-repository --repository-name "$REPO" --region "$REGION" \
    --image-scanning-configuration scanOnPush=true >/dev/null

REGISTRY="${ACCOUNT}.dkr.ecr.${REGION}.amazonaws.com"
IMAGE_URI="${REGISTRY}/${REPO}:${TAG}"

echo "==> Logging in to ECR"
aws ecr get-login-password --region "$REGION" | \
  docker login --username AWS --password-stdin "$REGISTRY"

echo "==> Building $IMAGE_URI (first build downloads the ESM-2 weights)"
docker build -t "$IMAGE_URI" -f "$ROOT/Dockerfile" "$ROOT"

echo "==> Pushing $IMAGE_URI"
docker push "$IMAGE_URI"

echo "==> Deploying stack $STACK"
if [[ "${1:-}" == "--guided" ]]; then
  sam deploy --guided \
    --template-file "$HERE/template.yaml" \
    --stack-name "$STACK" \
    --region "$REGION" \
    --capabilities CAPABILITY_IAM \
    --parameter-overrides "BioImageUri=$IMAGE_URI"
else
  sam deploy \
    --template-file "$HERE/template.yaml" \
    --stack-name "$STACK" \
    --region "$REGION" \
    --capabilities CAPABILITY_IAM \
    --resolve-s3 \
    --no-confirm-changeset \
    --parameter-overrides "BioImageUri=$IMAGE_URI"
fi

echo "==> Stack outputs"
aws cloudformation describe-stacks --stack-name "$STACK" --region "$REGION" \
  --query "Stacks[0].Outputs" --output table
