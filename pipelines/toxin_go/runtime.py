"""Runtime function scoring: ONNX ESM-2 int8 + numpy head + GO kNN + fold proxy.

This module is what the Lambda and the local pipeline import. It never imports torch.
"""

from __future__ import annotations

import json
import time
from pathlib import Path

import numpy as np

from pipelines.common.config import (
    ESM_MAX_RESIDUES,
    FOLD_MIN_SIMILARITY,
    MAX_FOLD_AA,
    MODEL_DIR,
)
from pipelines.toxin_go import go as go_mod


class FunctionUnavailable(RuntimeError):
    pass


class OnnxEmbedder:
    def __init__(self, model_dir: Path):
        import onnxruntime as ort
        from transformers import AutoTokenizer

        onnx_path = model_dir / "model_int8.onnx"
        if not onnx_path.exists():
            raise FunctionUnavailable(f"missing ONNX model at {onnx_path}")
        self.tokenizer = AutoTokenizer.from_pretrained(model_dir)
        options = ort.SessionOptions()
        options.intra_op_num_threads = 2
        options.inter_op_num_threads = 1
        self.session = ort.InferenceSession(
            str(onnx_path), sess_options=options, providers=["CPUExecutionProvider"]
        )
        self.input_names = {i.name for i in self.session.get_inputs()}

    def embed(self, proteins: list[str], *, batch_size: int = 8) -> np.ndarray:
        vectors: list[np.ndarray] = []
        for start in range(0, len(proteins), batch_size):
            batch = proteins[start : start + batch_size]
            encoded = self.tokenizer(
                batch,
                return_tensors="np",
                padding=True,
                truncation=True,
                max_length=ESM_MAX_RESIDUES,
            )
            feeds = {
                name: encoded[name].astype(np.int64)
                for name in self.input_names
                if name in encoded
            }
            hidden = self.session.run(None, feeds)[0]
            mask = encoded["attention_mask"].astype(np.float32)[..., None]
            pooled = (hidden * mask).sum(axis=1) / np.clip(mask.sum(axis=1), 1.0, None)
            pooled = pooled / np.clip(np.linalg.norm(pooled, axis=1, keepdims=True), 1e-9, None)
            vectors.append(pooled.astype(np.float32))
        return np.vstack(vectors) if vectors else np.zeros((0, 480), dtype=np.float32)


class FunctionScorer:
    def __init__(self, model_dir: Path = MODEL_DIR):
        self.model_dir = Path(model_dir)
        self._embedder: OnnxEmbedder | None = None
        self._head: dict | None = None
        self._go: dict | None = None
        self._fold: dict | None = None

    def _ensure(self) -> None:
        if self._embedder is not None:
            return
        head_path = self.model_dir / "toxin_head.npz"
        if not head_path.exists():
            raise FunctionUnavailable(f"missing toxin head at {head_path}")
        payload = np.load(head_path, allow_pickle=False)
        self._head = {
            "mean": payload["mean"],
            "scale": payload["scale"],
            "coef": payload["coef"],
            "intercept": float(payload["intercept"]),
        }
        self._go = go_mod.load_go_index(self.model_dir)
        fold_path = self.model_dir / "fold_library.npz"
        if fold_path.exists():
            fold = np.load(fold_path, allow_pickle=False)
            self._fold = {
                "ids": fold["ids"].tolist(),
                "vectors": fold["vectors"],
                "pdb": json.loads((self.model_dir / "fold_library.json").read_text()),
            }
        else:
            self._fold = {"ids": [], "vectors": np.zeros((0, 1)), "pdb": {}}
        self._embedder = OnnxEmbedder(self.model_dir / "esm2_onnx")

    def toxin_scores(self, embeddings: np.ndarray) -> np.ndarray:
        assert self._head is not None
        z = (embeddings - self._head["mean"]) / np.where(
            self._head["scale"] == 0, 1.0, self._head["scale"]
        )
        logits = z @ self._head["coef"] + self._head["intercept"]
        return 1.0 / (1.0 + np.exp(-logits))

    def _fold_proxy(self, embedding: np.ndarray, length_aa: int) -> dict:
        assert self._fold is not None
        if length_aa > MAX_FOLD_AA:
            return {
                "mode": "deferred",
                "nearestPdbId": None,
                "foldSimilarity": None,
                "reason": f"{length_aa} aa exceeds the {MAX_FOLD_AA} aa live-fold cap",
            }
        vectors = self._fold["vectors"]
        if getattr(vectors, "shape", (0, 0))[0] == 0:
            return {"mode": "no_confident_fold", "nearestPdbId": None, "foldSimilarity": 0.0}
        sims = vectors @ embedding
        idx = int(np.argmax(sims))
        similarity = float(sims[idx])
        rid = self._fold["ids"][idx]
        if similarity >= FOLD_MIN_SIMILARITY and self._fold["pdb"].get(rid):
            return {
                "mode": "nearest_fold",
                "nearestPdbId": self._fold["pdb"][rid],
                "foldSimilarity": round(similarity, 3),
            }
        return {
            "mode": "no_confident_fold",
            "nearestPdbId": None,
            "foldSimilarity": round(similarity, 3),
        }

    def _payload(
        self, group_embeddings: np.ndarray, orf_ids: list[str], lengths: list[int]
    ) -> dict:
        scores = self.toxin_scores(group_embeddings)
        top = int(np.argmax(scores))
        go_terms, danger, danger_term = go_mod.predict_go(
            group_embeddings[top],
            self._go or {"vectors": np.zeros((0, 1)), "ids": [], "terms": {}},
        )
        return {
            "status": "OK",
            "toxinScore": round(float(scores[top]), 3),
            "topOrfId": orf_ids[top],
            "goTerms": go_terms,
            "goDanger": round(float(danger), 3),
            "goDangerTerm": danger_term,
            "structure": self._fold_proxy(group_embeddings[top], lengths[top]),
            "orfScores": [
                {"id": orf_id, "toxinScore": round(float(score), 3)}
                for orf_id, score in zip(orf_ids, scores, strict=True)
            ],
        }

    def score(self, proteins: list[str], orf_ids: list[str]) -> dict:
        """Score proteins already filtered to <=400 aa, in one batch."""
        started = time.perf_counter()
        payload = self.score_many([{"ids": orf_ids, "proteins": proteins}])[0]
        payload["ms"] = int((time.perf_counter() - started) * 1000)
        return payload

    def score_many(self, groups: list[dict]) -> list[dict]:
        """Score many ORF groups with one batched embedding pass (benchmark path)."""
        started = time.perf_counter()
        if not any(group.get("proteins") for group in groups):
            return [
                {
                    "status": "NO_ORF",
                    "toxinScore": 0.0,
                    "goTerms": [],
                    "goDanger": 0.0,
                    "goDangerTerm": None,
                    "structure": {"mode": "deferred", "nearestPdbId": None, "foldSimilarity": None},
                    "orfScores": [],
                }
                for _ in groups
            ]
        self._ensure()
        assert self._embedder is not None
        flat = [protein for group in groups for protein in group.get("proteins", [])]
        embeddings = self._embedder.embed(flat) if flat else np.zeros((0, 480), dtype=np.float32)
        results: list[dict] = []
        offset = 0
        for group in groups:
            proteins = group.get("proteins", [])
            if not proteins:
                results.append(
                    {
                        "status": "NO_ORF",
                        "toxinScore": 0.0,
                        "goTerms": [],
                        "goDanger": 0.0,
                        "goDangerTerm": None,
                        "structure": {
                            "mode": "deferred",
                            "nearestPdbId": None,
                            "foldSimilarity": None,
                        },
                        "orfScores": [],
                    }
                )
                continue
            count = len(proteins)
            vectors = embeddings[offset : offset + count]
            offset += count
            results.append(
                self._payload(vectors, group.get("ids", []), [len(p) for p in proteins])
            )
        elapsed = int((time.perf_counter() - started) * 1000)
        if results:
            results[0]["batchMs"] = elapsed
        return results
