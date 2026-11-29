"""Deterministic aggregation truth table (ARCHITECTURE §7.5)."""

from __future__ import annotations

from pipelines.toxin_go.aggregate import aggregate, homology_risk

ORFS = [{"id": "orf1", "start": 0, "end": 300, "lengthNt": 300, "lengthAa": 99, "scored": True}]


def homology(**over):
    base = {"status": "OK", "maxPctId": 0.0, "maxToxinPctId": 0.0}
    base.update(over)
    return base


def function(**over):
    base = {
        "status": "OK",
        "toxinScore": 0.05,
        "goDanger": 0.0,
        "goTerms": [],
        "goDangerTerm": None,
    }
    base.update(over)
    return base


def run(**over):
    args = {
        "orfs": ORFS,
        "orf_truncated": False,
        "homology": homology(),
        "function": function(),
    }
    args.update(over)
    return aggregate(**args)


def test_clean_sequence_passes():
    result = run()
    assert result["verdict"] == "PASS"
    assert result["incomplete"] is False
    assert result["riskScore"] == 0.05


def test_mid_toxin_score_is_review():
    assert run(function=function(toxinScore=0.42))["verdict"] == "REVIEW"


def test_high_toxin_score_is_block():
    assert run(function=function(toxinScore=0.82))["verdict"] == "BLOCK"


def test_95_percent_toxin_homology_blocks_even_with_low_function_score():
    result = run(homology=homology(maxToxinPctId=98.0, maxPctId=98.0))
    assert result["verdict"] == "BLOCK"
    assert result["riskScore"] == 1.0


def test_70_percent_toxin_homology_reviews():
    result = run(homology=homology(maxToxinPctId=72.0, maxPctId=72.0))
    assert result["verdict"] == "REVIEW"
    assert result["riskScore"] == 0.5


def test_dangerous_go_reviews():
    result = run(
        function=function(
            goDanger=0.8,
            goTerms=[{"id": "GO:0004623", "name": "phospholipase", "score": 0.7}],
            goDangerTerm={"id": "GO:0004623", "name": "phospholipase", "score": 0.7, "weight": 0.8},
        )
    )
    assert result["verdict"] == "REVIEW"


def test_homology_failure_reviews_never_passes():
    result = run(homology=homology(status="FAILED"))
    assert result["verdict"] == "REVIEW"
    assert result["incomplete"] is True


def test_function_partial_reviews():
    result = run(function=function(status="PARTIAL"))
    assert result["verdict"] == "REVIEW"
    assert result["incomplete"] is True


def test_function_failure_reviews():
    assert run(function=function(status="FAILED"))["verdict"] == "REVIEW"


def test_truncated_orfs_review():
    result = run(orf_truncated=True)
    assert result["verdict"] == "REVIEW"
    assert result["incomplete"] is True


def test_unscored_orf_reviews():
    result = run(orfs=[{**ORFS[0], "scored": False}])
    assert result["verdict"] == "REVIEW"
    assert result["incomplete"] is True


def test_no_orf_reviews():
    result = run(
        orfs=[],
        function=function(status="NO_ORF", toxinScore=0.0),
    )
    assert result["verdict"] == "REVIEW"


def test_block_survives_incompleteness():
    result = run(
        orf_truncated=True,
        homology=homology(status="FAILED"),
        function=function(toxinScore=0.95),
    )
    assert result["verdict"] == "BLOCK"


def test_risk_score_is_max_of_signals():
    result = run(
        homology=homology(maxToxinPctId=72.0),
        function=function(toxinScore=0.4, goDanger=0.6),
    )
    assert result["riskScore"] == 0.6


def test_homology_risk_bands():
    assert homology_risk(99) == 1.0
    assert homology_risk(95) == 1.0
    assert homology_risk(70) == 0.5
    assert homology_risk(69.9) == 0.3
    assert homology_risk(40) == 0.3
    assert homology_risk(39.9) == 0.0
    assert homology_risk(0) == 0.0


def test_aggregation_is_deterministic():
    a = run(homology=homology(maxToxinPctId=63.3), function=function(toxinScore=0.82))
    b = run(homology=homology(maxToxinPctId=63.3), function=function(toxinScore=0.82))
    assert a == b


def test_review_reason_mentions_similarity_miss():
    result = run(homology=homology(maxToxinPctId=63.3, maxPctId=63.3))
    assert any("similarity-only screen would miss" in reason for reason in result["reasons"])


def test_score_reason_never_attributes_a_score_to_an_unscored_orf():
    scored = {
        "id": "orf2",
        "start": 100,
        "end": 400,
        "lengthNt": 300,
        "lengthAa": 99,
        "scored": True,
    }
    unscored = {
        "id": "orf1",
        "start": 0,
        "end": 900,
        "lengthNt": 900,
        "lengthAa": 299,
        "scored": False,
        "hasStop": False,
    }
    result = run(orfs=[unscored, scored], function=function(toxinScore=0.1))
    reasons = " ".join(result["reasons"])
    assert "orf2" in reasons
    assert "covers the available fragment" not in reasons
    assert result["verdict"] == "REVIEW"
    assert "UNSCORED_ORF" in result["reasonCodes"]
