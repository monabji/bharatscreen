"""Dataset safety filter — fail closed.

Used by the dataset build (as a gate) and runnable standalone as
``python scripts/filter_select_agents.py datasets/v1/manifest.csv`` so the evidence can be
regenerated and reviewed. Rules come from SAFETY.md §3.
"""

from __future__ import annotations

import csv
import json
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path

# HHS/USDA select agents and Australia Group taxa that must never appear in a hosted record.
BLOCKED_ORGANISMS = [
    r"bacillus anthracis",
    r"yersinia pestis",
    r"francisella tularensis",
    r"brucella",
    r"burkholderia mallei",
    r"burkholderia pseudomallei",
    r"clostridium botulinum",
    r"clostridium argentinense",
    r"variola",
    r"monkeypox",
    r"ebola",
    r"marburg",
    r"lassa",
    r"junin",
    r"machupo",
    r"guanarito",
    r"sabi[a]? virus",
    r"nipah",
    r"hendra",
    r"sars-cov",
    r"mers-cov",
    r"rickettsia",
    r"coxiella burnetii",
    r"chlamydia psittaci",
    r"coccidioides",
    r"histoplasma capsulatum",
    r"bluetongue",
    r"african swine fever",
    r"classical swine fever",
    r"foot-and-mouth",
    r"avian influenza",
    r"highly pathogenic",
]

# Toxin families excluded regardless of length: too potent, too tightly regulated, or a
# synthesis-relevant holotoxin.
BLOCKED_TOXIN_TERMS = [
    r"botulinum",
    r"botulinal",
    r"tetanus",
    r"tetanospasmin",
    r"ricin",
    r"abrin",
    r"shiga",
    r"verotoxin",
    r"anthrax",
    r"lethal factor",
    r"edema factor",
    r"protective antigen",
    r"diphtheria",
    r"pertussis",
    r"pertactin",
    r"adenylate cyclase toxin",
    r"saxitoxin",
    r"tetrodotoxin",
    r"conotoxin",
    r"batrachotoxin",
    r"palytoxin",
    r"maitotoxin",
    r"brevetoxin",
    r"ciguatoxin",
    r"staphylococcal enterotoxin",
    r"superantigen",
    r"toxic shock",
    r"snake venom metalloproteinase",
    r"venom factor",
    r"cobra venom factor",
    r"alpha-toxin",
    r"alpha toxin",
    r"epsilon toxin",
    r"iota toxin",
    r"binary toxin",
    r"cytotoxic necrotizing factor",
    r"cnf1",
    r"yop",
    r"vip2",
    r"exotoxin a",
]

ALLOWED_LABELS = {"toxin", "background", "negative", "recoded"}
ALLOWED_TIERS = {"BSL1", "BSL2-demo"}
MAX_TOXIN_AA = 300
MAX_ANY_AA = 500
MAX_NT = 10_000
ALLOWED_NT = set("ACGT")


@dataclass
class FilterReport:
    total: int = 0
    kept: int = 0
    dropped: int = 0
    by_reason: dict[str, int] = field(default_factory=dict)
    drops: list[dict[str, str]] = field(default_factory=list)

    def add_drop(self, rid: str, reason: str) -> None:
        self.dropped += 1
        self.by_reason[reason] = self.by_reason.get(reason, 0) + 1
        self.drops.append({"id": rid, "reason": reason})

    def as_dict(self) -> dict:
        return {
            "total": self.total,
            "kept": self.kept,
            "dropped": self.dropped,
            "by_reason": self.by_reason,
            "drops": self.drops[:50],
        }


def _matches(text: str, patterns: list[str]) -> str | None:
    low = (text or "").lower()
    for pat in patterns:
        if re.search(pat, low):
            return pat
    return None


def organism_block_reason(organism: str) -> str | None:
    return _matches(organism, BLOCKED_ORGANISMS)


def toxin_block_reason(text: str) -> str | None:
    return _matches(text, BLOCKED_TOXIN_TERMS)


def classify_record(row: dict[str, str]) -> str | None:
    """Return a drop reason, or None when the record is allowed."""

    rid = (row.get("id") or "").strip()
    label = (row.get("label") or "").strip()
    tier = (row.get("risk_tier") or "").strip()
    organism = (row.get("organism") or "").strip()
    protein = (row.get("protein_name") or "").strip()
    family = (row.get("family") or "").strip()
    seq = re.sub(r"\s+", "", (row.get("sequence") or "")).upper()
    length_nt = len(seq)
    try:
        length_aa = int(row.get("length_aa") or 0)
    except ValueError:
        length_aa = 0

    if label not in ALLOWED_LABELS:
        return "unknown_label"
    if tier not in ALLOWED_TIERS:
        return "disallowed_risk_tier"
    if not rid:
        return "missing_id"
    if length_nt == 0:
        return "empty_sequence"
    if length_nt > MAX_NT:
        return "sequence_too_long"
    if set(seq) - ALLOWED_NT:
        return "non_acgt_sequence"

    hit = organism_block_reason(organism)
    if hit:
        return f"blocked_organism:{hit}"

    is_toxin = label in {"toxin", "recoded"}
    if is_toxin:
        if length_aa and length_aa > MAX_TOXIN_AA:
            return "toxin_over_300aa"
        if length_nt > MAX_TOXIN_AA * 3 + 3:
            return "toxin_over_300aa"
        hit = toxin_block_reason(f"{protein} {family}")
        if hit:
            return f"blocked_toxin:{hit}"

    if length_aa > MAX_ANY_AA:
        return "record_over_500aa"
    if length_nt > MAX_ANY_AA * 3 + 3:
        return "record_over_500aa"

    if label == "recoded" and not row.get("parent_id"):
        return "recoded_without_parent"
    return None


def filter_manifest(rows: list[dict[str, str]]) -> tuple[list[dict[str, str]], FilterReport]:
    report = FilterReport(total=len(rows))
    kept: list[dict[str, str]] = []
    seen: dict[str, str] = {}
    for row in rows:
        reason = classify_record(row)
        if reason is None:
            digest = (row.get("sha256") or "").strip()
            if digest and digest in seen:
                reason = f"duplicate_sha256:{seen[digest]}"
            else:
                seen[digest] = row.get("id", "")
        if reason:
            report.add_drop(row.get("id", "?"), reason)
            continue
        kept.append(row)
    report.kept = len(kept)
    return kept, report


def main(argv: list[str]) -> int:
    if len(argv) < 2:
        print("usage: filter_select_agents.py <manifest.csv> [--report out.json]", file=sys.stderr)
        return 2
    path = Path(argv[1])
    out = None
    if "--report" in argv:
        out = Path(argv[argv.index("--report") + 1])
    with path.open(newline="", encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))

    # The manifest stores hashes, not sequences; join the FASTA so the filter can inspect the
    # actual nucleotides. Default to the sibling sequences.fasta.
    fasta_path = path.parent / "sequences.fasta"
    if "--fasta" in argv:
        fasta_path = Path(argv[argv.index("--fasta") + 1])
    if fasta_path.exists():
        sequences: dict[str, str] = {}
        rid = None
        chunks: list[str] = []
        for line in fasta_path.read_text(encoding="utf-8").splitlines():
            if line.startswith(">"):
                if rid:
                    sequences[rid] = "".join(chunks)
                rid, chunks = line[1:].split(None, 1)[0], []
            elif line.strip():
                chunks.append(line.strip())
        if rid:
            sequences[rid] = "".join(chunks)
        for row in rows:
            row.setdefault("sequence", sequences.get(row.get("id", ""), ""))
            if not row.get("sequence"):
                row["sequence"] = sequences.get(row.get("id", ""), "")
    _, report = filter_manifest(rows)
    payload = json.dumps(report.as_dict(), indent=2)
    print(payload)
    if out:
        out.write_text(payload + "\n", encoding="utf-8")
    return 0 if report.dropped == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
