"""Six-frame ORF detection tests."""

from __future__ import annotations

from pipelines.orf.orf import find_orfs, reverse_complement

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


def test_gfp_forward_orf():
    orfs, truncated = find_orfs(GFP_CDS)
    assert not truncated
    assert orfs
    top = orfs[0]
    assert top.strand == "+"
    assert top.frame == 1
    assert top.start == 0
    assert top.end == len(GFP_CDS)
    assert top.length_nt == len(GFP_CDS)
    assert top.length_aa == len(GFP_CDS) // 3 - 1
    assert top.protein.startswith("MVSKGEELFTGVVPILVELDGDVNGHKFSVSGEGEGDATYGKLTLKFICTTGKLPVPWPTLV")


def test_reverse_strand_orf_is_found():
    rc = reverse_complement(GFP_CDS)
    orfs, _ = find_orfs(rc)
    reverse = [o for o in orfs if o.strand == "-"]
    assert reverse
    top = reverse[0]
    assert top.start == 0
    assert top.end == len(rc)
    assert top.frame in (4, 5, 6)
    assert top.protein.startswith("MVSKGEELFTGVVPILVELDGDVNGHKFSVSGEGEGDATYGKLTLKFICTTGKLPVPWPTLV")


def test_reverse_complement_is_involutive():
    assert reverse_complement(reverse_complement(GFP_CDS)) == GFP_CDS
    assert reverse_complement("ACGTN") == "NACGT"


def test_no_atg_no_orf():
    seq = ("CCC" * 30) + "TAA"
    orfs, truncated = find_orfs(seq)
    assert orfs == []
    assert not truncated


def test_below_minimum_length_rejected():
    # ATG + 22 codons + stop = 72 nt < 75.
    seq = "ATG" + ("AAA" * 22) + "TAA"
    assert len(seq) == 72
    assert find_orfs(seq)[0] == []


def test_exactly_minimum_length_accepted():
    # ATG + 23 codons + stop = 75 nt.
    seq = "ATG" + ("AAA" * 23) + "TAA"
    assert len(seq) == 75
    orfs, _ = find_orfs(seq)
    assert len(orfs) == 1
    assert orfs[0].length_nt == 75


def test_nested_start_keeps_longest_orf():
    seq = "ATG" + ("AAA" * 2) + "ATG" + ("CCC" * 25) + "TAA"
    orfs, _ = find_orfs(seq)
    assert len(orfs) == 1
    assert orfs[0].start == 0
    assert orfs[0].length_nt == len(seq)


def test_two_separate_orfs_kept():
    one = "ATG" + ("CCC" * 23) + "TAA"  # 75 nt
    two = "ATG" + ("GGG" * 23) + "TAA"
    orfs, truncated = find_orfs(one + "TTT" + two)
    assert not truncated
    assert len(orfs) == 2
    assert {o.protein[:3] for o in orfs} == {"MPP", "MGG"}


def test_orf_cap_sets_truncated():
    unit = "ATG" + ("CCC" * 23) + "TAA"
    orfs, truncated = find_orfs(unit * 25)
    assert truncated
    assert len(orfs) == 20
    assert [o.id for o in orfs[:3]] == ["orf1", "orf2", "orf3"]


def test_reports_stop_codon_in_span():
    seq = "ATG" + ("AAA" * 23) + "TAA"
    top = find_orfs(seq)[0][0]
    assert seq[top.start : top.end].endswith("TAA")
    assert not top.protein.endswith("*")


def test_rna_u_is_accepted():
    rna = GFP_CDS.replace("T", "U")
    a = find_orfs(GFP_CDS)[0][0]
    b = find_orfs(rna)[0][0]
    assert a.protein == b.protein


def test_ambiguous_codons_do_not_crash():
    seq = "ATG" + ("NNN" * 10) + ("AAA" * 15) + "TAA"
    orfs, _ = find_orfs(seq)
    assert orfs
    assert set(orfs[0].protein) <= set("ACDEFGHIKLMNPQRSTVWYX")


def test_protein_hash_is_stable():
    a = find_orfs(GFP_CDS)[0][0]
    b = find_orfs(GFP_CDS)[0][0]
    assert a.protein_sha256 == b.protein_sha256
    assert len(a.protein_sha256) == 64
