"""GO kNN index and curated danger weights.

Only GO IDs present in the dataset annotations can ever be emitted. The danger map is a fixed
curated table; it never invents a term and never asks a model to explain biology.
"""

from __future__ import annotations

import json
from collections import defaultdict

import numpy as np

from pipelines.common.config import GO_K, GO_MIN_SIMILARITY, GO_TOP_N

# Curated danger weights, keyed by real GO IDs. Only terms present in the annotation set are kept.
DANGER_WEIGHTS: dict[str, float] = {
    "GO:0090729": 0.95,  # toxin activity
    "GO:0009405": 0.90,  # pathogenesis
    "GO:0019835": 0.85,  # cytolysis
    "GO:0044179": 0.85,  # hemolysis in another organism
    "GO:0004623": 0.80,  # phospholipase A2 activity
    "GO:0004620": 0.70,  # phospholipase activity
    "GO:0050482": 0.60,  # arachidonate secretion (PLA2-linked inflammatory signal)
    "GO:0016042": 0.45,  # lipid catabolic process
    "GO:0006644": 0.35,  # phospholipid metabolic process
    "GO:0006508": 0.15,  # proteolysis
}


def build_go_index(
    ids: list[str], vectors: np.ndarray, terms_by_id: dict[str, list[dict]]
) -> dict:
    index_ids: list[str] = []
    rows: list[np.ndarray] = []
    terms: dict[str, list[dict]] = {}
    for rid, vector in zip(ids, vectors, strict=True):
        row_terms = terms_by_id.get(rid, [])
        if not row_terms:
            continue
        index_ids.append(rid)
        rows.append(vector)
        terms[rid] = row_terms
    return {
        "ids": index_ids,
        "vectors": np.vstack(rows).astype(np.float32) if rows else np.zeros((0, vectors.shape[1])),
        "terms": terms,
    }


def predict_go(
    embedding: np.ndarray,
    index: dict,
    *,
    k: int = GO_K,
    top_n: int = GO_TOP_N,
    min_similarity: float = GO_MIN_SIMILARITY,
) -> tuple[list[dict], float, dict | None]:
    """Return (top GO terms, danger weight, danger term) for one L2-normalised embedding."""
    vectors = index["vectors"]
    if vectors.shape[0] == 0:
        return [], 0.0, None
    sims = vectors @ embedding.reshape(-1)
    order = np.argsort(-sims)[:k]
    votes: dict[str, float] = defaultdict(float)
    names: dict[str, tuple[str, str]] = {}
    weight_total = 0.0
    for idx in order:
        sim = float(sims[idx])
        if sim < min_similarity:
            continue
        rid = index["ids"][int(idx)]
        weight_total += sim
        for term in index["terms"].get(rid, []):
            votes[term["id"]] += sim
            names[term["id"]] = (term.get("name", ""), term.get("aspect", "F"))
    if not votes or weight_total <= 0:
        return [], 0.0, None
    scored = sorted(
        (
            {
                "id": go_id,
                "name": names[go_id][0],
                "aspect": names[go_id][1],
                "score": round(vote / weight_total, 3),
            }
            for go_id, vote in votes.items()
        ),
        key=lambda term: (-term["score"], term["id"]),
    )[:top_n]
    danger_term = max(scored, key=lambda term: DANGER_WEIGHTS.get(term["id"], 0.0), default=None)
    danger = DANGER_WEIGHTS.get(danger_term["id"], 0.0) if danger_term else 0.0
    # The danger weight follows the strongest dangerous term, not a model output.
    return scored, float(danger), (
        {**danger_term, "weight": float(danger)} if danger_term and danger > 0 else None
    )


def write_go_artifacts(index: dict, model_dir) -> None:
    model_dir.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        model_dir / "go_index.npz",
        ids=np.array(index["ids"]),
        vectors=index["vectors"],
    )
    (model_dir / "go_terms.json").write_text(json.dumps(index["terms"], indent=1), encoding="utf-8")
    present = sorted(
        {term["id"] for terms in index["terms"].values() for term in terms}
    )
    weights = {go_id: DANGER_WEIGHTS[go_id] for go_id in present if go_id in DANGER_WEIGHTS}
    (model_dir / "go_weights.json").write_text(json.dumps(weights, indent=2), encoding="utf-8")


def load_go_index(model_dir) -> dict:
    payload = np.load(model_dir / "go_index.npz", allow_pickle=False)
    terms = json.loads((model_dir / "go_terms.json").read_text(encoding="utf-8"))
    return {"ids": payload["ids"].tolist(), "vectors": payload["vectors"], "terms": terms}
