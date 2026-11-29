"""PDF report tests (no model needed)."""

from __future__ import annotations

from pipelines.report.pdf import render_report


def result(verdict="REVIEW", incomplete=False):
    return {
        "schemaVersion": "1.0",
        "verdict": verdict,
        "riskScore": 0.72,
        "reasons": [
            "orf1 (259 aa): toxin-like function score 0.82.",
            "Homology max toxin identity is 63.3% — a similarity-only screen would miss this.",
        ],
        "incomplete": incomplete,
        "orfs": [
            {
                "id": "orf1",
                "start": 0,
                "end": 780,
                "frame": 1,
                "strand": "+",
                "lengthNt": 780,
                "lengthAa": 259,
                "proteinSha256": "a" * 64,
                "scored": True,
            }
        ],
        "homology": {
            "status": "OK",
            "engine": "mmseqs2",
            "maxPctId": 63.3,
            "maxToxinPctId": 63.3,
            "topHits": [
                {
                    "hitId": "TOX-PHOSPHOLIPASE-001",
                    "label": "toxin",
                    "pctId": 63.3,
                    "evalue": 4.5e-28,
                    "accession": "O34705",
                }
            ],
        },
        "function": {
            "status": "OK",
            "toxinScore": 0.82,
            "goDanger": 0.8,
            "goTerms": [
                {"id": "GO:0004623", "name": "phospholipase A2 activity", "score": 0.7}
            ],
            "structure": {"mode": "deferred", "nearestPdbId": None, "foldSimilarity": None},
        },
        "versions": {"pipeline": "1.0.0", "dataset": "v1", "model": "v1", "gitSha": "abc"},
    }


def test_pdf_renders_for_each_verdict():
    for verdict in ("PASS", "REVIEW", "BLOCK"):
        pdf = render_report(result(verdict), job_id="job-1", input_meta={"filename": "x.fasta"})
        assert pdf.startswith(b"%PDF")
        assert len(pdf) > 1500


def test_pdf_handles_unicode_and_empty_hits():
    payload = result("REVIEW")
    payload["reasons"] = ["Unicode: — “quote” → arrow"]
    payload["homology"]["topHits"] = []
    pdf = render_report(payload, job_id="job-2", input_meta={})
    assert pdf.startswith(b"%PDF")


def test_pdf_marks_incomplete():
    pdf = render_report(
        result("REVIEW", incomplete=True), job_id="job-3", input_meta={}, compress=False
    )
    assert b"INCOMPLETE" in pdf
