"""Build the MMseqs2 DNA target database from the native (non-recoded) reference set.

Recoded records are deliberately excluded: they are evaluation queries, not references. Leaving
them in would let a recoded query self-hit at 100% and hide the whole point of the benchmark.

Run: ``python -m pipelines.homology.build_db``
"""

from __future__ import annotations

import csv
import shutil
import subprocess
import sys

from pipelines.common.config import DATASET_DIR, MMSEQS_BIN, MODEL_DIR

DB_DIR = MODEL_DIR / "homology_db"


def main() -> int:
    fasta = DATASET_DIR / "sequences.fasta"
    manifest = DATASET_DIR / "manifest.csv"
    if not fasta.exists() or not manifest.exists():
        print(f"missing {fasta} or {manifest}; run `make dataset` first", file=sys.stderr)
        return 2
    if not MMSEQS_BIN or not shutil.which(MMSEQS_BIN):
        print(
            "mmseqs binary not found. Run scripts/get_mmseqs.sh or set MMSEQS_BIN.",
            file=sys.stderr,
        )
        return 2

    with manifest.open(encoding="utf-8") as fh:
        native_ids = {row["id"] for row in csv.DictReader(fh) if row["label"] != "recoded"}

    sequences: dict[str, str] = {}
    rid = None
    for line in fasta.read_text(encoding="utf-8").splitlines():
        if line.startswith(">"):
            rid = line[1:].split(None, 1)[0]
            sequences[rid] = ""
        elif line.strip() and rid:
            sequences[rid] += line.strip().upper()

    DB_DIR.mkdir(parents=True, exist_ok=True)
    for path in DB_DIR.iterdir():
        if path.is_file():
            path.unlink()
    native_fasta = DB_DIR / "native.fasta"
    with native_fasta.open("w", encoding="utf-8") as fh:
        for rid in sorted(native_ids):
            if rid in sequences:
                fh.write(f">{rid}\n{sequences[rid]}\n")

    target = DB_DIR / "target"
    subprocess.run(  # noqa: S603 - fixed argument list
        [MMSEQS_BIN, "createdb", "--dbtype", "2", str(native_fasta), str(target), "-v", "0"],
        check=True,
    )
    size = sum(p.stat().st_size for p in DB_DIR.iterdir() if p.is_file())
    print(f"wrote {target} from {len(native_ids)} native records ({size / 1024:.0f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
