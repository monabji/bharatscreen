"""Deterministic risk aggregation (ARCHITECTURE §7).

No model, no LLM, no randomness. ``riskScore`` is the contract, not a display-only number:

    homologyRisk = 1.0 >=95% | 0.5 >=70% | 0.3 >=40% | 0.0
    goDangerCapped = min(max GO weight, 0.60)      # GO alone can only REVIEW
    riskScore = max(toxinScore, homologyRisk, goDangerCapped)
    BLOCK >=0.70 · REVIEW >=0.30 · PASS otherwise
    incomplete never PASSes; a BLOCK survives incomplete coverage.
"""

from __future__ import annotations

from pipelines.common.config import (
    BLOCK_THRESHOLD,
    GO_DANGER_CAP,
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
    codes: list[str] = []
    incomplete = False

    def flag(code: str, reason: str) -> None:
        nonlocal incomplete
        incomplete = True
        if code not in codes:
            codes.append(code)
        reasons.append(reason)

    if orf_truncated:
        flag("ORF_TRUNCATED", "More than 20 ORFs were found; only the 20 longest were scored.")
    if any(not orf.get("scored", False) for orf in orfs):
        flag(
            "UNSCORED_ORF",
            "At least one ORF was too long or over the cap and was not scored.",
        )
    if homology.get("status") != "OK":
        flag("HOMOLOGY_UNAVAILABLE", "Homology screening did not complete; the verdict cannot PASS.")
    function_status = function.get("status")
    if function_status == "FAILED":
        flag("FUNCTION_UNAVAILABLE", "The function model did not complete; the verdict cannot PASS.")
    elif function_status == "PARTIAL":
        incomplete = True
        if "UNSCORED_ORF" not in codes:
            codes.append("UNSCORED_ORF")
        reasons.append("Function coverage is partial; the verdict cannot PASS.")
    elif function_status == "NO_ORF" or not orfs:
        flag("NO_ANALYZABLE_ORF", "No analyzable ORF was found; screening is inconclusive.")
    elif function_status != "OK":
        flag(
            "FUNCTION_UNAVAILABLE",
            "The function branch did not report a usable status; the verdict cannot PASS.",
        )

    toxin_score = float(function.get("toxinScore") or 0.0)
    max_toxin_pct = float(homology.get("maxToxinPctId") or 0.0)
    max_pct = float(homology.get("maxPctId") or 0.0)
    go_danger_raw = float(function.get("goDanger") or 0.0)
    go_danger = min(go_danger_raw, GO_DANGER_CAP)
    h_risk = homology_risk(max_toxin_pct)
    risk = max(toxin_score, h_risk, go_danger)

    scored_orfs = [orf for orf in orfs if orf.get("scored")]
    top_scored = max(scored_orfs, key=lambda orf: orf.get("lengthNt", 0), default=None)
    if top_scored:
        reasons.append(
            f"{top_scored['id']} ({top_scored['lengthAa']} aa): toxin-like function score "
            f"{toxin_score:.2f}."
        )
    elif orfs:
        reasons.append(
            "No ORF could be scored (ambiguous codons, missing stop, or over the length cap); "
            "the function score is not available."
        )

    if toxin_score >= BLOCK_THRESHOLD:
        reasons.append("Function score is at or above the 0.70 block threshold.")
    elif toxin_score >= REVIEW_THRESHOLD:
        reasons.append("Function score is in the 0.30 to 0.70 review band.")

    danger_term = function.get("goDangerTerm")
    if danger_term and go_danger >= REVIEW_THRESHOLD:
        cap_note = (
            f", capped at {GO_DANGER_CAP:.2f}" if go_danger_raw > GO_DANGER_CAP else ""
        )
        reasons.append(
            f"Dangerous GO term: {danger_term['id']} {danger_term['name']} "
            f"(score {danger_term['score']:.2f}, weight {go_danger_raw:.2f}{cap_note})."
        )

    if max_toxin_pct >= TOXIN_HIT_BLOCK_PCT:
        reasons.append(f"Homology identity to a toxin reference is {max_toxin_pct:.1f}% (block rule).")
    elif max_toxin_pct >= TOXIN_HIT_REVIEW_PCT:
        reasons.append(f"Homology identity to a toxin reference is {max_toxin_pct:.1f}% (review band).")
    elif max_toxin_pct >= 40.0:
        if risk >= BLOCK_THRESHOLD:
            reasons.append(
                f"Homology identity to a toxin reference is {max_toxin_pct:.1f}%, below the 70% rule, "
                "so a similarity-only screen would miss it. The function evidence is what blocks it."
            )
        else:
            reasons.append(
                f"Homology identity to a toxin reference is {max_toxin_pct:.1f}%, below the 70% rule, "
                "so a similarity-only screen would miss it. The composite score enters the review band."
            )
    elif max_pct >= TOXIN_HIT_REVIEW_PCT:
        reasons.append(
            f"Homology top hit is {max_pct:.1f}% identity but not to a toxin reference."
        )
    else:
        reasons.append(
            f"Homology max toxin identity is {max_toxin_pct:.1f}%. "
            "No toxin reference matched, so the function score carries this decision."
        )

    if risk >= BLOCK_THRESHOLD:
        verdict = "BLOCK"
    elif risk >= REVIEW_THRESHOLD:
        verdict = "REVIEW"
    else:
        verdict = "PASS"

    # GO alone cannot block: the cap keeps goDanger <= 0.60. A hard BLOCK survives incompleteness.
    if incomplete and verdict != "BLOCK":
        verdict = "REVIEW"

    return {
        "verdict": verdict,
        "riskScore": round(min(max(risk, 0.0), 1.0), 3),
        "reasons": reasons,
        "reasonCodes": codes,
        "incomplete": incomplete,
    }
