#!/usr/bin/env bash
# Pre-demo checks. Run before recording or presenting.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BASE="${1:-http://localhost:3001}"
if [[ -x "$ROOT/.venv/bin/python" ]]; then PY="$ROOT/.venv/bin/python"; else PY=python3; fi
fail=0

check() { if eval "$2"; then echo "ok   $1"; else echo "FAIL $1"; fail=1; fi; }

check "models: manifest" "test -f '$ROOT/models/v1/model_manifest.json'"
check "models: onnx int8" "test -f '$ROOT/models/v1/esm2_onnx/model_int8.onnx'"
check "models: toxin head" "test -f '$ROOT/models/v1/toxin_head.npz'"
check "models: go index" "test -f '$ROOT/models/v1/go_index.npz'"
check "dataset: manifest" "test -f '$ROOT/datasets/v1/manifest.csv'"
check "dataset: native mmseqs db" "test -f '$ROOT/models/v1/homology_db/target'"
check "benchmark: csv" "test -f '$ROOT/benchmark.csv'"
check "benchmark: metrics" "test -f '$ROOT/benchmark.metrics.json'"
check "frontend: static export" "test -f '$ROOT/frontend/out/index.html'"
check "frontend: cached GFP" "test -f '$ROOT/frontend/public/data/examples/gfp.pdf'"
check "frontend: cached recoded" "test -f '$ROOT/frontend/public/data/examples/recoded-toxin.pdf'"
check "safety filter" "cd '$ROOT' && '$PY' scripts/filter_select_agents.py datasets/v1/manifest.csv >/dev/null"
check "dataset verify" "cd '$ROOT' && '$PY' scripts/verify_dataset.py >/dev/null"
check "mmseqs" "'$ROOT/tools/mmseqs/bin/mmseqs' version >/dev/null"
check "api health" "curl -fsS '$BASE/health' >/dev/null"

if [[ "$fail" -ne 0 ]]; then
  echo
  echo "Preflight failed. Fix the items above before the demo."
  exit 1
fi
echo
echo "Preflight OK. Cached examples are ready; live API is healthy."
