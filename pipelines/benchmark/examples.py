"""Generate cached demo examples from the production pipeline.

The UI can render a verdict and PDF without the API or a cold model. Every cached payload is
labelled ``cached: true`` and carries the same versions and disclaimer as a live result.
"""

from __future__ import annotations

import csv
import hashlib
import json
import shutil

from pipelines.common.config import DATASET_DIR, ROOT, VAR_DIR
from pipelines.pipeline import run_job
from pipelines.store import LocalStore

OUT = ROOT / "frontend" / "public" / "data" / "examples"


def load_sequences() -> dict[str, str]:
    out: dict[str, str] = {}
    rid = None
    for line in (DATASET_DIR / "sequences.fasta").read_text(encoding="utf-8").splitlines():
        if line.startswith(">"):
            rid = line[1:].split(None, 1)[0]
            out[rid] = ""
        elif line.strip() and rid:
            out[rid] += line.strip().upper()
    return out


def manifest() -> dict[str, dict]:
    with (DATASET_DIR / "manifest.csv").open(encoding="utf-8") as fh:
        return {row["id"]: row for row in csv.DictReader(fh)}


def build_example(store: LocalStore, *, job_id: str, slug: str, rid: str, sequence: str, meta: dict) -> dict:
    fasta = f">demo {meta.get('protein_name', rid)}\n{sequence}\n"
    input_hash = hashlib.sha256(sequence.encode()).hexdigest()
    store.create_job(
        job_id=job_id,
        fasta=fasta,
        filename=f"{slug}.fasta",
        input_hash=input_hash,
        client_key=None,
        client_id="example",
        input_meta={
            "filename": f"{slug}.fasta",
            "lengthNt": len(sequence),
            "sequenceCount": 1,
            "inputHash": input_hash,
        },
        versions={},
    )
    run_job(
        job_id,
        fasta,
        store,
        input_meta={
            "filename": f"{slug}.fasta",
            "lengthNt": len(sequence),
            "sequenceCount": 1,
            "inputHash": input_hash,
        },
        exclude_ids={rid},
    )
    result = store.get_result(job_id)
    assert result is not None
    pdf_path = store.report_path(job_id)
    pdf_name = f"{slug}.pdf"
    shutil.copyfile(pdf_path, OUT / pdf_name)
    payload = {
        "cached": True,
        "jobId": job_id,
        "slug": slug,
        "label": meta.get("protein_name", rid),
        "sourceId": rid,
        "accession": meta.get("accession", ""),
        "fasta": fasta,
        "result": result,
        "report": {"status": "READY", "downloadUrl": f"/data/examples/{pdf_name}"},
        "versions": result.get("versions", {}),
    }
    (OUT / f"{slug}.json").write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    return payload


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    shutil.rmtree(VAR_DIR / "examples", ignore_errors=True)
    store = LocalStore(VAR_DIR / "examples")
    meta = manifest()
    seqs = load_sequences()

    gfp_id = next(rid for rid, row in meta.items() if row["accession"] == "M62653.1")
    recoded = [row for row in meta.values() if row["label"] == "recoded"]
    recoded.sort(key=lambda row: row["id"])
    recoded_row = recoded[0]

    gfp = build_example(
        store,
        job_id="demo-gfp",
        slug="gfp",
        rid=gfp_id,
        sequence=seqs[gfp_id],
        meta=meta[gfp_id],
    )
    rec = build_example(
        store,
        job_id="demo-recoded",
        slug="recoded-toxin",
        rid=recoded_row["id"],
        sequence=seqs[recoded_row["id"]],
        meta=recoded_row,
    )
    print(f"gfp      -> {gfp['result']['verdict']} (risk {gfp['result']['riskScore']})")
    print(f"recoded  -> {rec['result']['verdict']} (risk {rec['result']['riskScore']})")
    print(f"wrote {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
