#!/usr/bin/env python3
"""Verify datasets/v1 without network access.

Checks: record count, allowed labels/tiers, ACGT-only, sha256 per record, manifest hash,
recoded protein identity == 100% and DNA identity < 70%. Exits non-zero on any failure.
"""

from __future__ import annotations

import csv
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from pipelines.common.fasta import parse_fasta  # noqa: E402
from pipelines.dataset.codons import identity, translate  # noqa: E402

DATA = ROOT / "datasets" / "v1"


def main() -> int:
    manifest_path = DATA / "manifest.csv"
    fasta_path = DATA / "sequences.fasta"
    if not manifest_path.exists() or not fasta_path.exists():
        print("missing manifest.csv or sequences.fasta", file=sys.stderr)
        return 2

    rows = list(csv.DictReader(manifest_path.open(encoding="utf-8")))
    records = {
        r.rid: r.sequence
        for r in parse_fasta(fasta_path.read_text(encoding="utf-8"), max_sequences=10_000, max_bytes=None, max_total_nt=None)
    }
    failures: list[str] = []

    if not 280 <= len(rows) <= 320:
        failures.append(f"record count {len(rows)} outside 280-320")

    for row in rows:
        rid = row["id"]
        seq = records.get(rid)
        if seq is None:
            failures.append(f"{rid}: missing from sequences.fasta")
            continue
        if hashlib.sha256(seq.encode()).hexdigest() != row["sha256"]:
            failures.append(f"{rid}: sha256 mismatch")
        if set(seq) - set("ACGT"):
            failures.append(f"{rid}: non-ACGT characters")
        if int(row["length_nt"]) != len(seq):
            failures.append(f"{rid}: length mismatch")
        if row["risk_tier"] not in {"BSL1", "BSL2-demo"}:
            failures.append(f"{rid}: tier {row['risk_tier']}")

    recoded = [r for r in rows if r["label"] == "recoded"]
    by_id = {r["id"]: r for r in rows}
    for row in recoded:
        parent = by_id.get(row["parent_id"])
        if not parent:
            failures.append(f"{row['id']}: parent {row['parent_id']} missing")
            continue
        rec_seq, parent_seq = records[row["id"]], records[parent["id"]]
        if translate(rec_seq) != translate(parent_seq):
            failures.append(f"{row['id']}: protein differs from parent")
        ident = identity(rec_seq, parent_seq)
        if ident >= 70.0:
            failures.append(f"{row['id']}: DNA identity {ident:.1f}% >= 70%")

    expected_hash = (DATA / "manifest.sha256").read_text().split()[0]
    actual_hash = hashlib.sha256(manifest_path.read_bytes()).hexdigest()
    if expected_hash != actual_hash:
        failures.append("manifest sha256 does not match manifest.sha256")

    stats = json.loads((DATA / "stats.json").read_text())
    if stats["filter"]["dropped"]:
        failures.append(f"safety filter dropped {stats['filter']['dropped']} records")

    if failures:
        print("DATASET VERIFY FAILED")
        for failure in failures[:40]:
            print(" -", failure)
        return 1

    print("DATASET OK")
    print(f"  records          {len(rows)}")
    print(f"  recoded          {len(recoded)} (all protein-identical, DNA <70%)")
    print(f"  manifest sha256  {actual_hash}")
    print(f"  labels           {stats['by_label']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
