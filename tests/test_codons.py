"""Codon table, translation and recoding tests (the adversarial set depends on these)."""

from __future__ import annotations

from pipelines.dataset.codons import (
    CODON_TABLE,
    identity,
    recode,
    strip_terminal_stop,
    translate,
)

GFP_CDS = (
    "ATGGTGAGCAAGGGCGAGGAGCTGTTCACCGGGGTGGTGCCCATCCTGGTCGAGCTGGACGGCGACGTAAACGGCCACAAGTTCAGCGTGTCC"
    "GGCGAGGGCGAGGGCGATGCCACCTACGGCAAGCTGACCCTGAAGTTCATCTGCACCACCGGCAAGCTGCCCGTGCCCTGGCCCACCCTCGTG"
    "ACCACCCTGACCTACGGCGTGCAGTGCTTCAGCCGCTACCCCGACCACATGAAGCAGCACGACTTCTTCAAGTCCGCCATGCCCGAAGGCTAC"
    "GTCCAGGAGCGCACCATCTTCTTCAAGGACGACGGCAACTACAAGACCCGCGCCGAGGTGAAGTTCGAGGGCGACACCCTGGTGAACCGCATC"
    "GAGCTGAAGGGCATCGACTTCAAGGAGGACGGCAACATCCTGGGGCACAAGCTGGAGTACAACTACAACAGCCACAACGTCTATATCATGGCC"
    "GACAAGCAGAAGAACGGCATCAAGGTGAACTTCAAGATCCGCCACAACATCGAGGACGGCAGCGTGCAGCTCGCCGACCACTACCAGCAGAAC"
    "ACCCCCATCGGCGACGGCCCCGTGCTGCTGCCCGACAACCACTACCTGAGCACCCAGTCCGCCCTGAGCAAAGACCCCAACGAGAAGCGCGAT"
    "CACATGGTCCTGCTGGAGTTCGTGACCGCCGCCGGGATCACTCTCGGCATGGACGAGCTGTACAAGTAA"
)


def test_codon_table_has_64_codons():
    assert len(CODON_TABLE) == 64
    assert CODON_TABLE["ATG"] == "M"
    assert CODON_TABLE["TAA"] == "*"
    assert CODON_TABLE["TGA"] == "*"
    assert CODON_TABLE["TAG"] == "*"


def test_translate_gfp_starts_with_mv_and_ends_with_stop():
    protein = translate(GFP_CDS)
    assert protein.startswith("MVSKGEELFTGVVPILVELDGDVNGHKFSVSGEGEGDATYGKLTLKFICTTGKLPVPWPTLV")
    assert protein.endswith("*")
    assert len(strip_terminal_stop(protein)) == len(GFP_CDS) // 3 - 1


def test_translate_stops_on_stop_codon():
    assert translate("ATGAAATAA", stop_at_stop=True) == "MK"


def test_recode_preserves_protein():
    recoded = recode(GFP_CDS, seed=1234)
    assert len(recoded) == len(GFP_CDS)
    assert translate(recoded) == translate(GFP_CDS)


def test_recode_drops_dna_identity_below_70_percent():
    recoded = recode(GFP_CDS, seed=99)
    assert identity(recoded, GFP_CDS) < 70.0


def test_recode_is_deterministic_per_seed():
    assert recode(GFP_CDS, seed=7) == recode(GFP_CDS, seed=7)
    assert recode(GFP_CDS, seed=7) != recode(GFP_CDS, seed=8)


def test_identity_of_identical_sequences_is_100():
    assert identity(GFP_CDS, GFP_CDS) == 100.0


def test_translate_unknown_codon_is_x():
    assert translate("ATGNNN") == "MX"


def test_recode_preserves_stop_codon():
    assert recode("ATGAAATAA", seed=1).endswith("TAA")
