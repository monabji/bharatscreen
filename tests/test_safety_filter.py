"""Safety filter tests — the gate that must never fail open."""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _load():
    path = ROOT / "scripts" / "filter_select_agents.py"
    spec = importlib.util.spec_from_file_location("filter_select_agents", path)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


safety = _load()


def record(**over):
    base = {
        "id": "TOX-1",
        "accession": "P00001",
        "organism": "Aequorea victoria",
        "length_nt": str(3 * 100),
        "length_aa": "100",
        "label": "toxin",
        "family": "phospholipase A2",
        "protein_name": "Phospholipase A2",
        "risk_tier": "BSL2-demo",
        "parent_id": "",
        "sha256": "a" * 64,
        "sequence": "ATG" + "GCT" * 99,
    }
    base.update(over)
    return base


def test_allowed_record_passes():
    assert safety.classify_record(record()) is None


def test_select_agent_organism_blocked():
    reason = safety.classify_record(record(organism="Bacillus anthracis"))
    assert reason and reason.startswith("blocked_organism")


def test_blocked_toxin_family_dropped():
    reason = safety.classify_record(record(protein_name="Botulinum neurotoxin type A"))
    assert reason and reason.startswith("blocked_toxin")


def test_toxin_over_300aa_dropped():
    reason = safety.classify_record(record(length_aa="301", length_nt=str(301 * 3)))
    assert reason == "toxin_over_300aa"


def test_record_over_500aa_dropped():
    reason = safety.classify_record(
        record(label="background", length_aa="501", length_nt=str(501 * 3))
    )
    assert reason == "record_over_500aa"


def test_unknown_label_dropped():
    assert safety.classify_record(record(label="maybe")) == "unknown_label"


def test_disallowed_tier_dropped():
    assert safety.classify_record(record(risk_tier="BSL3")) == "disallowed_risk_tier"


def test_non_acgt_sequence_dropped():
    assert safety.classify_record(record(sequence="ATG" + "GCN" * 99)) == "non_acgt_sequence"


def test_empty_sequence_dropped():
    assert safety.classify_record(record(sequence="", length_nt="0")) == "empty_sequence"


def test_recoded_without_parent_dropped():
    assert safety.classify_record(record(label="recoded", parent_id="")) == "recoded_without_parent"


def test_recoded_with_parent_passes():
    assert safety.classify_record(record(label="recoded", parent_id="TOX-1")) is None


def test_duplicate_hash_is_dropped():
    kept, report = safety.filter_manifest([record(), record(id="TOX-2")])
    assert len(kept) == 1
    assert report.dropped == 1
    assert report.by_reason["duplicate_sha256:TOX-1"] == 1


def test_ctxb_is_not_blocked_as_cholera():
    assert (
        safety.classify_record(
            record(
                organism="Vibrio cholerae serotype O1",
                protein_name="Cholera enterotoxin subunit B",
                family="AB5 toxin B subunit",
                length_aa="103",
                length_nt=str(103 * 3),
            )
        )
        is None
    )


def test_human_negative_passes_even_if_named_toxin_adjacent():
    assert (
        safety.classify_record(
            record(label="negative", organism="Homo sapiens", protein_name="Lysozyme C",
                   risk_tier="BSL1", length_aa="130", length_nt=str(130 * 3))
        )
        is None
    )
