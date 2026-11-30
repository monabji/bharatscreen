#!/usr/bin/env bash
# Build the pipeline image, push it to ECR, package the API, deploy the SAM stack, and seed S3.
#
# Prerequisites: awscli v2 (with `aws login`), docker usable by your user, zip, and a
# python3.12 on PATH for `sam build`.
#
# Usage:
#   ./deploy.sh                 # unattended deploy
#   ./deploy.sh --guided        # first deploy, prompts for parameters (sam deploy path)
#
# Environment:
#   AWS_REGION       default ap-southeast-2 (the project's assigned Region)
#   STACK_NAME       default obex
#   ECR_REPO         default obex-bio
#   IMAGE_TAG        default the short git SHA
#   ALERT_EMAIL      optional; adds budget + alarm subscribers
#   ALLOWED_ORIGIN   default the Amplify production origin
set -euo pipefail

REGION="${AWS_REGION:-ap-southeast-2}"
STACK="${STACK_NAME:-obex}"
REPO="${ECR_REPO:-obex-bio}"
TAG="${IMAGE_TAG:-$(git rev-parse --short HEAD 2>/dev/null || echo dev)}"
ALERT_EMAIL="${ALERT_EMAIL:-}"
ALLOWED_ORIGIN="${ALLOWED_ORIGIN:-https://main.d1ynaxq7mgl8mj.amplifyapp.com}"
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"

need() { command -v "$1" >/dev/null 2>&1 || { echo "missing: $1" >&2; exit 1; }; }
need aws; need docker; need zip

echo "==> Checking AWS identity"
ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
echo "    account $ACCOUNT, region $REGION"

BUCKET="${ARTIFACT_BUCKET:-obex-artifacts-$ACCOUNT-$REGION}"

if [[ ! -f "$ROOT/models/v1/esm2_onnx/model_int8.onnx" ]]; then
  echo "==> Model artifacts missing; running make models (downloads ESM-2, exports ONNX int8)"
  (cd "$ROOT" && make models)
fi

echo "==> Ensuring ECR repository $REPO"
aws ecr describe-repositories --repository-name "$REPO" --region "$REGION" >/dev/null 2>&1 || \
  aws ecr create-repository --repository-name "$REPO" --region "$REGION" \
    --image-scanning-configuration scanOnPush=true >/dev/null

REGISTRY="${ACCOUNT}.dkr.ecr.${REGION}.amazonaws.com"
IMAGE_URI="${REGISTRY}/${REPO}:${TAG}"

echo "==> Ensuring artifact bucket s3://$BUCKET"
aws s3api head-bucket --bucket "$BUCKET" 2>/dev/null || \
  aws s3api create-bucket --bucket "$BUCKET" --region "$REGION" \
    --create-bucket-configuration "LocationConstraint=$REGION" >/dev/null

echo "==> Assembling the API zip source"
"$ROOT/scripts/build_api_zip.sh"

echo "==> Building the SAM application"
(cd "$ROOT" && sam build --template-file "$HERE/template.yaml" --region "$REGION" --build-dir "$HERE/.aws-sam")

# SAM 1.17x builds into a flat .aws-sam/ directory, not .aws-sam/build/.
BUILD_DIR="$HERE/.aws-sam"
[[ -d "$BUILD_DIR/ApiFunction" ]] || BUILD_DIR="$HERE/.aws-sam/build"

echo "==> Packaging the API function to S3"
mkdir -p "$HERE/dist"
rm -f "$HERE/dist/api.zip"
(cd "$BUILD_DIR/ApiFunction" && zip -qr "$HERE/dist/api.zip" api pipelines)
aws s3 cp "$HERE/dist/api.zip" "s3://$BUCKET/api/api.zip" --region "$REGION" >/dev/null

# `sam deploy` refuses a template whose image function it did not build, so the template is
# packaged by hand: CodeUri points at S3 and ImageUri stays a parameter.
echo "==> Packaging the template"
sed "s|CodeUri: build/api|CodeUri: s3://$BUCKET/api/api.zip|" "$HERE/template.yaml" \
  > "$HERE/dist/template.packaged.yaml"

echo "==> Building $IMAGE_URI"
# --provenance=false keeps a single-platform manifest; Lambda rejects OCI index manifests.
docker build --platform linux/amd64 --provenance=false --sbom=false \
  -t "$IMAGE_URI" -f "$HERE/Dockerfile.bio" "$ROOT"

echo "==> Logging in to ECR and pushing $IMAGE_URI"
aws ecr get-login-password --region "$REGION" | \
  docker login --username AWS --password-stdin "$REGISTRY" >/dev/null
docker push "$IMAGE_URI"

PARAMS=("BioImageUri=$IMAGE_URI" "AllowedOrigin=$ALLOWED_ORIGIN")
if [[ -n "$ALERT_EMAIL" ]]; then
  PARAMS+=("AlertEmail=$ALERT_EMAIL")
fi

echo "==> Deploying stack $STACK"
if [[ "${1:-}" == "--guided" ]]; then
  sam deploy --guided \
    --template-file "$HERE/dist/template.packaged.yaml" \
    --stack-name "$STACK" \
    --region "$REGION" \
    --capabilities CAPABILITY_IAM \
    --parameter-overrides "${PARAMS[@]}"
else
  aws cloudformation deploy \
    --template-file "$HERE/dist/template.packaged.yaml" \
    --stack-name "$STACK" \
    --region "$REGION" \
    --capabilities CAPABILITY_IAM \
    --parameter-overrides "${PARAMS[@]}"
fi

echo "==> Stack outputs"
aws cloudformation describe-stacks --stack-name "$STACK" --region "$REGION" \
  --query "Stacks[0].Outputs" --output table

BUCKET_DATA="$(aws cloudformation describe-stacks --stack-name "$STACK" --region "$REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='BucketName'].OutputValue" --output text)"
echo "==> Seeding s3://$BUCKET_DATA"
"$ROOT/scripts/seed_s3.sh" "$BUCKET_DATA" "$REGION"

echo
echo "API and site are live. Verify with:"
echo "  AWS_PROFILE=<profile> python scripts/smoke.py <ApiUrl output>"
