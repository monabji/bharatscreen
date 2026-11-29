"""Deterministic risk aggregation (ARCHITECTURE §7.5).

No model, no LLM, no randomness. Given the same branch payloads, this returns the same verdict
and reasons forever. Tests cover the full truth table.
"""

from __future__ import annotations

from pipelines.common.config import (
    BLOCK_THRESHOLD,
    GO_DANGER_REVIEW,
    HOMOLOGY_RISK_BANDS,
    REVIEW_THRESHOLD,
    TOXIN_HIT_BLOCK_PCT,
    TOXIN_HIT_REVIEW_PCT,
)


def homology_risk(max_toxin_pct: float) -> float:
    for threshold, value in HOMOLOGY_RISK_BANDS:
        if max_toxin_pct >= threshold:
            return value
    return 0.0


def aggregate(
    *,
    orfs: list[dict],
    orf_truncated: bool,
    homology: dict,
    function: dict,
) -> dict:
    reasons: list[str] = []
    incomplete = False

    if orf_truncated:
        incomplete = True
        reasons.append("More than 20 ORFs were found; only the 20 longest were scored.")
    if any(not orf.get("scored", True) for orf in orfs):
        incomplete = True
        reasons.append("At least one ORF was too long or over the cap and was not scored.")
    if homology.get("status") != "OK":
        incomplete = True
        reasons.append("Homology screening did not complete; the verdict cannot be a PASS.")
    if function.get("status") in ("PARTIAL", "FAILED", "NO_ORF"):
        incomplete = True
    if function.get("status") == "NO_ORF":
        reasons.append("No analyzable ORF was found; screening is inconclusive.")

    toxin_score = float(function.get("toxinScore") or 0.0)
    max_toxin_pct = float(homology.get("maxToxinPctId") or 0.0)
    max_pct = float(homology.get("maxPctId") or 0.0)
    go_danger = float(function.get("goDanger") or 0.0)
    h_risk = homology_risk(max_toxin_pct)
    risk = max(toxin_score, h_risk, go_danger)

    top_orf = max(orfs, key=lambda o: o.get("lengthNt", 0), default=None)
    if top_orf:
        reasons.append(
            f"{top_orf['id']} ({top_orf['lengthAa']} aa): toxin-like function score {toxin_score:.2f}."
        )
    if toxin_score >= BLOCK_THRESHOLD:
        reasons.append("Function score is above the 0.70 block threshold.")
    elif toxin_score >= REVIEW_THRESHOLD:
        reasons.append("Function score is in the 0.30–0.70 review band.")

    danger_term = function.get("goDangerTerm")
    if danger_term and go_danger >= GO_DANGER_REVIEW:
        reasons.append(
            f"Dangerous GO term: {danger_term['id']} {danger_term['name']} "
            f"({danger_term['score']:.2f}, weight {go_danger:.2f})."
        )

    if max_toxin_pct >= TOXIN_HIT_BLOCK_PCT:
        reasons.append(f"Homology identity to a toxin reference is {max_toxin_pct:.1f}% (block rule).")
    elif max_toxin_pct >= TOXIN_HIT_REVIEW_PCT:
        reasons.append(f"Homology identity to a toxin reference is {max_toxin_pct:.1f}%.")
    elif max_pct >= TOXIN_HIT_REVIEW_PCT:
        reasons.append(
            f"Homology top hit is {max_pct:.1f}% identity but not to a toxin reference."
        )
    else:
        reasons.append(
            f"Homology max toxin identity is {max_toxin_pct:.1f}% — "
            "a similarity-only screen would miss this sequence."
        )

    # Hard overrides first.
    if max_toxin_pct >= TOXIN_HIT_BLOCK_PCT or toxin_score >= BLOCK_THRESHOLD:
        verdict = "BLOCK"
    elif toxin_score >= REVIEW_THRESHOLD or go_danger >= GO_DANGER_REVIEW or max_toxin_pct >= TOXIN_HIT_REVIEW_PCT or function.get("status") == "NO_ORF":
        verdict = "REVIEW"
    else:
        verdict = "PASS"

    # Fail closed: an incomplete screen can never PASS. A hard BLOCK survives incompleteness.
    if incomplete and verdict == "PASS":
        verdict = "REVIEW"
        reasons.append("Screening was incomplete; the verdict was raised to REVIEW (fail closed).")

    return {
        "verdict": verdict,
        "riskScore": round(min(max(risk, 0.0), 1.0), 3),
        "reasons": reasons,
        "incomplete": incomplete,
    }
