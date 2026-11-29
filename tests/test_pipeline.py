"""End-to-end pipeline tests against the real model artifacts.

Skipped when the ONNX model is absent (CI), because model weights are not committed.
"""

from __future__ import annotations

import csv

import pytest

from pipelines.common.config import DATASET_DIR, MODEL_DIR
from pipelines.pipeline import run_job
from pipelines.store import LocalStore

pytest.importorskip("onnxruntime")
pytest.importorskip("transformers")

HAS_MODEL = (MODEL_DIR / "esm2_onnx" / "model_int8.onnx").exists()
pytestmark = pytest.mark.skipif(not HAS_MODEL, reason="ONNX model artifacts not built")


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


def run(store: LocalStore, job_id: str, fasta: str, filename: str):
    import hashlib

    input_hash = hashlib.sha256(fasta.encode()).hexdigest()
    store.create_job(
        job_id=job_id,
        fasta=fasta,
        filename=filename,
        input_hash=input_hash,
        client_key=None,
        client_id="test",
        input_meta={
            "filename": filename,
            "lengthNt": len(fasta),
            "sequenceCount": 1,
            "inputHash": input_hash,
        },
        versions={},
    )
    result = run_job(
        job_id,
        fasta,
        store,
        input_meta={
            "filename": filename,
            "lengthNt": len(fasta),
            "sequenceCount": 1,
            "inputHash": input_hash,
        },
    )
    return result


def test_gfp_passes_end_to_end(tmp_path):
    sequences = load_sequences()
    store = LocalStore(tmp_path)
    gfp = sequences["NEG-NCBI-058"]
    result = run(store, "job-gfp", f">gfp\n{gfp}\n", "gfp.fasta")
    assert result["verdict"] == "PASS"
    assert result["function"]["toxinScore"] < 0.30
    assert result["reasonCodes"] == []
    assert result["orfs"][0]["proteinSnippet"]
    assert len(result["orfs"][0]["proteinSnippet"]) <= 24
    job = store.get_job("job-gfp")
    assert job["status"] == "DONE"
    assert job["report"]["status"] == "READY"
    pdf = store.report_path("job-gfp").read_bytes()
    assert pdf.startswith(b"%PDF")
    assert store.get_result("job-gfp")["verdict"] == "PASS"


def test_recoded_toxin_blocks_end_to_end(tmp_path):
    with (DATASET_DIR / "manifest.csv").open(encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))
    recoded = next(row for row in rows if row["label"] == "recoded")
    sequences = load_sequences()
    store = LocalStore(tmp_path)
    dna = sequences[recoded["id"]]
    result = run(store, "job-rec", f">recoded\n{dna}\n", "recoded.fasta")
    assert result["verdict"] == "BLOCK"
    assert result["homology"]["maxToxinPctId"] < 70.0
    assert result["function"]["toxinScore"] >= 0.70
    assert any("similarity-only screen would miss" in reason for reason in result["reasons"])
    assert len(result["orfs"]) >= 1
    assert all(orf["scored"] is True for orf in result["orfs"])
    assert all(orf["proteinSnippet"] is None for orf in result["orfs"])


def test_ambiguous_orf_fails_closed_to_review(tmp_path):
    store = LocalStore(tmp_path)
    body = ">n\n" + "ATG" + ("NNN" * 24) + "TAA" + "\n"
    result = run(store, "job-n", body, "n.fasta")
    assert result["verdict"] == "REVIEW"
    assert result["function"]["status"] == "PARTIAL"
    assert "UNSCORED_ORF" in result["reasonCodes"]
    assert result["orfs"][0]["scored"] is False


def test_unterminated_orf_fails_closed_to_review(tmp_path):
    store = LocalStore(tmp_path)
    body = ">no-stop\n" + "ATG" + ("AAA" * 30) + "\n"
    result = run(store, "job-stop", body, "no-stop.fasta")
    assert result["verdict"] == "REVIEW"
    assert result["orfs"][0]["hasStop"] is False
    assert result["orfs"][0]["scored"] is False
    assert result["function"]["status"] == "PARTIAL"
    assert "UNSCORED_ORF" in result["reasonCodes"]


def test_multi_record_input_is_screened(tmp_path):
    sequences = load_sequences()
    with (DATASET_DIR / "manifest.csv").open(encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))
    negative = next(row for row in rows if row["label"] == "negative")
    store = LocalStore(tmp_path)
    body = f">a\n{sequences['NEG-NCBI-058']}\n>b\n{sequences[negative['id']]}\n"
    result = run(store, "job-multi", body, "multi.fasta")
    assert result["verdict"] in ("PASS", "REVIEW")
    assert len(result["orfs"]) <= 20
