"""MMseqs2 DNA homology baseline with a deterministic edlib fallback.

The DNA/DNA search uses an ungapped prefilter (``--prefilter-mode 1``) because codon-recoded
sequences sit around 60–66% identity and are invisible to the default nucleotide k-mer prefilter.
That sensitivity choice is deliberate and measured in ``docs/DECISIONS.md``.
"""

from __future__ import annotations

import csv
import shutil
import subprocess
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path

from pipelines.common.config import (
    DATASET_DIR,
    HOMOLOGY_MAX_CANDIDATES,
    HOMOLOGY_TOP_N,
    KMER_K,
    MMSEQS_BIN,
    MODEL_DIR,
)

ROOT = Path(__file__).resolve().parents[2]
DB_DIR = MODEL_DIR / "homology_db"
MANIFEST = DATASET_DIR / "manifest.csv"


class HomologyError(RuntimeError):
    """Raised when the baseline cannot produce a result (fail closed upstream)."""


@dataclass
class Hit:
    hit_id: str
    label: str
    pct_id: float
    evalue: float
    aln_len: int


def load_manifest() -> dict[str, dict]:
    if not MANIFEST.exists():
        return {}
    with MANIFEST.open(encoding="utf-8") as fh:
        return {row["id"]: row for row in csv.DictReader(fh)}


def load_labels() -> dict[str, str]:
    return {rid: row["label"] for rid, row in load_manifest().items()}


def load_sequences() -> dict[str, str]:
    path = DATASET_DIR / "sequences.fasta"
    if not path.exists():
        return {}
    out: dict[str, str] = {}
    rid = None
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith(">"):
            rid = line[1:].split(None, 1)[0]
            out[rid] = ""
        elif line.strip() and rid:
            out[rid] += line.strip().upper()
    return out


def _mmseqs_available() -> bool:
    return bool(MMSEQS_BIN) and Path(MMSEQS_BIN).exists() and (DB_DIR / "target").exists()


def _run(args: list[str], *, timeout: float) -> None:
    try:
        proc = subprocess.run(  # noqa: S603 - argument list only, no shell
            args,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise HomologyError(f"MMseqs2 timed out after {timeout:.0f}s") from exc
    if proc.returncode != 0:
        raise HomologyError(f"MMseqs2 failed: {proc.stderr.strip()[:400]}")


def search_mmseqs(dna: str, *, timeout: float = 50.0) -> list[Hit]:
    labels = load_labels()
    work = Path(tempfile.mkdtemp(prefix="bharat-mm-", dir="/tmp"))
    try:
        query = work / "query.fasta"
        query.write_text(f">query\n{dna}\n", encoding="utf-8")
        qdb = work / "qdb"
        res = work / "res"
        tmp = work / "tmp"
        out = work / "hits.tsv"
        _run([MMSEQS_BIN, "createdb", "--dbtype", "2", str(query), str(qdb), "-v", "0"], timeout=20)
        _run(
            [
                MMSEQS_BIN,
                "search",
                str(qdb),
                str(DB_DIR / "target"),
                str(res),
                str(tmp),
                "--search-type",
                "3",
                "--prefilter-mode",
                "1",
                "-s",
                "9.5",
                "-e",
                "10",
                "--max-seqs",
                "100",
                "--threads",
                "2",
                "-v",
                "0",
            ],
            timeout=timeout,
        )
        _run(
            [
                MMSEQS_BIN,
                "convertalis",
                str(qdb),
                str(DB_DIR / "target"),
                str(res),
                str(out),
                "--format-output",
                "query,target,pident,evalue,alnlen",
                "-v",
                "0",
            ],
            timeout=20,
        )
        hits: list[Hit] = []
        if out.exists():
            for line in out.read_text(encoding="utf-8").splitlines():
                cells = line.split("\t")
                if len(cells) < 5:
                    continue
                _, target, pident, evalue, alnlen = cells[:5]
                try:
                    hits.append(
                        Hit(
                            hit_id=target,
                            label=labels.get(target, "unknown"),
                            pct_id=float(pident),
                            evalue=float(evalue),
                            aln_len=int(float(alnlen)),
                        )
                    )
                except ValueError:
                    continue
        hits.sort(key=lambda h: (-h.pct_id, h.evalue))
        return hits
    finally:
        shutil.rmtree(work, ignore_errors=True)


def _kmer_set(seq: str, k: int = KMER_K) -> set[str]:
    return {seq[i : i + k] for i in range(len(seq) - k + 1)}


def search_fallback(
    dna: str, *, exclude_ids: set[str] | None = None
) -> list[Hit]:
    """Deterministic k-mer candidate ranking + edlib identity. Used in CI and as a fallback."""
    import edlib

    refs = load_sequences()
    labels = load_labels()
    exclude = exclude_ids or set()
    refs = {rid: seq for rid, seq in refs.items() if rid not in exclude}
    if not refs:
        raise HomologyError("homology reference dataset is missing")
    dna = dna.upper()
    qkmers = _kmer_set(dna)
    if not qkmers:
        return []
    scored = []
    total_db = 0
    for rid, seq in refs.items():
        total_db += len(seq)
        shared = len(qkmers & _kmer_set(seq))
        if shared:
            scored.append((shared / len(qkmers), rid, seq))
    scored.sort(key=lambda item: (-item[0], item[1]))
    hits: list[Hit] = []
    for _containment, rid, seq in scored[:HOMOLOGY_MAX_CANDIDATES]:
        result = edlib.align(dna, seq, mode="NW", task="distance")
        distance = result["editDistance"]
        pct = max(0.0, 100.0 * (1.0 - distance / max(len(dna), 1)))
        evalue = (len(dna) * total_db / 1e6) * 10 ** (-(pct - 30.0) / 10.0)
        hits.append(
            Hit(
                hit_id=rid,
                label=labels.get(rid, "unknown"),
                pct_id=round(pct, 1),
                evalue=float(f"{evalue:.2e}"),
                aln_len=len(dna),
            )
        )
    hits.sort(key=lambda h: (-h.pct_id, h.evalue))
    return hits


def search(
    dna: str,
    *,
    top_n: int = HOMOLOGY_TOP_N,
    timeout: float = 50.0,
    exclude_ids: set[str] | None = None,
) -> dict:
    """Return the homology branch payload (ARCHITECTURE §7.3)."""
    started = time.perf_counter()
    engine = "mmseqs2"
    exclude = exclude_ids or set()
    manifest = load_manifest()
    if not manifest:
        # A missing reference manifest must fail closed, not silently label every hit "unknown".
        raise HomologyError("homology reference manifest is missing")
    try:
        if _mmseqs_available():
            hits = [h for h in search_mmseqs(dna, timeout=timeout) if h.hit_id not in exclude]
        else:
            engine = "kmer+edlib"
            hits = search_fallback(dna, exclude_ids=exclude)
    except HomologyError:
        raise
    except Exception as exc:
        raise HomologyError(str(exc)) from exc

    # max identity is computed over EVERY hit, never only the reported top 3.
    max_pct = max((h.pct_id for h in hits), default=0.0)
    toxin_hits = [h for h in hits if h.label in ("toxin", "recoded")]
    max_toxin_pct = max((h.pct_id for h in toxin_hits), default=0.0)
    hits = hits[:top_n]
    return {
        "status": "OK",
        "engine": engine,
        "evalueApprox": engine != "mmseqs2",
        "maxPctId": round(max_pct, 1),
        "maxToxinPctId": round(max_toxin_pct, 1),
        "topHits": [
            {
                "hitId": h.hit_id,
                "label": h.label,
                "pctId": h.pct_id,
                "evalue": h.evalue,
                "alnLen": h.aln_len,
                "accession": manifest.get(h.hit_id, {}).get("accession", ""),
                "organism": manifest.get(h.hit_id, {}).get("organism", ""),
            }
            for h in hits
        ],
        "ms": int((time.perf_counter() - started) * 1000),
    }
