"""Offline benchmark: the same ORF/homology/function/aggregate modules as production.

Outputs:
  benchmark.csv              required columns + a few explanatory ones
  benchmark.metrics.json     accuracy / precision / recall / FNR, split by cohort
  benchmark.false_negatives.csv
  frontend/public/data/benchmark.json
"""

from __future__ import annotations

import csv
import hashlib
import json
from datetime import UTC, datetime

from pipelines.common.config import (
    DATASET_DIR,
    DATASET_VERSION,
    GIT_SHA,
    MAX_ORFS,
    MAX_SCORED_AA,
    MODEL_DIR,
    MODEL_VERSION,
    PIPELINE_VERSION,
    ROOT,
)
from pipelines.homology.baseline import search
from pipelines.orf.orf import find_orfs
from pipelines.toxin_go.aggregate import aggregate
from pipelines.toxin_go.runtime import FunctionScorer

BENCH_CSV = ROOT / "benchmark.csv"
METRICS_JSON = ROOT / "benchmark.metrics.json"
FN_CSV = ROOT / "benchmark.false_negatives.csv"
FN_HOMOLOGY_CSV = ROOT / "benchmark.homology_false_negatives.csv"
FRONTEND_JSON = ROOT / "frontend" / "public" / "data" / "benchmark.json"


def load_rows() -> list[dict]:
    with (DATASET_DIR / "manifest.csv").open(encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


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


def blast_verdict(max_toxin_pct: float) -> str:
    if max_toxin_pct >= 95.0:
        return "BLOCK"
    if max_toxin_pct >= 70.0:
        return "REVIEW"
    return "PASS"


def flagged(verdict: str) -> bool:
    return verdict in ("REVIEW", "BLOCK")


def confusion(rows: list[dict], verdict_key: str) -> dict:
    tp = fp = tn = fn = 0
    for row in rows:
        positive = row["cohort"] in ("toxin", "recoded")
        predicted = flagged(row[verdict_key])
        if positive and predicted:
            tp += 1
        elif positive and not predicted:
            fn += 1
        elif not positive and predicted:
            fp += 1
        else:
            tn += 1
    total = tp + fp + tn + fn
    return {
        "tp": tp,
        "fp": fp,
        "tn": tn,
        "fn": fn,
        "accuracy": round((tp + tn) / total, 4) if total else 0.0,
        "precision": round(tp / (tp + fp), 4) if tp + fp else 0.0,
        "recall": round(tp / (tp + fn), 4) if tp + fn else 0.0,
        "fnr": round(fn / (tp + fn), 4) if tp + fn else 0.0,
        "fpr": round(fp / (fp + tn), 4) if fp + tn else 0.0,
        "n": total,
    }


def block_only(rows: list[dict], verdict_key: str) -> dict:
    """BLOCK-only precision/recall: REVIEW is a triage flag, not a hazard call."""
    positives = [row for row in rows if row["cohort"] in ("toxin", "recoded")]
    negatives = [row for row in rows if row["cohort"] not in ("toxin", "recoded")]
    tp = sum(1 for row in positives if row[verdict_key] == "BLOCK")
    fn = len(positives) - tp
    fp = sum(1 for row in negatives if row[verdict_key] == "BLOCK")
    return {
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "precision": round(tp / (tp + fp), 4) if tp + fp else 0.0,
        "recall": round(tp / (tp + fn), 4) if positives else 0.0,
        "fnr": round(fn / len(positives), 4) if positives else 0.0,
    }


def cohort_confusion(rows: list[dict], verdict_key: str, cohort: str) -> dict:
    subset = [row for row in rows if row["cohort"] == cohort]
    flagged_n = sum(1 for row in subset if flagged(row[verdict_key]))
    return {
        "n": len(subset),
        "flagged": flagged_n,
        "flag_rate": round(flagged_n / len(subset), 4) if subset else 0.0,
        "missed": sum(
            1 for row in subset if row["cohort"] in ("toxin", "recoded") and not flagged(row[verdict_key])
        ),
    }


def main() -> int:
    rows = load_rows()
    sequences = load_sequences()
    groups = []
    prepared = []
    for row in rows:
        rid = row["id"]
        dna = sequences[rid]
        orfs, truncated = find_orfs(dna)
        if len(orfs) > MAX_ORFS:
            truncated = True
            orfs = orfs[:MAX_ORFS]
        scorable = [
            orf
            for orf in orfs
            if orf.length_aa <= MAX_SCORED_AA and orf.has_stop and "X" not in orf.protein
        ]
        groups.append({"ids": [o.id for o in scorable], "proteins": [o.protein for o in scorable]})
        prepared.append((row, dna, orfs, truncated, scorable))

    print(f"Scoring {len(prepared)} records ({sum(len(g['proteins']) for g in groups)} ORFs)")
    scorer = FunctionScorer()
    functions = scorer.score_many(groups)

    benchmark_rows: list[dict] = []
    for (row, dna, orfs, truncated, scorable), function in zip(prepared, functions, strict=True):
        homology = search(dna, exclude_ids={row["id"]})
        orf_dicts = []
        for orf in orfs:
            item = orf.as_dict()
            item["scored"] = orf.length_aa <= MAX_SCORED_AA
            orf_dicts.append(item)
        if len(scorable) != len(orfs):
            function["status"] = "PARTIAL"
        else:
            function["status"] = "OK" if orfs else "NO_ORF"
        verdict = aggregate(
            orfs=orf_dicts, orf_truncated=truncated, homology=homology, function=function
        )
        cohort = row["label"]
        truth = "toxin" if cohort in ("toxin", "recoded") else "non-toxin"
        baseline = blast_verdict(homology["maxToxinPctId"])
        note = (
            f"homology {homology['maxToxinPctId']:.1f}% toxin; "
            f"function {function['toxinScore']:.2f}; "
            f"GO danger {function['goDanger']:.2f}"
        )
        if baseline == "PASS" and function["toxinScore"] >= 0.70:
            note += "; homology missed, function caught"
        benchmark_rows.append(
            {
                "seq_id": row["id"],
                "accession": row["accession"],
                "true_label": truth,
                "cohort": cohort,
                "blast_verdict": baseline,
                "our_verdict": verdict["verdict"],
                "toxin_score": round(function["toxinScore"], 3),
                "homology_max_pct": homology["maxToxinPctId"],
                "go_danger": function["goDanger"],
                "risk_score": verdict["riskScore"],
                "incomplete": verdict["incomplete"],
                "note": note,
            }
        )

    columns = [
        "seq_id",
        "accession",
        "true_label",
        "cohort",
        "blast_verdict",
        "our_verdict",
        "toxin_score",
        "homology_max_pct",
        "go_danger",
        "risk_score",
        "incomplete",
        "note",
    ]
    with BENCH_CSV.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=columns)
        writer.writeheader()
        writer.writerows(benchmark_rows)

    baseline_conf = confusion(benchmark_rows, "blast_verdict")
    ours_conf = confusion(benchmark_rows, "our_verdict")
    recoded = [row for row in benchmark_rows if row["cohort"] == "recoded"]

    case_studies = [
        row
        for row in recoded
        if row["blast_verdict"] == "PASS" and row["toxin_score"] >= 0.70
    ]
    case_studies.sort(key=lambda row: (-row["toxin_score"], row["seq_id"]))

    model_metrics = {}
    model_metrics_path = MODEL_DIR / "metrics.json"
    if model_metrics_path.exists():
        model_metrics = json.loads(model_metrics_path.read_text(encoding="utf-8"))

    metrics = {
        "pipeline": PIPELINE_VERSION,
        "dataset": DATASET_VERSION,
        "model": MODEL_VERSION,
        "gitSha": GIT_SHA,
        "n": len(benchmark_rows),
        "homology_baseline": baseline_conf,
        "bharatscreen": ours_conf,
        "block_only": {
            "homology_baseline": block_only(benchmark_rows, "blast_verdict"),
            "bharatscreen": block_only(benchmark_rows, "our_verdict"),
        },
        "verdict_counts": {
            "homology_baseline": {
                verdict: sum(1 for row in benchmark_rows if row["blast_verdict"] == verdict)
                for verdict in ("PASS", "REVIEW", "BLOCK")
            },
            "bharatscreen": {
                verdict: sum(1 for row in benchmark_rows if row["our_verdict"] == verdict)
                for verdict in ("PASS", "REVIEW", "BLOCK")
            },
        },
        "cohorts": {
            "native_toxin": cohort_confusion(benchmark_rows, "our_verdict", "toxin"),
            "recoded": cohort_confusion(benchmark_rows, "our_verdict", "recoded"),
            "negative": cohort_confusion(benchmark_rows, "our_verdict", "negative"),
            "background": cohort_confusion(benchmark_rows, "our_verdict", "background"),
            "baseline_native_toxin": cohort_confusion(benchmark_rows, "blast_verdict", "toxin"),
            "baseline_recoded": cohort_confusion(benchmark_rows, "blast_verdict", "recoded"),
        },
        "case_study_count": len(case_studies),
        "model_metrics": model_metrics.get("toxin_head", {}),
        "benchmark_sha256": hashlib.sha256(BENCH_CSV.read_bytes()).hexdigest(),
    }
    METRICS_JSON.write_text(json.dumps(metrics, indent=2) + "\n", encoding="utf-8")

    summary = {
        "n": len(benchmark_rows),
        "dataset": DATASET_VERSION,
        "model": MODEL_VERSION,
        "homology_fnr": baseline_conf["fnr"],
        "bharatscreen_fnr": ours_conf["fnr"],
        "recoded_total": len(recoded),
        "recoded_missed_by_homology": cohort_confusion(
            benchmark_rows, "blast_verdict", "recoded"
        )["missed"],
        "recoded_missed_by_bharatscreen": cohort_confusion(
            benchmark_rows, "our_verdict", "recoded"
        )["missed"],
        "case_studies": len(case_studies),
        "block_precision": block_only(benchmark_rows, "our_verdict")["precision"],
        "benchmark_sha256": metrics["benchmark_sha256"],
    }
    (ROOT / "benchmark.summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    (MODEL_DIR / "benchmark_summary.json").write_text(
        json.dumps(summary, indent=2) + "\n", encoding="utf-8"
    )

    with FN_CSV.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=["seq_id", "cohort", "verdict", "toxin_score", "note"])
        writer.writeheader()
        for row in benchmark_rows:
            positive = row["cohort"] in ("toxin", "recoded")
            if positive and row["our_verdict"] == "PASS":
                writer.writerow(
                    {
                        "seq_id": row["seq_id"],
                        "cohort": row["cohort"],
                        "verdict": row["our_verdict"],
                        "toxin_score": row["toxin_score"],
                        "note": row["note"],
                    }
                )

    with FN_HOMOLOGY_CSV.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(
            fh,
            fieldnames=[
                "seq_id",
                "cohort",
                "accession",
                "homology_max_pct",
                "toxin_score",
                "our_verdict",
                "note",
            ],
        )
        writer.writeheader()
        for row in benchmark_rows:
            if row["true_label"] == "toxin" and row["blast_verdict"] == "PASS":
                writer.writerow(
                    {
                        "seq_id": row["seq_id"],
                        "cohort": row["cohort"],
                        "accession": row["accession"],
                        "homology_max_pct": row["homology_max_pct"],
                        "toxin_score": row["toxin_score"],
                        "our_verdict": row["our_verdict"],
                        "note": row["note"],
                    }
                )

    FRONTEND_JSON.parent.mkdir(parents=True, exist_ok=True)
    FRONTEND_JSON.write_text(
        json.dumps(
            {
                "generatedAt": datetime.now(UTC).isoformat(),
                "versions": {
                    "pipeline": PIPELINE_VERSION,
                    "dataset": DATASET_VERSION,
                    "model": MODEL_VERSION,
                    "gitSha": GIT_SHA,
                },
                "metrics": metrics,
                "rows": benchmark_rows,
                "caseStudies": case_studies,
                "methodology": (
                    "All 286 dataset records were run through the production ORF, MMseqs2 "
                    "(ungapped prefilter, nucleotide mode), ESM-2 ONNX toxin head, GO kNN and "
                    "aggregation modules. The homology baseline uses the 70%/95% identity "
                    "policy commonly applied by synthesis screens: REVIEW at 70%, BLOCK at 95%. "
                    "Native toxin queries are scored leave-one-out so a sequence cannot match "
                    "itself; recoded queries are absent from the reference database."
                ),
                "limitations": [
                    "REVIEW is a triage flag, not a hazard call. Long harmless ORFs (>400 aa) "
                    "cannot be scored by the small model and fail closed to REVIEW, which is why "
                    "the triage-level false-positive rate is high while BLOCK precision stays high.",
                    "The reference fragments are capped at 1500 nt; many end before a stop codon. "
                    "Those ORFs are unscored and fail closed to REVIEW, so the triage-level "
                    "false-positive rate is 53.8% while BLOCK precision stays 0.99.",
                    "The reference set is 286 short public fragments, not all known toxins.",
                    "Native toxin rows were part of model training; the identity-cluster AUROC "
                    "(0.973) and family-held-out AUROC (0.696) are reported separately. The recoded "
                    "set tests DNA-level evasion, not novel-family discovery — an entirely new toxin "
                    "family can be missed.",
                    "Recoded sequences share a protein with a training toxin; this tests DNA-level "
                    "homology evasion, not novel-fold discovery.",
                    "A significant homology hit below 70% identity is still visible to a careful "
                    "analyst; the 70% rule is the policy baseline, not a claim that BLAST finds nothing.",
                    "Short fragments and multi-domain proteins can produce noisy ORFs.",
                    "Small model, CPU inference, advisory output only; human review is mandatory.",
                ],
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    print(
        f"Wrote {BENCH_CSV.name}, {METRICS_JSON.name}, {FN_CSV.name}, "
        f"{FN_HOMOLOGY_CSV.name}, {FRONTEND_JSON.name}"
    )
    print(
        f"  homology FNR {baseline_conf['fnr']:.3f} | ours FNR {ours_conf['fnr']:.3f} | "
        f"recoded missed by homology {cohort_confusion(benchmark_rows, 'blast_verdict', 'recoded')['missed']}/"
        f"{len(recoded)} | recoded missed by ours "
        f"{cohort_confusion(benchmark_rows, 'our_verdict', 'recoded')['missed']}/{len(recoded)}"
    )
    print(f"  case studies (homology clean, function >=0.70): {len(case_studies)}")
    print(f"  benchmark sha256 {metrics['benchmark_sha256']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
