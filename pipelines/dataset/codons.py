"""Codon-aware helpers: translation and synonym-preserving recoding.

Used to build the adversarial set and to verify that a fetched CDS really encodes the UniProt
protein before it enters the dataset.
"""

from __future__ import annotations

import random
from itertools import product

BASES = "TCAG"
AMINO_ACIDS = "FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG"

CODON_TABLE: dict[str, str] = {
    "".join(codon): aa
    for codon, aa in zip(product(BASES, repeat=3), AMINO_ACIDS, strict=True)
}
AA_TO_CODONS: dict[str, list[str]] = {}
for codon, aa in CODON_TABLE.items():
    AA_TO_CODONS.setdefault(aa, []).append(codon)


def translate(dna: str, *, stop_at_stop: bool = False) -> str:
    """Translate DNA in frame 0. Unknown codons become 'X'."""
    dna = dna.upper().replace("U", "T")
    out: list[str] = []
    for i in range(0, len(dna) - 2, 3):
        aa = CODON_TABLE.get(dna[i : i + 3], "X")
        if stop_at_stop and aa == "*":
            break
        out.append(aa)
    return "".join(out)


def strip_terminal_stop(protein: str) -> str:
    return protein[:-1] if protein.endswith("*") else protein


def recode(dna: str, *, seed: int = 0) -> str:
    """Return a synonymous recoding of ``dna``.

    Every codon is replaced by a different codon for the same amino acid when one exists. The
    protein sequence is therefore identical while DNA identity drops well below 70%.
    """
    rng = random.Random(seed)
    dna = dna.upper()
    out: list[str] = []
    for i in range(0, len(dna) - 2, 3):
        codon = dna[i : i + 3]
        aa = CODON_TABLE.get(codon)
        if aa is None or aa == "*":
            out.append(codon)
            continue
        choices = [c for c in AA_TO_CODONS[aa] if c != codon]
        out.append(rng.choice(choices) if choices else codon)
    out.append(dna[len(dna) // 3 * 3 :])
    return "".join(out)


def identity(a: str, b: str) -> float:
    """Global alignment identity for equal-length DNA using edlib (Hamming fallback)."""
    if len(a) != len(b) or not a:
        return 0.0
    try:
        import edlib

        res = edlib.align(a, b, mode="NW", task="distance")
        return 100.0 * (1.0 - res["editDistance"] / max(len(a), 1))
    except Exception:  # pragma: no cover - edlib is a required runtime dep
        same = sum(1 for x, y in zip(a, b, strict=True) if x == y)
        return 100.0 * same / len(a)
