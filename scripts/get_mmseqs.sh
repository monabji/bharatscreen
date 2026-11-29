#!/usr/bin/env bash
# Download the MMseqs2 static binary used for the DNA homology baseline.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/tools/mmseqs"
if [[ -x "$DEST/bin/mmseqs" ]]; then
  echo "mmseqs already present: $("$DEST/bin/mmseqs" version | head -1)"
  exit 0
fi
mkdir -p "$ROOT/tools"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
echo "Downloading MMseqs2 static build"
MMSEQS_VERSION="${MMSEQS_VERSION:-20-ae60e}"
curl -fsSL "https://github.com/soedinglab/MMseqs2/releases/download/${MMSEQS_VERSION}/mmseqs-linux-avx2.tar.gz" -o "$TMP/mmseqs.tar.gz"
tar xzf "$TMP/mmseqs.tar.gz" -C "$TMP"
rm -rf "$DEST"
mv "$TMP/mmseqs" "$DEST"
"$DEST/bin/mmseqs" version | head -1
echo "installed to $DEST"
