"""Local FastAPI server — the same API contract as the Lambda, file-backed store."""

from __future__ import annotations

import threading
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response

from api import service
from pipelines.common.config import ALLOWED_ORIGIN, VAR_DIR
from pipelines.pipeline import run_job
from pipelines.store import LocalStore, get_store

app = FastAPI(
    title="BharatScreen API",
    version=service.versions()["pipeline"],
    description="Function-level biosecurity screening. Advisory only.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=list({ALLOWED_ORIGIN, "http://localhost:3000", "http://127.0.0.1:3000"}),
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["content-type", "idempotency-key", "authorization"],
    max_age=3600,
)

_store = get_store()


def _local_invoker(job_id: str) -> None:
    job = _store.get_job(job_id)
    if not job:
        raise RuntimeError(f"job {job_id} disappeared before start")
    fasta = _store.get_upload(job_id)
    meta = {**job.get("input", {}), "inputHash": job.get("inputHash", "")}

    def target() -> None:
        run_job(job_id, fasta, _store, input_meta=meta)

    threading.Thread(target=target, name=f"pipeline-{job_id[:8]}", daemon=True).start()


def _error(exc: service.ApiError) -> JSONResponse:
    return JSONResponse(status_code=exc.status, content=exc.as_dict())


@app.exception_handler(service.ApiError)
async def handle_api_error(request: Request, exc: service.ApiError) -> JSONResponse:  # noqa: ARG001
    return _error(exc)


@app.get("/health")
def health() -> JSONResponse:
    status, payload = service.health(_store)
    return JSONResponse(status_code=status, content=payload)


@app.post("/jobs")
async def create_job(request: Request) -> JSONResponse:
    raw = await request.body()
    headers = {key.lower(): value for key, value in request.headers.items()}
    try:
        status, payload = service.create_job(
            raw_body=raw, headers=headers, store=_store, invoker=_local_invoker
        )
    except service.ApiError as exc:
        return _error(exc)
    return JSONResponse(status_code=status, content=payload)


@app.get("/jobs/{job_id}")
def get_job(job_id: str) -> JSONResponse:
    try:
        payload = service.get_job(job_id=job_id, store=_store)
    except service.ApiError as exc:
        return _error(exc)
    return JSONResponse(content=payload)


@app.get("/jobs/{job_id}/report")
def get_report(job_id: str) -> JSONResponse:
    try:
        payload = service.get_report(job_id=job_id, store=_store)
    except service.ApiError as exc:
        return _error(exc)
    return JSONResponse(content=payload)


@app.get("/reports/{job_id}.pdf")
def download_report(job_id: str) -> Response:
    if not isinstance(_store, LocalStore):
        return JSONResponse(status_code=404, content={"error": "JOB_NOT_FOUND"})
    path: Path = _store.report_path(job_id)
    if not path.exists():
        return JSONResponse(status_code=404, content={"error": "REPORT_NOT_FOUND"})
    return FileResponse(
        path,
        media_type="application/pdf",
        filename=f"bharatscreen-{job_id[:8]}.pdf",
        headers={"cache-control": "no-store"},
    )


@app.get("/")
def root() -> dict:
    return {
        "service": "bharatscreen",
        "status": "ok",
        "docs": "/docs",
        "safety": "Advisory only. REVIEW/BLOCK require PI and IBSC sign-off.",
    }


@app.on_event("startup")
def ensure_dirs() -> None:
    Path(VAR_DIR).mkdir(parents=True, exist_ok=True)
