"""FASTA parsing and validation.

Pure standard library: this module is imported by the API Lambda, the pipeline Lambdas and the
benchmark runner, so it must stay small. Validation errors carry a stable machine code so the
frontend can render a specific message instead of a stack trace.
"""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field

from pipelines.common.config import (
    IUPAC_DNA,
    MAX_HEADER_CHARS,
    MAX_INPUT_BYTES,
    MAX_SEQ_NT,
    MAX_SEQUENCES,
    MAX_TOTAL_NT,
    MIN_INPUT_NT,
)

_WHITESPACE = re.compile(r"\s+")
_SAFE_HEADER = re.compile(r"[^\x20-\x7e]+")

# Internal validation codes -> frozen API error codes (ARCHITECTURE §6.1).
_API_CODES = {
    "too_many_sequences": "TOO_MANY_SEQUENCES",
    "too_long": "SEQUENCE_TOO_LONG",
    "total_too_long": "TOTAL_TOO_LONG",
    "too_large": "BODY_TOO_LARGE",
}
_HTTP_STATUS = {
    "too_long": 413,
    "total_too_long": 413,
    "too_large": 413,
}


class FastaError(ValueError):
    """A validation failure with a stable internal code and a frozen API code."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message
        self.api_code = _API_CODES.get(code, "INVALID_FASTA")
        self.http_status = _HTTP_STATUS.get(code, 400)

    def as_dict(self) -> dict[str, str]:
        return {"error": self.api_code, "message": self.message}


@dataclass(frozen=True)
class FastaRecord:
    rid: str
    description: str
    sequence: str
    accession: str | None = None

    @property
    def length(self) -> int:
        return len(self.sequence)


@dataclass
class FastaStats:
    n_sequences: int
    total_nt: int
    max_nt: int
    gc_percent: float
    ambiguous_nt: int
    warnings: list[str] = field(default_factory=list)


def _clean_header(header: str) -> tuple[str, str]:
    header = _SAFE_HEADER.sub(" ", header).strip()
    if len(header) > MAX_HEADER_CHARS:
        header = header[:MAX_HEADER_CHARS].rstrip()
    if not header:
        return "input", ""
    parts = header.split(None, 1)
    rid = parts[0] if parts else "input"
    desc = parts[1] if len(parts) > 1 else ""
    return rid, desc


def parse_fasta(
    text: str,
    *,
    max_sequences: int = MAX_SEQUENCES,
    max_bytes: int | None = MAX_INPUT_BYTES,
    max_total_nt: int | None = MAX_TOTAL_NT,
) -> list[FastaRecord]:
    """Parse FASTA text into validated records.

    Accepts a full FASTA file or a bare nucleotide string (single record) because students
    routinely paste a raw sequence. Raises :class:`FastaError` on any contract violation.
    """

    if not isinstance(text, str):
        raise FastaError("invalid_type", "FASTA input must be text.")

    normalized = text.replace("\r\n", "\n").replace("\r", "\n").lstrip("\ufeff")
    if not normalized.strip():
        raise FastaError("empty", "No sequence found. Paste a FASTA record starting with '>'.")

    if max_bytes is not None and len(normalized.encode("utf-8")) > max_bytes:
        raise FastaError(
            "too_large",
            f"Input exceeds {max_bytes // 1024} KB. Submit at most "
            f"{max_sequences} sequences of {MAX_SEQ_NT:,} nt each "
            f"({max_total_nt:,} nt total).",
        )

    lines = normalized.split("\n")
    records: list[FastaRecord] = []
    seen_ids: dict[str, int] = {}
    current_header: str | None = None
    current_seq: list[str] = []
    saw_header = False

    def flush() -> None:
        nonlocal current_header, current_seq
        if current_header is None and not current_seq:
            return
        header = current_header or "input"
        sequence = _WHITESPACE.sub("", "".join(current_seq)).upper()
        if not sequence:
            raise FastaError("empty_record", f"Record '{header}' has a header but no sequence.")
        rid, desc = _clean_header(header)
        count = seen_ids.get(rid, 0)
        seen_ids[rid] = count + 1
        if count:
            rid = f"{rid}_{count + 1}"
        _validate_sequence(rid, sequence)
        records.append(FastaRecord(rid=rid, description=desc, sequence=sequence))
        current_header = None
        current_seq = []

    for raw in lines:
        line = raw.strip()
        if not line:
            continue
        if line.startswith(">"):
            saw_header = True
            flush()
            current_header = line[1:].strip()
            continue
        if line.startswith(";"):
            continue  # legacy FASTA comment
        current_seq.append(line)

    flush()

    if not records:
        raise FastaError("empty", "No sequence found. Paste a FASTA record starting with '>'.")
    if not saw_header and len(records) == 1:
        records[0] = FastaRecord(
            rid="input", description="pasted sequence", sequence=records[0].sequence
        )
    if len(records) > max_sequences:
        raise FastaError(
            "too_many_sequences",
            f"Found {len(records)} sequences; the limit is {max_sequences} per submission.",
        )
    total = sum(r.length for r in records)
    if max_total_nt is not None and total > max_total_nt:
        raise FastaError(
            "total_too_long",
            f"Submission is {total:,} nt in total; the limit is {max_total_nt:,} nt.",
        )
    return records


def _validate_sequence(rid: str, sequence: str) -> None:
    if len(sequence) < MIN_INPUT_NT:
        raise FastaError(
            "too_short",
            f"Record '{rid}' is {len(sequence)} nt; minimum is {MIN_INPUT_NT} nt.",
        )
    if len(sequence) > MAX_SEQ_NT:
        raise FastaError(
            "too_long",
            f"Record '{rid}' is {len(sequence):,} nt; the limit is {MAX_SEQ_NT:,} nt per record.",
        )
    bad = sorted({c for c in sequence if c not in IUPAC_DNA})
    if bad:
        shown = "".join(bad[:8])
        raise FastaError(
            "invalid_characters",
            f"Record '{rid}' contains non-nucleotide characters: {shown}. "
            "Only IUPAC DNA letters are accepted.",
        )


def fasta_stats(records: list[FastaRecord]) -> FastaStats:
    total = sum(r.length for r in records)
    max_nt = max((r.length for r in records), default=0)
    seq = "".join(r.sequence for r in records)
    gc = sum(1 for c in seq if c in "GC")
    canonical = sum(1 for c in seq if c in "ACGT")
    ambiguous = len(seq) - canonical
    warnings: list[str] = []
    if ambiguous:
        pct = 100.0 * ambiguous / max(len(seq), 1)
        warnings.append(
            f"{ambiguous:,} ambiguous nucleotide(s) ({pct:.1f}%) translate to X and force REVIEW "
            "when they fall inside an ORF."
        )
    if len(records) > 1:
        warnings.append(f"{len(records)} records submitted; each is screened independently.")
    return FastaStats(
        n_sequences=len(records),
        total_nt=total,
        max_nt=max_nt,
        gc_percent=round(100.0 * gc / max(canonical, 1), 1),
        ambiguous_nt=ambiguous,
        warnings=warnings,
    )


def to_fasta(records: list[FastaRecord], *, width: int = 70) -> str:
    out: list[str] = []
    for rec in records:
        header = rec.rid if not rec.description else f"{rec.rid} {rec.description}"
        out.append(f">{header}")
        for i in range(0, len(rec.sequence), width):
            out.append(rec.sequence[i : i + width])
    return "\n".join(out) + "\n"


def sha256_hex(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def hash_records(records: list[FastaRecord]) -> str:
    """Stable content hash: order-dependent, case-insensitive, sequence-only.

    Headers are deliberately excluded so renaming a record cannot create a second job (and a
    second pipeline invocation) for the same bases.
    """
    payload = "\n".join(r.sequence for r in records)
    return sha256_hex(payload)
