"""One async pipeline: ORF -> [homology || function] -> aggregate -> report.

This is the only executor. The API Lambda invokes it asynchronously; the same function runs
locally with a file-backed store.
"""

from __future__ import annotations

import contextlib
import json
import logging
import time
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FutureTimeout
from datetime import UTC, datetime

from pipelines.common.config import (
    DATASET_VERSION,
    FUNCTION_BUDGET_SECONDS,
    GIT_SHA,
    HOMOLOGY_BUDGET_SECONDS,
    MAX_ORFS,
    MAX_SCORED_AA,
    MODEL_VERSION,
    PIPELINE_VERSION,
)
from pipelines.common.fasta import FastaRecord, parse_fasta
from pipelines.homology.baseline import search
from pipelines.orf.orf import find_orfs
from pipelines.report.pdf import render_report
from pipelines.store import get_store
from pipelines.toxin_go.aggregate import aggregate
from pipelines.toxin_go.runtime import FunctionScorer

log = logging.getLogger("bharatscreen.pipeline")
log.setLevel(logging.INFO)
if not log.handlers:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(message)s"))
    log.addHandler(handler)


def _log(event: str, **fields) -> None:
    log.info(json.dumps({"event": event, "ts": datetime.now(UTC).isoformat(), **fields}, default=str))


def _versions() -> dict[str, str]:
    return {
        "pipeline": PIPELINE_VERSION,
        "dataset": DATASET_VERSION,
        "model": MODEL_VERSION,
        "gitSha": GIT_SHA,
    }


class PipelineClosed(RuntimeError):
    """The job reached a terminal state while the pipeline was still running."""


def _retry(fn, attempts: int = 2):
    last = None
    for _ in range(attempts):
        try:
            return fn()
        except Exception as exc:  # noqa: BLE001 - retried once, then surfaced
            last = exc
            time.sleep(1.0)
    raise last  # type: ignore[misc]


def _combine_homology(
    records: list[FastaRecord], exclude_ids: set[str] | None = None
) -> dict:
    started = time.perf_counter()
    payloads = [search(record.sequence, exclude_ids=exclude_ids) for record in records]
    hits = []
    for payload in payloads:
        hits.extend(payload.get("topHits", []))
    hits.sort(key=lambda hit: (-hit.get("pctId", 0), hit.get("evalue", 1e9)))
    engines = {payload.get("engine") for payload in payloads}
    return {
        "status": "OK",
        "engine": engines.pop() if len(engines) == 1 else "mixed",
        "maxPctId": round(max((p.get("maxPctId", 0.0) for p in payloads), default=0.0), 1),
        "maxToxinPctId": round(
            max((p.get("maxToxinPctId", 0.0) for p in payloads), default=0.0), 1
        ),
        "topHits": hits[:3],
        "ms": int((time.perf_counter() - started) * 1000),
    }


def run_job(
    job_id: str,
    fasta: str,
    store=None,
    *,
    input_meta: dict | None = None,
    exclude_ids: set[str] | None = None,
) -> dict:
    store = store or get_store()
    input_meta = input_meta or {}
    started = time.perf_counter()
    try:
        job = store.update_job(
            job_id, _guard_status=("QUEUED",), status="RUNNING", stage="VALIDATING"
        )
        if job.get("status") != "RUNNING":
            _log("job_closed", jobId=job_id, status=job.get("status"))
            return {"jobId": job_id, "status": job.get("status", "FAILED")}
        records = parse_fasta(fasta)
        state = {"closed": False}

        def advance(**updates) -> dict:
            current = store.update_job(job_id, _guard_status=("RUNNING",), **updates)
            if current.get("status") != "RUNNING":
                state["closed"] = True
                raise PipelineClosed(f"job {job_id} is {current.get('status')}")
            return current

        # ORF -----------------------------------------------------------------
        stage_started = time.perf_counter()
        advance(stage="ORF")
        orfs: list[dict] = []
        truncated = False
        multi = len(records) > 1
        for index, record in enumerate(records, start=1):
            found, over = find_orfs(record.sequence)
            truncated = truncated or over
            for orf in found:
                item = orf.as_dict()
                item["recordId"] = record.rid
                if multi:
                    item["id"] = f"r{index}_{orf.id}"
                item["scored"] = (
                    orf.length_aa <= MAX_SCORED_AA and orf.has_stop and "X" not in orf.protein
                )
                item["_protein"] = orf.protein
                orfs.append(item)
        orfs.sort(key=lambda item: (-item["lengthNt"], item["recordId"], item["start"]))
        if len(orfs) > MAX_ORFS:
            truncated = True
        orfs = orfs[:MAX_ORFS]
        orf_ms = int((time.perf_counter() - stage_started) * 1000)
        store.put_intermediate(
            job_id,
            "orf",
            {
                "orfs": [{k: v for k, v in orf.items() if k != "_protein"} for orf in orfs],
                "truncated": truncated,
                "ms": orf_ms,
            },
        )

        # Parallel screening ---------------------------------------------------
        advance(stage="SCREENING")

        def homology_task() -> dict:
            try:
                payload = _retry(lambda: _combine_homology(records, exclude_ids))
                advance(
                    branches={"homology": {"status": payload["status"], "ms": payload["ms"]}}
                )
                return payload
            except PipelineClosed:
                return {
                    "status": "FAILED",
                    "engine": "closed",
                    "maxPctId": 0.0,
                    "maxToxinPctId": 0.0,
                    "topHits": [],
                    "ms": None,
                }
            except Exception as exc:  # noqa: BLE001
                _log("homology_failed", jobId=job_id, error=str(exc)[:200])
                with contextlib.suppress(PipelineClosed):
                    advance(branches={"homology": {"status": "FAILED", "ms": None}})
                return {
                    "status": "FAILED",
                    "engine": "unavailable",
                    "maxPctId": 0.0,
                    "maxToxinPctId": 0.0,
                    "topHits": [],
                    "ms": None,
                    "error": str(exc)[:200],
                }

        def function_task() -> dict:
            started_fn = time.perf_counter()
            scorable = [orf for orf in orfs if orf["scored"]]
            if not orfs:
                payload = {
                    "status": "NO_ORF",
                    "toxinScore": 0.0,
                    "goTerms": [],
                    "goDanger": 0.0,
                    "goDangerTerm": None,
                    "structure": {"mode": "deferred", "nearestPdbId": None, "foldSimilarity": None},
                    "orfScores": [],
                    "ms": 0,
                }
            elif not scorable:
                payload = {
                    "status": "PARTIAL",
                    "toxinScore": 0.0,
                    "goTerms": [],
                    "goDanger": 0.0,
                    "goDangerTerm": None,
                    "structure": {"mode": "deferred", "nearestPdbId": None, "foldSimilarity": None},
                    "orfScores": [],
                    "ms": 0,
                }
            else:
                try:
                    scorer = FunctionScorer()
                    payload = _retry(
                        lambda: scorer.score(
                            [orf["_protein"] for orf in scorable],
                            [orf["id"] for orf in scorable],
                        )
                    )
                    payload["status"] = "OK" if len(scorable) == len(orfs) else "PARTIAL"
                except Exception as exc:  # noqa: BLE001 - model failure must fail closed
                    _log("function_failed", jobId=job_id, error=str(exc)[:200])
                    payload = {
                        "status": "FAILED",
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
                        "ms": int((time.perf_counter() - started_fn) * 1000),
                        "error": str(exc)[:200],
                    }
            with contextlib.suppress(PipelineClosed):
                advance(
                    branches={"function": {"status": payload["status"], "ms": payload.get("ms")}}
                )
            return payload

        pool = ThreadPoolExecutor(max_workers=2)
        try:
            h_future = pool.submit(homology_task)
            f_future = pool.submit(function_task)
            try:
                homology = h_future.result(timeout=HOMOLOGY_BUDGET_SECONDS * 2)
            except FutureTimeout:
                homology = {
                    "status": "FAILED",
                    "engine": "timeout",
                    "maxPctId": 0.0,
                    "maxToxinPctId": 0.0,
                    "topHits": [],
                    "ms": None,
                }
            try:
                function = f_future.result(timeout=FUNCTION_BUDGET_SECONDS * 2)
            except FutureTimeout:
                function = {
                    "status": "FAILED",
                    "toxinScore": 0.0,
                    "goTerms": [],
                    "goDanger": 0.0,
                    "goDangerTerm": None,
                    "structure": {"mode": "deferred", "nearestPdbId": None, "foldSimilarity": None},
                    "orfScores": [],
                    "ms": None,
                }
        finally:
            # Never join a hung worker; the Lambda timeout is the hard stop.
            pool.shutdown(wait=False, cancel_futures=True)
        if state["closed"]:
            _log("job_closed", jobId=job_id)
            return {"jobId": job_id, "status": "FAILED"}
        store.put_intermediate(job_id, "homology", homology)
        store.put_intermediate(job_id, "function", function)
        scores_by_id = {
            item["id"]: item["toxinScore"] for item in function.get("orfScores", [])
        }
        for orf in orfs:
            orf["toxinScore"] = scores_by_id.get(orf["id"])

        # Aggregate ------------------------------------------------------------
        advance(stage="AGGREGATING")
        verdict = aggregate(
            orfs=orfs, orf_truncated=truncated, homology=homology, function=function
        )
        for orf in orfs:
            protein = orf.pop("_protein", "")
            orf["proteinSnippet"] = (
                None if verdict["verdict"] == "BLOCK" else (protein[:24] or None)
            )
        result = {
            "schemaVersion": "1.0",
            "verdict": verdict["verdict"],
            "riskScore": verdict["riskScore"],
            "reasons": verdict["reasons"],
            "reasonCodes": verdict["reasonCodes"],
            "incomplete": verdict["incomplete"],
            "orfs": orfs,
            "homology": homology,
            "function": function,
            "input": input_meta,
            "inputHash": input_meta.get("inputHash", ""),
            "versions": _versions(),
        }
        store.put_result(job_id, result)
        summary = {
            "verdict": result["verdict"],
            "riskScore": result["riskScore"],
            "topReason": result["reasons"][0] if result["reasons"] else "",
        }
        done = store.update_job(
            job_id,
            _guard_status=("RUNNING",),
            status="DONE",
            stage="REPORTING",
            summary=summary,
            report={"status": "PENDING"},
            branches={
                "homology": {"status": homology.get("status", "FAILED"), "ms": homology.get("ms")},
                "function": {"status": function.get("status", "FAILED"), "ms": function.get("ms")},
            },
        )

        if done.get("status") != "DONE":
            _log("job_closed", jobId=job_id, status=done.get("status"))
            return {"jobId": job_id, "status": done.get("status", "FAILED")}

        # Report: a PDF failure must never erase the verdict.
        try:
            pdf = render_report(result, job_id=job_id, input_meta=input_meta)
            store.put_report(job_id, pdf)
            store.update_job(job_id, report={"status": "READY"})
        except Exception as exc:  # noqa: BLE001
            _log("report_failed", jobId=job_id, error=str(exc)[:200])
            store.update_job(job_id, report={"status": "FAILED"})

        _log(
            "job_done",
            jobId=job_id,
            verdict=result["verdict"],
            riskScore=result["riskScore"],
            incomplete=result["incomplete"],
            ms=int((time.perf_counter() - started) * 1000),
        )
        return result
    except Exception as exc:  # noqa: BLE001
        _log("job_failed", jobId=job_id, error=str(exc)[:200])
        with contextlib.suppress(Exception):
            store.update_job(
                job_id,
                _guard_status=("QUEUED", "RUNNING"),
                status="FAILED",
                error={"code": "INTERNAL", "message": "Pipeline failed; see server logs."},
            )
        raise


def run_handler(event: dict, context=None) -> dict:
    """Lambda entry point: event is {jobId}."""
    job_id = (event or {}).get("jobId")
    if not job_id:
        raise ValueError("event.jobId is required")
    store = get_store()
    job = store.get_job(job_id)
    if not job:
        raise ValueError(f"job {job_id} not found")
    fasta = store.get_upload(job_id)
    run_job(job_id, fasta, store, input_meta={**job.get("input", {}), "inputHash": job.get("inputHash")})
    return {"jobId": job_id, "status": "DONE"}
