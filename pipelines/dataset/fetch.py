"""Cached UniProt and NCBI clients for dataset assembly.

Network access happens only here, only for hard-coded queries/accessions, and everything is
cached on disk so ``make dataset`` is reproducible after the first run.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import time
from pathlib import Path

import requests

from pipelines.common.config import ROOT

CACHE = ROOT / "datasets" / "cache"
UNIPROT = "https://rest.uniprot.org/uniprotkb"
NCBI = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils"
EMAIL = os.environ.get("NCBI_EMAIL", "bharatscreen@example.org")
API_KEY = os.environ.get("NCBI_API_KEY", "").strip()

UNIPROT_FIELDS = ",".join(
    [
        "accession",
        "id",
        "gene_primary",
        "protein_name",
        "organism_name",
        "organism_id",
        "length",
        "sequence",
        "xref_refseq",
        "xref_pdb",
        "go_id",
        "go_f",
        "go_p",
        "go_c",
        "keyword",
        "lineage",
    ]
)

_session = requests.Session()
_adapter = requests.adapters.HTTPAdapter(
    pool_connections=4, pool_maxsize=4, max_retries=requests.adapters.Retry(
        total=4, backoff_factor=1.2, status_forcelist=(429, 500, 502, 503, 504)
    )
)
_session.mount("https://", _adapter)


def _cache_path(kind: str, key: str, suffix: str) -> Path:
    path = CACHE / kind / f"{hashlib.sha1(key.encode()).hexdigest()[:20]}{suffix}"
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def _get(url: str, *, params: dict | None = None, data: dict | None = None) -> requests.Response:
    resp = _session.get(url, params=params, data=data, timeout=90)
    resp.raise_for_status()
    return resp


def uniprot_tsv(query: str) -> list[dict[str, str]]:
    """Run a UniProt stream query and cache the TSV. Returns one dict per row."""
    cached = _cache_path("uniprot", query + "|" + UNIPROT_FIELDS, ".tsv")
    if cached.exists():
        text = cached.read_text(encoding="utf-8")
    else:
        resp = _get(
            f"{UNIPROT}/stream",
            params={"format": "tsv", "query": query, "fields": UNIPROT_FIELDS},
        )
        text = resp.text
        cached.write_text(text, encoding="utf-8")
    lines = text.rstrip("\n").split("\n")
    if len(lines) < 2:
        return []
    keys = UNIPROT_FIELDS.split(",")
    rows = []
    for line in lines[1:]:
        cells = line.split("\t")
        if len(cells) != len(keys):
            continue
        rows.append(dict(zip(keys, cells, strict=True)))
    return rows


def uniprot_entries(accessions: list[str]) -> list[dict[str, str]]:
    """Fetch entries by accession in chunks so the query URL stays within UniProt limits."""
    out: list[dict[str, str]] = []
    for i in range(0, len(accessions), 40):
        chunk = accessions[i : i + 40]
        query = " OR ".join(f"(accession:{a})" for a in chunk)
        out.extend(uniprot_tsv(query))
    return out


def uniprot_features(accession: str) -> list[dict]:
    """Cached JSON features for one entry (used to slice polyprotein chains)."""
    cached = _cache_path("features", accession, ".json")
    if cached.exists():
        payload = json.loads(cached.read_text(encoding="utf-8"))
    else:
        resp = _get(f"{UNIPROT}/{accession}.json")
        payload = resp.json()
        cached.write_text(resp.text, encoding="utf-8")
    return payload.get("features", [])


def _ncbi_throttle() -> None:
    now = time.time()
    interval = 0.11 if API_KEY else 0.35
    wait = interval - (now - _ncbi_throttle.last)
    if wait > 0:
        time.sleep(wait)
    _ncbi_throttle.last = time.time()


_ncbi_throttle.last = 0.0


def _ncbi_params() -> dict[str, str]:
    params = {"tool": "bharatscreen", "email": EMAIL}
    if API_KEY:
        params["api_key"] = API_KEY
    return params


def ncbi_cds(protein_ids: list[str]) -> dict[str, str]:
    """Fetch coding sequences for RefSeq protein accessions.

    NCBI's ``rettype=fasta_cds_na`` returns the nucleotide CDS for each protein record, which is
    exactly the public sequence we want — no back-translation, no fabrication.
    """
    out: dict[str, str] = {}
    pending: list[str] = []
    for pid in protein_ids:
        cached = _cache_path("cds", pid, ".txt")
        if cached.exists():
            seq = _read_fasta(cached.read_text(encoding="utf-8"))
            if seq:
                out[pid] = seq
        else:
            pending.append(pid)

    for i in range(0, len(pending), 40):
        chunk = pending[i : i + 40]
        _ncbi_throttle()
        params = _ncbi_params() | {
            "db": "protein",
            "id": ",".join(chunk),
            "rettype": "fasta_cds_na",
            "retmode": "text",
        }
        resp = _get(f"{NCBI}/efetch.fcgi", params=params)
        text = resp.text
        for header, seq in _iter_fasta(text):
            m = re.search(r"\[protein_id=([^\]]+)\]", header)
            pid = m.group(1) if m else None
            if pid is None and len(chunk) == 1:
                pid = chunk[0]
            if pid:
                out[pid] = seq
                _cache_path("cds", pid, ".txt").write_text(
                    f">{pid}\n{seq}\n", encoding="utf-8"
                )
    return out


def ncbi_nuccore(accession: str) -> tuple[str, str]:
    cached = _cache_path("nuccore", accession, ".txt")
    if cached.exists():
        text = cached.read_text(encoding="utf-8")
    else:
        _ncbi_throttle()
        params = _ncbi_params() | {
            "db": "nuccore",
            "id": accession,
            "rettype": "fasta",
            "retmode": "text",
        }
        text = _get(f"{NCBI}/efetch.fcgi", params=params).text
        cached.write_text(text, encoding="utf-8")
    items = list(_iter_fasta(text))
    if not items:
        return "", ""
    return items[0]


def _iter_fasta(text: str):
    header, chunks = "", []
    for line in text.splitlines():
        if line.startswith(">"):
            if header:
                yield header, "".join(chunks).upper()
            header, chunks = line[1:].strip(), []
        elif line.strip() and header:
            chunks.append(line.strip())
    if header:
        yield header, "".join(chunks).upper()


def _read_fasta(text: str) -> str:
    items = list(_iter_fasta(text))
    return items[0][1] if items else ""
