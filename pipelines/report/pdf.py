"""One-page advisory PDF report (fpdf2, no system libraries)."""

from __future__ import annotations

import json
import re
from datetime import UTC, datetime
from io import BytesIO

from fpdf import FPDF

from pipelines.common.config import MODEL_DIR

VERDICT_COLORS = {
    "PASS": (28, 107, 69),
    "REVIEW": (154, 91, 0),
    "BLOCK": (165, 35, 27),
}

_TRANSLATIONS = str.maketrans(
    {
        "\u2013": "-",
        "\u2014": "-",
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u2192": "->",
        "\u2026": "...",
        "\u00b5": "u",
    }
)


def _ascii(text: str, limit: int | None = None) -> str:
    clean = (text or "").translate(_TRANSLATIONS)
    clean = re.sub(r"[^\x20-\x7e\n]", " ", clean)
    clean = re.sub(r"\s+", " ", clean).strip()
    if limit and len(clean) > limit:
        clean = clean[: limit - 1].rstrip() + "..."
    return clean


def _line(pdf: FPDF, height: float, text: str, *, size: int = 9, style: str = "") -> None:
    pdf.set_font("Helvetica", style, size)
    pdf.multi_cell(0, height, text, new_x="LMARGIN", new_y="NEXT")


def render_report(
    result: dict, *, job_id: str, input_meta: dict | None = None, compress: bool = True
) -> bytes:
    input_meta = input_meta or {}
    verdict = result.get("verdict", "REVIEW")
    color = VERDICT_COLORS.get(verdict, VERDICT_COLORS["REVIEW"])
    versions = result.get("versions", {})

    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_compression(compress)
    pdf.set_auto_page_break(auto=True, margin=12)
    pdf.add_page()
    pdf.set_margins(14, 12, 14)

    # Header
    pdf.set_fill_color(20, 22, 15)
    pdf.set_text_color(244, 241, 232)
    pdf.set_font("Helvetica", "B", 15)
    pdf.cell(0, 9, "BHARATSCREEN", fill=True, new_x="LMARGIN", new_y="NEXT")
    pdf.set_text_color(20, 22, 15)
    pdf.set_font("Helvetica", "", 8)
    pdf.cell(
        0,
        5,
        _ascii("Function-level biosecurity screening - advisory report"),
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.ln(3)

    generated = datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC")
    pdf.set_font("Helvetica", "", 7.5)
    pdf.set_text_color(90, 94, 82)
    meta = (
        f"Job {job_id}  |  {generated}  |  input hash "
        f"{(result.get('inputHash') or input_meta.get('inputHash') or '')[:20]}  |  "
        f"{input_meta.get('filename', 'input.fasta')}  |  "
        f"{input_meta.get('lengthNt', 0)} nt / {input_meta.get('sequenceCount', 0)} record(s)"
    )
    pdf.multi_cell(0, 4, _ascii(meta), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    # Verdict block
    pdf.set_fill_color(*color)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 20)
    pdf.cell(45, 14, verdict, fill=True, align="C")
    pdf.set_font("Helvetica", "B", 10)
    pdf.cell(
        0,
        14,
        _ascii(
            f"  Risk score {result.get('riskScore', 0):.2f} / 1.00"
            + ("   |  INCOMPLETE SCREEN" if result.get("incomplete") else "")
        ),
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.set_text_color(20, 22, 15)
    pdf.ln(2)

    if verdict == "PASS":
        note = (
            "Advisory only. A PASS is not clearance to order or use this sequence. "
            "Institutional review still applies."
        )
    else:
        note = (
            "Action required: a PI and the Institutional Biosafety Committee (IBSC) must review "
            "this result before any synthesis order or experiment. Screening is advisory, not "
            "clearance."
        )
    pdf.set_fill_color(235, 230, 217)
    pdf.set_font("Helvetica", "B", 8)
    pdf.multi_cell(0, 4.2, _ascii(note), fill=True, new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    # Reasons
    pdf.set_font("Helvetica", "B", 9)
    pdf.cell(0, 5, "Why", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 8)
    for reason in (result.get("reasons") or [])[:5]:
        pdf.multi_cell(0, 4.2, _ascii(f"- {reason}"), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(2)

    # ORF table
    orfs = result.get("orfs") or []
    pdf.set_font("Helvetica", "B", 9)
    pdf.cell(0, 5, f"Open reading frames (top {min(len(orfs), 6)} of {len(orfs)})", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "B", 7.5)
    widths = (18, 26, 12, 14, 16, 20)
    headers = ("ORF", "Span", "Frame", "Strand", "Length aa", "Scored")
    for width, header in zip(widths, headers, strict=True):
        pdf.cell(width, 4.5, header, border="B")
    pdf.ln()
    pdf.set_font("Helvetica", "", 7.5)
    for orf in orfs[:6]:
        values = (
            orf.get("id", ""),
            f"{orf.get('start', 0)}-{orf.get('end', 0)}",
            str(orf.get("frame", "")),
            orf.get("strand", "+"),
            str(orf.get("lengthAa", "")),
            "yes" if orf.get("scored", True) else "NO",
        )
        for width, value in zip(widths, values, strict=True):
            pdf.cell(width, 4.5, _ascii(str(value)))
        pdf.ln()
    pdf.ln(2)

    # Homology
    homology = result.get("homology") or {}
    pdf.set_font("Helvetica", "B", 9)
    pdf.cell(
        0,
        5,
        f"Homology baseline - {homology.get('engine', 'n/a')} (max toxin identity "
        f"{homology.get('maxToxinPctId', 0):.1f}%)",
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.set_font("Helvetica", "B", 7.5)
    hwidths = (34, 22, 16, 22, 38)
    for width, header in zip(hwidths, ("Hit", "Accession", "Identity", "E-value", "Label"), strict=True):
        pdf.cell(width, 4.5, header, border="B")
    pdf.ln()
    pdf.set_font("Helvetica", "", 7.5)
    hits = homology.get("topHits") or []
    if not hits:
        pdf.cell(0, 4.5, "No hit above the reporting threshold.", new_x="LMARGIN", new_y="NEXT")
    for hit in hits[:3]:
        values = (
            _ascii(hit.get("hitId", ""), 22),
            hit.get("accession", ""),
            f"{hit.get('pctId', 0):.1f}%",
            f"{float(hit.get('evalue', 0)):.1e}",
            hit.get("label", ""),
        )
        for width, value in zip(hwidths, values, strict=True):
            pdf.cell(width, 4.5, _ascii(str(value)))
        pdf.ln()
    pdf.ln(2)

    # Function
    function = result.get("function") or {}
    pdf.set_font("Helvetica", "B", 9)
    pdf.cell(0, 5, "Function model", new_x="LMARGIN", new_y="NEXT")
    structure = function.get("structure") or {}
    pdf.set_font("Helvetica", "", 8)
    pdf.multi_cell(
        0,
        4.2,
        _ascii(
            f"Toxin-like score {function.get('toxinScore', 0):.2f} (0 = none, 1 = strong). "
            f"Structure: {structure.get('mode', 'deferred')}"
            + (
                f", nearest PDB {structure.get('nearestPdbId')} "
                f"(embedding similarity {structure.get('foldSimilarity')})"
                if structure.get("nearestPdbId")
                else ""
            )
            + "."
        ),
        new_x="LMARGIN",
        new_y="NEXT",
    )
    go_terms = function.get("goTerms") or []
    if go_terms:
        terms = "; ".join(
            f"{term['id']} {term['name']} ({term['score']:.2f})" for term in go_terms[:5]
        )
        pdf.multi_cell(0, 4.2, _ascii(f"Top GO terms: {terms}"), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    # Benchmark context (one line, from the frozen summary when available).
    summary = {}
    summary_path = MODEL_DIR / "benchmark_summary.json"
    if summary_path.exists():
        try:
            summary = json.loads(summary_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            summary = {}
    if summary:
        context = (
            f"Benchmark context: {summary.get('n', '?')} public records; the 70% homology rule "
            f"missed {summary.get('recoded_missed_by_homology', '?')} of "
            f"{summary.get('recoded_total', '?')} recoded sequences; BharatScreen missed "
            f"{summary.get('recoded_missed_by_bharatscreen', '?')}."
        )
        pdf.set_font("Helvetica", "B", 7.5)
        pdf.multi_cell(0, 3.6, _ascii(context), new_x="LMARGIN", new_y="NEXT")
        pdf.ln(1)

    # Footer
    pdf.set_draw_color(180, 175, 160)
    pdf.line(14, pdf.get_y(), 196, pdf.get_y())
    pdf.ln(1.5)
    pdf.set_font("Helvetica", "", 6.5)
    pdf.set_text_color(90, 94, 82)
    accessions = ", ".join(
        sorted({hit.get("accession", "") for hit in hits[:3] if hit.get("accession")})
    )
    footer = (
        f"Versions: pipeline {versions.get('pipeline', 'n/a')} / dataset "
        f"{versions.get('dataset', 'n/a')} / model {versions.get('model', 'n/a')} / "
        f"git {versions.get('gitSha', 'n/a')}. "
        f"Reference accessions: {accessions or 'none'}. "
        "Dataset contains public, non-hazardous fragments only; no full hazardous sequence is "
        "stored or printed. Screening uses a small protein language model and a DNA homology "
        "baseline; it can miss genuinely novel hazards and is not clinical or regulatory advice. "
        "Aligned to DBT 2017 recombinant DNA guidelines; IBSC sign-off required for REVIEW/BLOCK."
    )
    pdf.multi_cell(0, 3.2, _ascii(footer), new_x="LMARGIN", new_y="NEXT")

    buffer = BytesIO()
    pdf.output(buffer)
    return buffer.getvalue()
