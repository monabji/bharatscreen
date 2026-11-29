"""ESM-2 embeddings (offline training path, torch allowed here).

Runtime scoring never imports torch; see ``runtime.py`` for the ONNX int8 path.
"""

from __future__ import annotations

import csv
import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from pipelines.common.config import DATASET_DIR, ESM_MAX_RESIDUES, ESM_MODEL
from pipelines.orf.orf import find_orfs


@dataclass
class DatasetProtein:
    rid: str
    protein: str
    label: str
    family: str
    pdb_ids: list[str]
    go_terms: list[dict]


def load_sequences() -> dict[str, str]:
    out: dict[str, str] = {}
    rid = None
    for line in (DATASET_DIR / "sequences.fasta").read_text(encoding="utf-8").splitlines():
        if line.startswith(">"):
            rid = line[1:].split(None, 1)[0]
            out[rid] = ""
        elif line.strip() and rid:
            out[rid] += line.strip().upper()
    return out


def load_annotations() -> dict[str, dict]:
    path = DATASET_DIR / "annotations.jsonl"
    if not path.exists():
        return {}
    return {
        row["id"]: row
        for row in (json.loads(line) for line in path.read_text(encoding="utf-8").splitlines())
    }


def collect_proteins() -> list[DatasetProtein]:
    """One representative protein per record: the longest ORF."""
    sequences = load_sequences()
    annotations = load_annotations()
    by_id = {row["id"]: row for row in csv.DictReader((DATASET_DIR / "manifest.csv").open())}
    out: list[DatasetProtein] = []
    for rid, seq in sequences.items():
        orfs, _ = find_orfs(seq, max_orfs=5)
        if not orfs:
            continue
        meta = by_id.get(rid, {})
        ann = annotations.get(rid, {})
        out.append(
            DatasetProtein(
                rid=rid,
                protein=orfs[0].protein,
                label=meta.get("label", "negative"),
                family=meta.get("family", ""),
                pdb_ids=ann.get("pdb_ids", []),
                go_terms=ann.get("go_terms", []),
            )
        )
    return out


def embed_proteins(proteins: list[str], *, batch_size: int = 8, device: str | None = None) -> np.ndarray:
    """Mean-pooled, L2-normalised ESM-2 embeddings."""
    import torch
    from transformers import AutoModel, AutoTokenizer

    if device is None:
        device = "cuda" if torch.cuda.is_available() else "cpu"
    tokenizer = AutoTokenizer.from_pretrained(ESM_MODEL)
    model = AutoModel.from_pretrained(ESM_MODEL).to(device).eval()
    vectors: list[np.ndarray] = []
    for start in range(0, len(proteins), batch_size):
        batch = proteins[start : start + batch_size]
        encoded = tokenizer(
            batch,
            return_tensors="pt",
            padding=True,
            truncation=True,
            max_length=ESM_MAX_RESIDUES,
        ).to(device)
        with torch.no_grad():
            hidden = model(**encoded).last_hidden_state
        mask = encoded["attention_mask"].unsqueeze(-1).float()
        pooled = (hidden * mask).sum(dim=1) / mask.sum(dim=1).clamp(min=1.0)
        pooled = torch.nn.functional.normalize(pooled, dim=1)
        vectors.append(pooled.cpu().numpy().astype(np.float32))
    return np.concatenate(vectors, axis=0) if vectors else np.zeros((0, 480), dtype=np.float32)


def write_fasta(path: Path, proteins: list[str]) -> None:
    with path.open("w", encoding="utf-8") as fh:
        for i, protein in enumerate(proteins, start=1):
            fh.write(f">p{i}\n{protein}\n")
