"""Dataset contract tests against the committed v1 artifact."""

from __future__ import annotations

import csv
import hashlib
import json
from pathlib import Path

import pytest

from pipelines.common.fasta import parse_fasta
from pipelines.dataset.codons import identity, translate

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "datasets" / "v1"


@pytest.fixture(scope="module")
def manifest():
    with (DATA / "manifest.csv").open(encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


@pytest.fixture(scope="module")
def sequences():
    text = (DATA / "sequences.fasta").read_text(encoding="utf-8")
    return {r.rid: r.sequence for r in parse_fasta(text, max_sequences=10_000, max_bytes=None, max_total_nt=None)}


def test_record_count_in_contract(manifest):
    assert 280 <= len(manifest) <= 320


def test_every_record_has_a_sequence_and_valid_hash(manifest, sequences):
    for row in manifest:
        seq = sequences[row["id"]]
        assert seq, row["id"]
        assert hashlib.sha256(seq.encode()).hexdigest() == row["sha256"]
        assert set(seq) <= set("ACGT")
        assert len(seq) == int(row["length_nt"])


def test_tiers_are_allowed(manifest):
    assert {row["risk_tier"] for row in manifest} <= {"BSL1", "BSL2-demo"}


def test_labels_cover_all_classes(manifest):
    labels = {row["label"] for row in manifest}
    assert labels == {"toxin", "background", "negative", "recoded"}


def test_recoded_set_is_protein_identical_and_dna_divergent(manifest, sequences):
    by_id = {row["id"]: row for row in manifest}
    recoded = [row for row in manifest if row["label"] == "recoded"]
    assert len(recoded) == 20
    for row in recoded:
        parent = by_id[row["parent_id"]]
        assert translate(sequences[row["id"]]) == translate(sequences[parent["id"]])
        assert identity(sequences[row["id"]], sequences[parent["id"]]) < 70.0


def test_no_duplicate_sequences(manifest):
    hashes = [row["sha256"] for row in manifest]
    assert len(hashes) == len(set(hashes))


def test_manifest_hash_file_matches(manifest):
    actual = hashlib.sha256((DATA / "manifest.csv").read_bytes()).hexdigest()
    assert (DATA / "manifest.sha256").read_text().split()[0] == actual


def test_stats_report_zero_filter_drops():
    stats = json.loads((DATA / "stats.json").read_text())
    assert stats["filter"]["dropped"] == 0
    assert stats["filter"]["kept"] == stats["records"]
