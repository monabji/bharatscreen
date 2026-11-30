"""Build the chart datasets for the frontend.

Everything here is derived from committed artefacts (benchmark.csv, datasets/v1) so the
figures can be regenerated and audited. Output is deterministic: sorted, fixed precision,
and the source hashes are recorded alongside the values.

Outputs:
    frontend/public/data/chart-scatter.json    DNA identity vs function score, one point per record
    frontend/public/data/chart-failclosed.json why harmless sequences get REVIEW
    frontend/public/data/recoding.json         parent vs recoded DNA, and the identical protein

Usage: python scripts/build_chart_data.py
"""

from __future__ import annotations

import csv
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "frontend" / "public" / "data"

BENCH_CSV = ROOT / "benchmark.csv"
MANIFEST = ROOT / "datasets" / "v1" / "manifest.csv"
SEQUENCES = ROOT / "datasets" / "v1" / "sequences.fasta"

KIND = {"non-toxin": 0, "toxin": 1}
RECODED = 2

BASES = "TCAG"
AMINO = "FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG"
CODON_TABLE = {a + b + c: AMINO[i] for i, (a, b, c) in enumerate(
    (x, y, z) for x in BASES for y in BASES for z in BASES
)}


def write(name: str, payload: dict) -> None:
    path = DATA / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"wrote {path.relative_to(ROOT)}")


def read_fasta(path: Path) -> dict[str, str]:
    records: dict[str, str] = {}
    name: str | None = None
    buf: list[str] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith(">"):
            if name:
                records[name] = "".join(buf)
            name = line[1:].split()[0]
            buf = []
        else:
            buf.append(line.strip().upper())
    if name:
        records[name] = "".join(buf)
    return records


def translate(dna: str) -> str:
    return "".join(CODON_TABLE.get(dna[i : i + 3], "X") for i in range(0, len(dna) - 2, 3))


def build_scatter() -> None:
    raw = BENCH_CSV.read_bytes()
    rows = sorted(csv.DictReader(raw.decode("utf-8").splitlines()), key=lambda r: r["seq_id"])

    points = [
        [
            round(float(row["homology_max_pct"]), 1),
            round(float(row["toxin_score"]), 3),
            RECODED if row["cohort"] == "recoded" else KIND[row["true_label"]],
        ]
        for row in rows
    ]

    write(
        "chart-scatter.json",
        {
            "source": "benchmark.csv",
            "sourceSha256": hashlib.sha256(raw).hexdigest(),
            "n": len(points),
            "counts": {
                "harmless": sum(1 for *_, k in points if k == 0),
                "toxin_native": sum(1 for *_, k in points if k == 1),
                "toxin_recoded": sum(1 for *_, k in points if k == 2),
            },
            "blindSpot": sum(1 for x, y, k in points if k == RECODED and x < 70 and y >= 0.70),
            "points": points,
        },
    )


def build_failclosed() -> None:
    """Split the harmless cohort by whether the pipeline could score them at all.

    A sequence that is too short, too long or truncated cannot be scored, and the
    aggregator fails closed: it can never PASS. Those REVIEWs are a policy choice, not a
    model false positive. This figure separates the two so the false-positive rate can be
    read honestly.
    """
    raw = BENCH_CSV.read_bytes()
    rows = [r for r in csv.DictReader(raw.decode("utf-8").splitlines()) if r["true_label"] == "non-toxin"]
    flagged = [r for r in rows if r["our_verdict"] in ("REVIEW", "BLOCK")]
    scorable = [r for r in rows if r["incomplete"] != "True"]
    scorable_flagged = [r for r in scorable if r["our_verdict"] in ("REVIEW", "BLOCK")]
    unscorable = [r for r in rows if r["incomplete"] == "True"]
    unscorable_flagged = [r for r in unscorable if r["our_verdict"] in ("REVIEW", "BLOCK")]

    write(
        "chart-failclosed.json",
        {
            "source": "benchmark.csv",
            "sourceSha256": hashlib.sha256(raw).hexdigest(),
            "harmless": len(rows),
            "flagged": len(flagged),
            "triageFpr": round(len(flagged) / len(rows), 3),
            "scorable": {
                "n": len(scorable),
                "flagged": len(scorable_flagged),
                "fpr": round(len(scorable_flagged) / len(scorable), 3) if scorable else 0,
            },
            "unscorable": {
                "n": len(unscorable),
                "flagged": len(unscorable_flagged),
                "fpr": round(len(unscorable_flagged) / len(unscorable), 3) if unscorable else 0,
            },
        },
    )


def build_recoding() -> None:
    """Parent vs codon-recoded sequence: DNA differs, protein does not."""
    raw = MANIFEST.read_bytes()
    rows = {r["id"]: r for r in csv.DictReader(raw.decode("utf-8").splitlines())}
    recoded_record = next(r for r in rows.values() if r["id"] == "REC-001")
    parent_id = recoded_record["parent_id"]
    recoded_id = recoded_record["id"]

    sequences = read_fasta(SEQUENCES)
    parent = sequences[parent_id]
    recoded = sequences[recoded_id]
    if len(parent) != len(recoded):
        raise SystemExit("parent and recoded lengths differ; alignment is not positional")

    changed = "".join("0" if a == b else "1" for a, b in zip(parent, recoded, strict=True))
    codons = [
        [parent[i : i + 3], recoded[i : i + 3]]
        for i in range(0, len(parent) - 2, 3)
    ]
    parent_protein = translate(parent)
    recoded_protein = translate(recoded)

    write(
        "recoding.json",
        {
            "source": "datasets/v1",
            "sourceSha256": hashlib.sha256(raw + SEQUENCES.read_bytes()).hexdigest(),
            "parentId": parent_id,
            "recodedId": recoded_id,
            "lengthNt": len(parent),
            "proteinLength": len(parent_protein.rstrip("*")),
            "basesChanged": changed.count("1"),
            "basesIdentical": changed.count("0"),
            "dnaIdentityPct": round(100 * changed.count("0") / len(parent), 1),
            "aminoAcidsChanged": sum(1 for a, b in zip(parent_protein, recoded_protein, strict=True) if a != b),
            "proteinIdentical": parent_protein == recoded_protein,
            "changed": changed,
            "codons": codons,
            "protein": list(parent_protein),
        },
    )


def main() -> None:
    build_scatter()
    build_failclosed()
    build_recoding()


if __name__ == "__main__":
    main()
