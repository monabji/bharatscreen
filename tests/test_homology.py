"""Homology contract tests: max identity across all hits, missing manifest fails closed."""

from __future__ import annotations

import pytest

from pipelines.homology import baseline


def hit(hit_id: str, label: str, pct: float):
    return baseline.Hit(hit_id=hit_id, label=label, pct_id=pct, evalue=1e-10, aln_len=500)


def test_max_toxin_identity_is_computed_before_top_three_truncation(monkeypatch):
    manifest = {
        "bg1": {"label": "background", "accession": "A1", "organism": "x"},
        "bg2": {"label": "background", "accession": "A2", "organism": "x"},
        "bg3": {"label": "background", "accession": "A3", "organism": "x"},
        "tox1": {"label": "toxin", "accession": "T1", "organism": "x"},
    }
    monkeypatch.setattr(baseline, "load_manifest", lambda: manifest)
    monkeypatch.setattr(baseline, "_mmseqs_available", lambda: True)
    monkeypatch.setattr(
        baseline,
        "search_mmseqs",
        lambda dna, timeout=50.0: [
            hit("bg1", "background", 99.0),
            hit("bg2", "background", 98.0),
            hit("bg3", "background", 97.0),
            hit("tox1", "toxin", 85.0),
        ],
    )
    payload = baseline.search("ACGT" * 100)
    assert payload["maxPctId"] == 99.0
    assert payload["maxToxinPctId"] == 85.0
    assert len(payload["topHits"]) == 3
    assert payload["topHits"][0]["hitId"] == "bg1"


def test_missing_manifest_fails_closed(monkeypatch):
    monkeypatch.setattr(baseline, "load_manifest", lambda: {})
    monkeypatch.setattr(baseline, "_mmseqs_available", lambda: True)
    monkeypatch.setattr(
        baseline, "search_mmseqs", lambda dna, timeout=50.0: [hit("bg1", "unknown", 99.0)]
    )
    with pytest.raises(baseline.HomologyError):
        baseline.search("ACGT" * 100)


def test_fallback_is_marked_approximate(monkeypatch):
    manifest = {"bg1": {"label": "background", "accession": "A1", "organism": "x"}}
    monkeypatch.setattr(baseline, "load_manifest", lambda: manifest)
    monkeypatch.setattr(baseline, "_mmseqs_available", lambda: False)
    monkeypatch.setattr(
        baseline, "search_fallback", lambda dna, exclude_ids=None: [hit("bg1", "background", 80.0)]
    )
    payload = baseline.search("ACGT" * 100)
    assert payload["engine"] == "kmer+edlib"
    assert payload["evalueApprox"] is True
