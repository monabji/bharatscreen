"""API service shared by the local FastAPI server and the Lambda handler.

Implements the frozen contract in ARCHITECTURE.md §6.1: validation, idempotency, daily cap,
stale-job detection, result assembly and report presigning.
"""

from __future__ import annotations

import json
import re
from datetime import UTC, datetime

from pipelines.common.config import (
    DATASET_VERSION,
    GIT_SHA,
    MAX_INPUT_BYTES,
    MODEL_VERSION,
    PIPELINE_VERSION,
    PUBLIC_API_BASE_URL,
    REPORT_URL_TTL_SECONDS,
    SCREENING_ENABLED,
    STALE_QUEUED_SECONDS,
    STALE_RUNNING_SECONDS,
)
from pipelines.common.fasta import FastaError, hash_records, parse_fasta, to_fasta
from pipelines.store import DailyCapError, StoreError

SAFE_FILENAME = re.compile(r"[^A-Za-z0-9._ -]+")


class ApiError(Exception):
    def __init__(self, code: str, status: int, message: str):
        super().__init__(message)
        self.code = code
        self.status = status
        self.message = message

    def as_dict(self) -> dict:
        return {"error": self.code, "message": self.message}


def versions() -> dict[str, str]:
    return {
        "pipeline": PIPELINE_VERSION,
        "dataset": DATASET_VERSION,
        "model": MODEL_VERSION,
        "gitSha": GIT_SHA,
    }


def absolute(path: str) -> str:
    return PUBLIC_API_BASE_URL.rstrip("/") + path


def _sanitize_filename(name: str) -> str:
    cleaned = SAFE_FILENAME.sub("_", (name or "input.fasta").strip())[:120]
    return cleaned or "input.fasta"


def _age_seconds(created_at: str) -> float:
    try:
        created = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
    except ValueError:
        return 0.0
    return (datetime.now(UTC) - created).total_seconds()


def create_job(
    *,
    raw_body: bytes,
    headers: dict[str, str],
    store,
    invoker,
) -> tuple[int, dict]:
    if not SCREENING_ENABLED:
        raise ApiError("SCREENING_DISABLED", 503, "Screening is temporarily disabled.")
    if len(raw_body) > MAX_INPUT_BYTES:
        raise ApiError(
            "BODY_TOO_LARGE",
            413,
            f"Request body exceeds {MAX_INPUT_BYTES // 1024} KB.",
        )
    try:
        body = json.loads(raw_body.decode("utf-8") or "{}")
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ApiError("INVALID_FASTA", 400, "Body must be JSON with a 'fasta' string.") from exc
    if not isinstance(body, dict) or not isinstance(body.get("fasta"), str):
        raise ApiError("INVALID_FASTA", 400, "Body must include a 'fasta' string.")

    try:
        records = parse_fasta(body["fasta"])
    except FastaError as exc:
        raise ApiError(exc.api_code, exc.http_status, exc.message) from exc

    normalized = to_fasta(records)
    input_hash = hash_records(records)
    filename = _sanitize_filename(str(body.get("filename", "input.fasta")))
    client_key = headers.get("idempotency-key") or body.get("idempotencyKey")
    if client_key is not None:
        client_key = str(client_key)[:200]
    client_id = str(body.get("clientId") or "anonymous")[:64]
    client_id = re.sub(r"[^A-Za-z0-9_-]", "", client_id) or "anonymous"

    import uuid

    job_id = uuid.uuid4().hex
    input_meta = {
        "filename": filename,
        "lengthNt": sum(len(record.sequence) for record in records),
        "sequenceCount": len(records),
        "inputHash": input_hash,
    }

    try:
        job, created = store.create_job(
            job_id=job_id,
            fasta=normalized,
            filename=filename,
            input_hash=input_hash,
            client_key=client_key,
            client_id=client_id,
            input_meta=input_meta,
            versions=versions(),
        )
    except DailyCapError as exc:
        raise ApiError("DAILY_CAP_REACHED", 429, str(exc)) from exc
    except StoreError as exc:
        raise ApiError("INTERNAL", 500, "The job store is unavailable.") from exc

    if not created and job.get("status") == "FAILED":
        raise ApiError(
            "RETRY_WITH_NEW_KEY",
            409,
            "The previous job for this content failed. Retry with a fresh client id.",
        )

    if created:
        try:
            invoker(job["jobId"])
        except Exception as exc:  # noqa: BLE001
            store.update_job(
                job["jobId"],
                status="FAILED",
                error={"code": "INVOKE_FAILED", "message": "Could not start the pipeline."},
            )
            raise ApiError("INTERNAL", 503, "The pipeline could not be started. Try again.") from exc

    return 202, {
        "jobId": job["jobId"],
        "status": job.get("status", "QUEUED"),
        "pollUrl": absolute(f"/jobs/{job['jobId']}"),
        "deduplicated": not created,
    }


def get_job(*, job_id: str, store) -> dict:
    job = store.get_job(job_id)
    if not job:
        raise ApiError("JOB_NOT_FOUND", 404, f"Unknown job {job_id}.")

    guarded_at = job.get("updatedAt") or job.get("createdAt", "")
    queued_age = _age_seconds(job.get("createdAt", ""))
    running_age = _age_seconds(job.get("updatedAt", ""))
    if job.get("status") == "QUEUED" and queued_age > STALE_QUEUED_SECONDS:
        job = store.update_job(
            job_id,
            _guard_status=("QUEUED",),
            _guard_updated_at=guarded_at,
            status="FAILED",
            error={"code": "INVOKE_LOST", "message": "Pipeline was never started."},
        )
    elif job.get("status") == "RUNNING" and running_age > STALE_RUNNING_SECONDS:
        job = store.update_job(
            job_id,
            _guard_status=("RUNNING",),
            _guard_updated_at=guarded_at,
            status="FAILED",
            error={"code": "STALE_TIMEOUT", "message": "Pipeline exceeded its 5.5-minute budget."},
        )

    payload = {
        "jobId": job_id,
        "status": job.get("status"),
        "stage": job.get("stage"),
        "createdAt": job.get("createdAt"),
        "updatedAt": job.get("updatedAt"),
        "input": job.get("input"),
        "branches": job.get("branches"),
        "report": job.get("report"),
        "summary": job.get("summary"),
        "versions": job.get("versions"),
    }
    if job.get("status") == "DONE":
        result = store.get_result(job_id)
        if result:
            payload["result"] = result
            payload["versions"] = result.get("versions", job.get("versions"))
    if job.get("status") == "FAILED":
        payload["error"] = job.get("error")
    if (job.get("report") or {}).get("status") == "READY":
        payload["report"] = {
            "status": "READY",
            "downloadUrl": absolute(f"/jobs/{job_id}/report"),
        }
    else:
        payload["report"] = job.get("report") or {"status": "PENDING"}
    return payload


def get_report(*, job_id: str, store) -> dict:
    job = store.get_job(job_id)
    if not job:
        raise ApiError("JOB_NOT_FOUND", 404, f"Unknown job {job_id}.")
    status = (job.get("report") or {}).get("status", "PENDING")
    if job.get("status") == "FAILED":
        raise ApiError("REPORT_FAILED", 409, "The job failed before a report was produced.")
    if status == "PENDING":
        raise ApiError("REPORT_NOT_READY", 409, "Report is still being generated.")
    if status == "FAILED":
        raise ApiError("REPORT_FAILED", 409, "Report generation failed; the verdict is available.")
    url = store.presign_report(job_id)
    if not url:
        raise ApiError("REPORT_FAILED", 409, "Report object is missing.")
    return {"url": url, "expiresIn": REPORT_URL_TTL_SECONDS}


def health(store) -> tuple[int, dict]:
    checks = store.health()
    status = "ok" if all(value == "ok" for value in checks.values()) else "degraded"
    payload = {
        "status": status,
        "version": PIPELINE_VERSION,
        "models": checks["models"],
        "checks": checks,
    }
    return (200 if status == "ok" else 503), payload
