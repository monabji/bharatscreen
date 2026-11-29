#!/usr/bin/env bash
# Build the pipeline image, push it to ECR, deploy the SAM stack, and seed S3.
#
# Human prerequisites (HUMAN_TASKS.md HT-001/HT-003):
#   - AWS account with Free Plan, credentials in the environment or `aws configure`
#   - awscli v2 and aws-sam-cli installed
#
# Usage:
#   ./deploy.sh                 # unattended deploy
#   ./deploy.sh --guided        # first deploy, prompts for parameters
set -euo pipefail

REGION="${AWS_REGION:-ap-south-1}"
STACK="${STACK_NAME:-bharatscreen}"
REPO="${ECR_REPO:-bharatscreen-bio}"
TAG="${IMAGE_TAG:-$(git rev-parse --short HEAD 2>/dev/null || echo dev)}"
ALERT_EMAIL="${ALERT_EMAIL:-}"
ALLOWED_ORIGIN="${ALLOWED_ORIGIN:-http://localhost:3000}"
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"

need() { command -v "$1" >/dev/null 2>&1 || { echo "missing: $1" >&2; exit 1; }; }
need aws; need docker; need sam

echo "==> Checking AWS identity"
ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
echo "    account $ACCOUNT, region $REGION"

if [[ ! -f "$ROOT/models/v1/esm2_onnx/model_int8.onnx" ]]; then
  echo "==> Model artifacts missing; running make models (downloads ESM-2, exports ONNX int8)"
  (cd "$ROOT" && make models)
fi

echo "==> Ensuring ECR repository $REPO"
aws ecr describe-repositories --repository-names "$REPO" --region "$REGION" >/dev/null 2>&1 || \
  aws ecr create-repository --repository-name "$REPO" --region "$REGION" \
    --image-scanning-configuration scanOnPush=true >/dev/null

REGISTRY="${ACCOUNT}.dkr.ecr.${REGION}.amazonaws.com"
IMAGE_URI="${REGISTRY}/${REPO}:${TAG}"

echo "==> Logging in to ECR"
aws ecr get-login-password --region "$REGION" | \
  docker login --username AWS --password-stdin "$REGISTRY"

echo "==> Assembling the API zip source"
"$ROOT/scripts/build_api_zip.sh"

echo "==> Building the SAM application"
(cd "$ROOT" && sam build --template-file "$HERE/template.yaml" --region "$REGION" --build-dir "$HERE/.aws-sam")

echo "==> Building $IMAGE_URI"
docker build -t "$IMAGE_URI" -f "$HERE/Dockerfile.bio" "$ROOT"

echo "==> Pushing $IMAGE_URI"
docker push "$IMAGE_URI"

PARAMS=("BioImageUri=$IMAGE_URI" "AllowedOrigin=$ALLOWED_ORIGIN")
if [[ -n "$ALERT_EMAIL" ]]; then
  PARAMS+=("AlertEmail=$ALERT_EMAIL")
fi

echo "==> Deploying stack $STACK"
if [[ "${1:-}" == "--guided" ]]; then
  sam deploy --guided \
    --template-file "$HERE/.aws-sam/build/template.yaml" \
    --stack-name "$STACK" \
    --region "$REGION" \
    --capabilities CAPABILITY_IAM \
    --parameter-overrides "${PARAMS[@]}"
else
  sam deploy \
    --template-file "$HERE/.aws-sam/build/template.yaml" \
    --stack-name "$STACK" \
    --region "$REGION" \
    --capabilities CAPABILITY_IAM \
    --resolve-s3 \
    --no-confirm-changeset \
    --parameter-overrides "${PARAMS[@]}"
fi

echo "==> Stack outputs"
aws cloudformation describe-stacks --stack-name "$STACK" --region "$REGION" \
  --query "Stacks[0].Outputs" --output table

BUCKET="$(aws cloudformation describe-stacks --stack-name "$STACK" --region "$REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='BucketName'].OutputValue" --output text)"
echo "==> Seeding s3://$BUCKET"
"$ROOT/scripts/seed_s3.sh" "$BUCKET" "$REGION"

echo
echo "Next: set NEXT_PUBLIC_API_URL to the ApiUrl output in Amplify, then redeploy Amplify."
