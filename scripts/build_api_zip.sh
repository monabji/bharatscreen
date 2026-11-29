#!/usr/bin/env bash
# Assemble the minimal API Lambda zip source (no torch, no models, no requirements install).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/infra/build/api"
rm -rf "$DEST"
mkdir -p "$DEST/api" "$DEST/pipelines/common"
cp "$ROOT/api/__init__.py" "$ROOT/api/handler.py" "$ROOT/api/service.py" "$DEST/api/"
cp "$ROOT/pipelines/__init__.py" "$DEST/pipelines/"
cp "$ROOT/pipelines/common/__init__.py" "$ROOT/pipelines/common/config.py" \
   "$ROOT/pipelines/common/fasta.py" "$DEST/pipelines/common/"
cp "$ROOT/pipelines/store.py" "$DEST/pipelines/"
echo "wrote $DEST"
