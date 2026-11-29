"""Train the toxin head, build GO/fold indexes, export ONNX artifacts.

Offline only. Runtime scoring imports numpy + onnxruntime, never torch.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import (
    StratifiedGroupKFold,
    StratifiedKFold,
    cross_val_predict,
)
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from pipelines.common.config import (
    DATASET_VERSION,
    ESM_MODEL,
    GIT_SHA,
    MODEL_DIR,
    MODEL_VERSION,
    PIPELINE_VERSION,
)
from pipelines.toxin_go import go as go_mod
from pipelines.toxin_go.embed import collect_proteins, embed_proteins

FAIL_CLOSED_THRESHOLD = 0.30


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def identity_clusters(proteins: dict[str, str], ids: list[str], threshold: float = 0.6) -> np.ndarray:
    """Greedy 5-mer Jaccard clustering so near-duplicate proteins share a CV fold."""
    kmer_sets = {
        rid: {protein[i : i + 5] for i in range(len(protein) - 4)}
        for rid, protein in proteins.items()
    }
    representatives: list[set[str]] = []
    assignment: dict[str, int] = {}
    for rid in ids:
        kmer_set = kmer_sets.get(rid, set())
        chosen = None
        for index, representative in enumerate(representatives):
            union = len(kmer_set | representative)
            if union and len(kmer_set & representative) / union >= threshold:
                chosen = index
                break
        if chosen is None:
            representatives.append(kmer_set)
            chosen = len(representatives) - 1
        assignment[rid] = chosen
    return np.array([f"c{assignment[rid]}" for rid in ids])


def train_head(X: np.ndarray, y: np.ndarray) -> dict:
    model = make_pipeline(
        StandardScaler(),
        LogisticRegression(C=1.0, class_weight="balanced", max_iter=2000, random_state=42),
    )
    model.fit(X, y)
    scaler = model.named_steps["standardscaler"]
    clf = model.named_steps["logisticregression"]
    return {
        "mean": scaler.mean_.astype(np.float32),
        "scale": scaler.scale_.astype(np.float32),
        "coef": clf.coef_.reshape(-1).astype(np.float32),
        "intercept": float(clf.intercept_[0]),
    }


def predict(head: dict, X: np.ndarray) -> np.ndarray:
    z = (X - head["mean"]) / np.where(head["scale"] == 0, 1.0, head["scale"])
    logits = z @ head["coef"] + head["intercept"]
    return 1.0 / (1.0 + np.exp(-logits))


def export_head_onnx(head: dict, path: Path) -> None:
    import onnx
    from onnx import TensorProto, helper, numpy_helper

    dim = int(head["coef"].shape[0])
    nodes = [
        helper.make_node("Sub", ["embedding", "mean"], ["centered"]),
        helper.make_node("Div", ["centered", "scale"], ["scaled"]),
        helper.make_node("MatMul", ["scaled", "coef"], ["logits"]),
        helper.make_node("Add", ["logits", "intercept"], ["biased"]),
        helper.make_node("Sigmoid", ["biased"], ["probability"]),
    ]
    graph = helper.make_graph(
        nodes,
        "toxin_head",
        [helper.make_tensor_value_info("embedding", TensorProto.FLOAT, [None, dim])],
        [helper.make_tensor_value_info("probability", TensorProto.FLOAT, [None, 1])],
        initializer=[
            numpy_helper.from_array(head["mean"].reshape(1, -1), "mean"),
            numpy_helper.from_array(head["scale"].reshape(1, -1), "scale"),
            numpy_helper.from_array(head["coef"].reshape(-1, 1), "coef"),
            numpy_helper.from_array(np.array([head["intercept"]], dtype=np.float32), "intercept"),
        ],
    )
    model = helper.make_model(graph, opset_imports=[helper.make_opsetid("", 17)])
    model.ir_version = 9
    onnx.checker.check_model(model)
    onnx.save(model, path)


def ensure_esm_onnx(target_dir: Path) -> None:
    """Export and int8-quantize ESM-2 once; idempotent."""
    quantized = target_dir / "model_int8.onnx"
    if quantized.exists() and (target_dir / "tokenizer_config.json").exists():
        print(f"  esm2 onnx already present ({quantized.stat().st_size / 1e6:.1f} MB)")
        return
    from onnxruntime.quantization import QuantType, quantize_dynamic
    from optimum.onnxruntime import ORTModelForFeatureExtraction
    from transformers import AutoTokenizer

    target_dir.mkdir(parents=True, exist_ok=True)
    model = ORTModelForFeatureExtraction.from_pretrained(ESM_MODEL, export=True)
    model.save_pretrained(target_dir)
    AutoTokenizer.from_pretrained(ESM_MODEL).save_pretrained(target_dir)
    quantize_dynamic(str(target_dir / "model.onnx"), str(quantized), weight_type=QuantType.QInt8)
    (target_dir / "model.onnx").unlink(missing_ok=True)


def main() -> int:
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    print("Collecting dataset proteins")
    data = collect_proteins()
    print(f"  {len(data)} records with an analyzable ORF")
    X = embed_proteins([d.protein for d in data])
    ids = [d.rid for d in data]
    labels = np.array([1 if d.label == "toxin" else 0 for d in data], dtype=np.int8)
    is_recoded = np.array([d.label == "recoded" for d in data])

    train_mask = ~is_recoded
    X_train, y_train = X[train_mask], labels[train_mask]
    print(f"  training on {len(y_train)} native records ({int(y_train.sum())} toxin)")
    if len(set(y_train.tolist())) < 2:
        raise SystemExit("need both toxin and non-toxin records to train")

    protein_map = {d.rid: d.protein for d in data}
    cluster_groups_all = identity_clusters(protein_map, ids, threshold=0.6)
    family_groups_all = np.array([d.family or d.rid for d in data])
    groups_train = cluster_groups_all[train_mask]
    model = make_pipeline(
        StandardScaler(),
        LogisticRegression(C=1.0, class_weight="balanced", max_iter=2000, random_state=42),
    )
    cv = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=42)
    oof = cross_val_predict(
        model, X_train, y_train, cv=cv, groups=groups_train, method="predict_proba"
    )[:, 1]
    auroc = float(roc_auc_score(y_train, oof))

    family_cv = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=42)
    oof_family = cross_val_predict(
        model,
        X_train,
        y_train,
        cv=family_cv,
        groups=family_groups_all[train_mask],
        method="predict_proba",
    )[:, 1]
    auroc_family = float(roc_auc_score(y_train, oof_family))

    stratified_cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    oof_stratified = cross_val_predict(
        model, X_train, y_train, cv=stratified_cv, method="predict_proba"
    )[:, 1]
    auroc_stratified = float(roc_auc_score(y_train, oof_stratified))
    threshold = 0.5
    pred = (oof >= threshold).astype(int)
    tp = int(((pred == 1) & (y_train == 1)).sum())
    fp = int(((pred == 1) & (y_train == 0)).sum())
    fn = int(((pred == 0) & (y_train == 1)).sum())
    precision = tp / max(tp + fp, 1)
    recall = tp / max(tp + fn, 1)
    print(
        f"  identity-cluster AUROC {auroc:.3f} · family-held-out {auroc_family:.3f} · "
        f"stratified {auroc_stratified:.3f} · precision {precision:.3f} · recall {recall:.3f}"
    )

    head = train_head(X_train, y_train)
    rec_scores = predict(head, X[is_recoded]) if is_recoded.any() else np.array([])
    rec_fnr = float((rec_scores < FAIL_CLOSED_THRESHOLD).mean()) if len(rec_scores) else 0.0
    print(f"  recoded FNR at <{FAIL_CLOSED_THRESHOLD}: {rec_fnr:.3f} (n={len(rec_scores)})")

    np.savez_compressed(
        MODEL_DIR / "embeddings.npz",
        ids=np.array(ids),
        vectors=X.astype(np.float32),
        labels=labels,
        recoded=is_recoded,
    )
    np.savez_compressed(MODEL_DIR / "toxin_head.npz", **head)
    export_head_onnx(head, MODEL_DIR / "toxin_head.onnx")

    terms_by_id = {d.rid: d.go_terms for d in data}
    go_index = go_mod.build_go_index(ids, X, terms_by_id)
    go_mod.write_go_artifacts(go_index, MODEL_DIR)

    # Fold proxy: nearest toxin neighbour that has a real PDB cross-reference.
    fold_ids, fold_vectors, fold_pdb = [], [], {}
    for protein in data:
        if protein.label not in ("toxin", "recoded") or not protein.pdb_ids:
            continue
        idx = ids.index(protein.rid)
        fold_ids.append(protein.rid)
        fold_vectors.append(X[idx])
        fold_pdb[protein.rid] = protein.pdb_ids[0]
    np.savez_compressed(
        MODEL_DIR / "fold_library.npz",
        ids=np.array(fold_ids),
        vectors=np.vstack(fold_vectors).astype(np.float32) if fold_vectors else np.zeros((0, X.shape[1])),
    )
    (MODEL_DIR / "fold_library.json").write_text(json.dumps(fold_pdb, indent=2), encoding="utf-8")

    ensure_esm_onnx(MODEL_DIR / "esm2_onnx")

    metrics = {
        "toxin_head": {
            "auroc_cv": round(auroc, 4),
            "auroc_cv_identity_clusters": round(auroc, 4),
            "auroc_cv_family_holdout": round(auroc_family, 4),
            "auroc_cv_stratified": round(auroc_stratified, 4),
            "cv_groups": int(len(set(groups_train.tolist()))),
            "precision_cv": round(precision, 4),
            "recall_cv": round(recall, 4),
            "recoded_fnr": round(rec_fnr, 4),
            "recoded_n": int(is_recoded.sum()),
            "threshold_fail_closed": FAIL_CLOSED_THRESHOLD,
            "train_n": int(len(y_train)),
            "train_positives": int(y_train.sum()),
        },
        "go": {"index_records": len(go_index["ids"]), "danger_terms": len(go_mod.DANGER_WEIGHTS)},
        "fold": {"records_with_pdb": len(fold_ids)},
    }
    (MODEL_DIR / "metrics.json").write_text(json.dumps(metrics, indent=2) + "\n", encoding="utf-8")
    manifest = {
        "pipeline": PIPELINE_VERSION,
        "dataset": DATASET_VERSION,
        "model": MODEL_VERSION,
        "gitSha": GIT_SHA,
        "embeddingModel": ESM_MODEL,
        "embeddingDim": int(X.shape[1]),
        "artifacts": {
            name: _sha256(MODEL_DIR / name)
            for name in ("toxin_head.npz", "toxin_head.onnx", "go_index.npz", "go_terms.json",
                         "go_weights.json", "fold_library.npz")
            if (MODEL_DIR / name).exists()
        },
        "esm2Onnx": {
            "file": "esm2_onnx/model_int8.onnx",
            "sha256": _sha256(MODEL_DIR / "esm2_onnx" / "model_int8.onnx"),
        },
    }
    payload = json.dumps(manifest, indent=2) + "\n"
    (MODEL_DIR / "model_manifest.json").write_text(payload)
    # Frozen S3/health contract name (ARCHITECTURE §6.3).
    (MODEL_DIR / "manifest.json").write_text(payload)
    print(f"Artifacts written to {MODEL_DIR}")
    print(json.dumps(metrics, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
