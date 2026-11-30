#!/usr/bin/env bash
# Seed models, datasets and benchmark artifacts into the data bucket.
# Usage: ./seed_s3.sh <bucket> [region]
set -euo pipefail

BUCKET="${1:?bucket name required}"
REGION="${2:-${AWS_REGION:-ap-southeast-2}}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

echo "Seeding s3://$BUCKET (region $REGION)"
aws s3 sync "$ROOT/models/v1" "s3://$BUCKET/models/v1" --region "$REGION" --delete
aws s3 sync "$ROOT/datasets/v1" "s3://$BUCKET/datasets/v1" --region "$REGION" --delete
aws s3 cp "$ROOT/benchmark.csv" "s3://$BUCKET/benchmark/v1/benchmark.csv" --region "$REGION"
aws s3 cp "$ROOT/benchmark.metrics.json" "s3://$BUCKET/benchmark/v1/metrics.json" --region "$REGION"
aws s3 cp "$ROOT/benchmark.homology_false_negatives.csv" \
  "s3://$BUCKET/benchmark/v1/homology_false_negatives.csv" --region "$REGION"
aws s3 cp "$ROOT/benchmark.summary.json" "s3://$BUCKET/benchmark/v1/summary.json" --region "$REGION"
aws s3 cp "$ROOT/frontend/public/data/benchmark.json" \
  "s3://$BUCKET/benchmark/v1/benchmark.json" --region "$REGION"
echo "done"
