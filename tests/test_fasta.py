"""Validation tests for FASTA intake.

These are the guardrails the API relies on; each case maps to a user-visible message.
"""

from __future__ import annotations

import pytest

from pipelines.common.config import MAX_SEQ_NT
from pipelines.common.fasta import (
    FastaError,
    fasta_stats,
    hash_records,
    parse_fasta,
    to_fasta,
)

GREEN_FLUORESCENT_PROTEIN_HINT = (
    "ATGGTGAGCAAGGGCGAGGAGCTGTTCACCGGGGTGGTGCCCATCCTGGTCGAGCTGGACGGCGACGTAAACGGCCACAAGTTCAGCGTGTCC"
    "GGCGAGGGCGAGGGCGATGCCACCTACGGCAAGCTGACCCTGAAGTTCATCTGCACCACCGGCAAGCTGCCCGTGCCCTGGCCCACCCTCGTG"
    "ACCACCCTGACCTACGGCGTGCAGTGCTTCAGCCGCTACCCCGACCACATGAAGCAGCACGACTTCTTCAAGTCCGCCATGCCCGAAGGCTAC"
    "GTCCAGGAGCGCACCATCTTCTTCAAGGACGACGGCAACTACAAGACCCGCGCCGAGGTGAAGTTCGAGGGCGACACCCTGGTGAACCGCATC"
    "GAGCTGAAGGGCATCGACTTCAAGGAGGACGGCAACATCCTGGGGCACAAGCTGGAGTACAACTACAACAGCCACAACGTCTATATCATGGCC"
    "GACAAGCAGAAGAACGGCATCAAGGTGAACTTCAAGATCCGCCACAACATCGAGGACGGCAGCGTGCAGCTCGCCGACCACTACCAGCAGAAC"
    "ACCCCCATCGGCGACGGCCCCGTGCTGCTGCCCGACAACCACTACCTGAGCACCCAGTCCGCCCTGAGCAAAGACCCCAACGAGAAGCGCGAT"
    "CACATGGTCCTGCTGGAGTTCGTGACCGCCGCCGGGATCACTCTCGGCATGGACGAGCTGTACAAGTAA"
)


def test_single_record():
    records = parse_fasta(f">gfp\n{GREEN_FLUORESCENT_PROTEIN_HINT}\n")
    assert len(records) == 1
    assert records[0].rid == "gfp"
    assert records[0].length == len(GREEN_FLUORESCENT_PROTEIN_HINT)


def test_multi_record_and_header_description():
    text = f">a first gene\n{GREEN_FLUORESCENT_PROTEIN_HINT}\n>b second\n{GREEN_FLUORESCENT_PROTEIN_HINT}\n"
    records = parse_fasta(text)
    assert [r.rid for r in records] == ["a", "b"]
    assert records[0].description == "first gene"


def test_bare_sequence_without_header():
    records = parse_fasta(GREEN_FLUORESCENT_PROTEIN_HINT)
    assert len(records) == 1
    assert records[0].rid == "input"


def test_multiline_sequence_and_lowercase():
    text = ">gfp\n" + "\n".join(
        GREEN_FLUORESCENT_PROTEIN_HINT[i : i + 60]
        for i in range(0, len(GREEN_FLUORESCENT_PROTEIN_HINT), 60)
    )
    records = parse_fasta(text.lower().replace(">gfp", ">gfp"))
    assert records[0].sequence == GREEN_FLUORESCENT_PROTEIN_HINT


def test_empty_input_rejected():
    with pytest.raises(FastaError) as exc:
        parse_fasta("   \n\n")
    assert exc.value.code == "empty"


def test_header_without_sequence_rejected():
    with pytest.raises(FastaError) as exc:
        parse_fasta(">only-header\n")
    assert exc.value.code == "empty_record"


def test_invalid_characters_rejected():
    # Y is a legitimate IUPAC ambiguity code; X and Z are not nucleotides.
    with pytest.raises(FastaError) as exc:
        parse_fasta(">bad\nACGTACGTACGTACGTACGTXYZACGTACGTACGTACGT\n")
    assert exc.value.code == "invalid_characters"
    assert "XZ" in exc.value.message


def test_gaps_rejected():
    with pytest.raises(FastaError) as exc:
        parse_fasta(">gap\n" + "ACGT" * 10 + "----" + "ACGT" * 5 + "\n")
    assert exc.value.code == "invalid_characters"


def test_too_short_rejected():
    with pytest.raises(FastaError) as exc:
        parse_fasta(">s\nACGTACGTACGTACGTACGT\n")
    assert exc.value.code == "too_short"


def test_too_long_rejected():
    seq = "ACGT" * (MAX_SEQ_NT // 4 + 1)
    with pytest.raises(FastaError) as exc:
        parse_fasta(f">long\n{seq}\n")
    assert exc.value.code == "too_long"


def test_too_many_sequences_rejected():
    body = "".join(f">s{i}\n{'ACGT' * 10}\n" for i in range(21))
    with pytest.raises(FastaError) as exc:
        parse_fasta(body)
    assert exc.value.code == "too_many_sequences"


def test_duplicate_ids_are_suffixed():
    body = f">x\n{'ACGT' * 10}\n>x\n{'ACGT' * 12}\n"
    records = parse_fasta(body)
    assert [r.rid for r in records] == ["x", "x_2"]


def test_ambiguous_iupac_accepted_and_counted():
    seq = "ACGTNRYSWKMBDHV" * 4
    records = parse_fasta(f">iupac\n{seq}\n")
    stats = fasta_stats(records)
    assert records[0].sequence == seq
    assert stats.ambiguous_nt == seq.count("N") + seq.count("R") + seq.count("Y") + seq.count("S") + seq.count("W") + seq.count("K") + seq.count("M") + seq.count("B") + seq.count("D") + seq.count("H") + seq.count("V")


def test_gc_percent():
    records = parse_fasta(">gc\n" + "GC" * 20 + "\n")
    assert fasta_stats(records).gc_percent == 100.0


def test_bom_and_crlf():
    text = "\ufeff>gfp\r\n" + GREEN_FLUORESCENT_PROTEIN_HINT + "\r\n"
    records = parse_fasta(text)
    assert records[0].rid == "gfp"


def test_hash_is_stable_and_sequence_only():
    a = parse_fasta(f">gfp desc one\n{GREEN_FLUORESCENT_PROTEIN_HINT}\n")
    b = parse_fasta(f">gfp desc two\n{GREEN_FLUORESCENT_PROTEIN_HINT.lower()}\n")
    assert hash_records(a) == hash_records(b)


def test_roundtrip_to_fasta():
    records = parse_fasta(f">gfp\n{GREEN_FLUORESCENT_PROTEIN_HINT}\n")
    again = parse_fasta(to_fasta(records))
    assert again[0].sequence == records[0].sequence


def test_control_characters_stripped_from_header():
    records = parse_fasta(">gfp\x00\x07 desc\n" + GREEN_FLUORESCENT_PROTEIN_HINT + "\n")
    assert records[0].rid == "gfp"


def test_not_text_rejected():
    with pytest.raises(FastaError) as exc:
        parse_fasta(None)  # type: ignore[arg-type]
    assert exc.value.code == "invalid_type"
