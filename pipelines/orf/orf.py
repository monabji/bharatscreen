"""Pure-Python six-frame ORF detection (no Biopython)."""

from __future__ import annotations

import hashlib
from dataclasses import dataclass

from pipelines.common.config import MAX_ORFS, MIN_ORF_NT, START_CODON, STOP_CODONS
from pipelines.dataset.codons import translate

_COMPLEMENT = str.maketrans(
    "ACGTUNRYSWKMBDHVacgtunryswkmbdhv",
    "TGCAANYRSWMKVHDBtgcaanyrswmkvhdb",
)


def reverse_complement(seq: str) -> str:
    return seq.translate(_COMPLEMENT)[::-1]


@dataclass
class Orf:
    id: str
    start: int
    end: int
    frame: int
    strand: str
    length_nt: int
    length_aa: int
    protein: str
    protein_sha256: str
    has_stop: bool

    def as_dict(self) -> dict:
        return {
            "id": self.id,
            "start": self.start,
            "end": self.end,
            "frame": self.frame,
            "strand": self.strand,
            "lengthNt": self.length_nt,
            "lengthAa": self.length_aa,
            "proteinSha256": self.protein_sha256,
        }


def _frame_orfs(seq: str, offset: int, *, strand: str, frame: int) -> list[Orf]:
    """All ATG->STOP spans in one frame, as forward-strand coordinates."""
    length = len(seq)
    out: list[Orf] = []
    # Precompute in-frame codon positions so nested ATGs and stops are O(n).
    starts: list[int] = []
    i = offset
    while i + 3 <= length:
        codon = seq[i : i + 3]
        if codon == START_CODON:
            starts.append(i)
        elif codon in STOP_CODONS:
            for start in starts:
                _emit(out, seq, start, i + 3, strand, frame, length)
            starts = []
        i += 3
    for start in starts:  # ran off the end: truncated ORF
        _emit(out, seq, start, length - ((length - start) % 3), strand, frame, length, has_stop=False)
    return out


def _emit(
    out: list[Orf],
    seq: str,
    start: int,
    end: int,
    strand: str,
    frame: int,
    seq_len: int,
    *,
    has_stop: bool = True,
) -> None:
    if end - start < MIN_ORF_NT:
        return
    coding = seq[start:end]
    if has_stop:
        coding = coding[:-3]
    protein = translate(coding)
    if "X" in protein and not any(c in "ACGT" for c in coding[:3]):
        return
    if strand == "+":
        f_start, f_end = start, end
    else:
        f_start, f_end = seq_len - end, seq_len - start
    out.append(
        Orf(
            id="",
            start=f_start,
            end=f_end,
            frame=frame,
            strand=strand,
            length_nt=end - start,
            length_aa=len(protein),
            protein=protein,
            protein_sha256=hashlib.sha256(protein.encode()).hexdigest(),
            has_stop=has_stop,
        )
    )


def find_orfs(seq: str, *, max_orfs: int = MAX_ORFS) -> tuple[list[Orf], bool]:
    """Return (orfs, truncated).

    ``truncated`` is True when more than ``max_orfs`` valid ORFs exist, which forces REVIEW.
    """
    seq = seq.upper().replace("U", "T")
    found: list[Orf] = []
    for offset in range(3):
        found.extend(_frame_orfs(seq, offset, strand="+", frame=offset + 1))
    rc = reverse_complement(seq)
    for offset in range(3):
        found.extend(_frame_orfs(rc, offset, strand="-", frame=offset + 4))

    # Keep the longest ORF per overlapping locus, on each strand.
    found.sort(key=lambda o: (o.strand, o.start, -o.length_nt))
    kept: list[Orf] = []
    for orf in found:
        if kept and kept[-1].strand == orf.strand and orf.start < kept[-1].end:
            if orf.length_nt > kept[-1].length_nt:
                kept[-1] = orf
            continue
        kept.append(orf)

    kept.sort(key=lambda o: (-o.length_nt, o.strand, o.start))
    truncated = len(kept) > max_orfs
    kept = kept[:max_orfs]
    for index, orf in enumerate(kept, start=1):
        orf.id = f"orf{index}"
    return kept, truncated
