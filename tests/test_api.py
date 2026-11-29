"""API contract tests: validation, idempotency, daily cap, stale jobs, reports."""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta

import pytest

import pipelines.store as store_module
from api import service
from pipelines.store import LocalStore

GFP = (
    "ATGGTGAGCAAGGGCGAGGAGCTGTTCACCGGGGTGGTGCCCATCCTGGTCGAGCTGGACGGCGACGTAAACGGCCACAAGTTCAGCGTGTCC"
    "GGCGAGGGCGAGGGCGATGCCACCTACGGCAAGCTGACCCTGAAGTTCATCTGCACCACCGGCAAGCTGCCCGTGCCCTGGCCCACCCTCGTG"
    "ACCACCCTGACCTACGGCGTGCAGTGCTTCAGCCGCTACCCCGACCACATGAAGCAGCACGACTTCTTCAAGTCCGCCATGCCCGAAGGCTAC"
    "GTCCAGGAGCGCACCATCTTCTTCAAGGACGACGGCAACTACAAGACCCGCGCCGAGGTGAAGTTCGAGGGCGACACCCTGGTGAACCGCATC"
    "GAGCTGAAGGGCATCGACTTCAAGGAGGACGGCAACATCCTGGGGCACAAGCTGGAGTACAACTACAACAGCCACAACGTCTATATCATGGCC"
    "GACAAGCAGAAGAACGGCATCAAGGTGAACTTCAAGATCCGCCACAACATCGAGGACGGCAGCGTGCAGCTCGCCGACCACTACCAGCAGAAC"
    "ACCCCCATCGGCGACGGCCCCGTGCTGCTGCCCGACAACCACTACCTGAGCACCCAGTCCGCCCTGAGCAAAGACCCCAACGAGAAGCGCGAT"
    "CACATGGTCCTGCTGGAGTTCGTGACCGCCGCCGGGATCACTCTCGGCATGGACGAGCTGTACAAGTAA"
)

FASTA = f">gfp\n{GFP}\n"


@pytest.fixture
def store(tmp_path):
    return LocalStore(tmp_path)


def post(store, calls, body=None, headers=None):
    payload = body if body is not None else {"filename": "gfp.fasta", "fasta": FASTA}
    return service.create_job(
        raw_body=json.dumps(payload).encode(),
        headers=headers or {},
        store=store,
        invoker=lambda job_id: calls.append(job_id),
    )


def test_create_job_returns_202_and_invokes_once(store):
    calls: list[str] = []
    status, body = post(store, calls)
    assert status == 202
    assert body["status"] == "QUEUED"
    assert body["deduplicated"] is False
    assert calls == [body["jobId"]]
    assert store.get_upload(body["jobId"]).startswith(">gfp")


def test_idempotency_key_returns_same_job(store):
    calls: list[str] = []
    _, first = post(store, calls, headers={"idempotency-key": "abc"})
    _, second = post(store, calls, headers={"idempotency-key": "abc"})
    assert first["jobId"] == second["jobId"]
    assert second["deduplicated"] is True
    assert len(calls) == 1


def test_content_hash_deduplicates_without_a_key(store):
    calls: list[str] = []
    _, first = post(store, calls)
    _, second = post(store, calls)
    assert first["jobId"] == second["jobId"]
    assert len(calls) == 1


def test_invalid_fasta_returns_400(store):
    calls: list[str] = []
    with pytest.raises(service.ApiError) as exc:
        post(store, calls, {"fasta": ">bad\nACGTXYZ\n"})
    assert exc.value.code == "INVALID_FASTA"
    assert exc.value.status == 400
    assert calls == []


def test_sequence_too_long_returns_413(store):
    calls: list[str] = []
    with pytest.raises(service.ApiError) as exc:
        post(store, calls, {"fasta": ">long\n" + "ACGT" * 3000 + "\n"})
    assert exc.value.code == "SEQUENCE_TOO_LONG"
    assert exc.value.status == 413


def test_total_too_long_returns_413(store):
    calls: list[str] = []
    body = "".join(f">s{i}\n{'ACGT' * 2500}\n" for i in range(6))  # 60,000 nt
    with pytest.raises(service.ApiError) as exc:
        post(store, calls, {"fasta": body})
    assert exc.value.code == "TOTAL_TOO_LONG"


def test_body_too_large_returns_413(store):
    body = b"x" * (200 * 1024 + 1)
    with pytest.raises(service.ApiError) as exc:
        service.create_job(raw_body=body, headers={}, store=store, invoker=lambda j: None)
    assert exc.value.code == "BODY_TOO_LARGE"


def test_missing_fasta_returns_400(store):
    calls: list[str] = []
    with pytest.raises(service.ApiError) as exc:
        post(store, calls, {"filename": "empty"})
    assert exc.value.code == "INVALID_FASTA"


def test_daily_cap(store, monkeypatch):
    monkeypatch.setattr(store_module, "DAILY_JOB_CAP", 2)
    calls: list[str] = []
    for index in range(2):
        # Distinct sequences (not just distinct headers) so the content hash differs.
        body = {"fasta": f">gfp{index}\n{GFP}{'A' * (index + 1)}\n"}
        post(store, calls, body)
    with pytest.raises(service.ApiError) as exc:
        post(store, calls, {"fasta": f">different\n{GFP}AAAA\n"})
    assert exc.value.code == "DAILY_CAP_REACHED"
    assert exc.value.status == 429


def test_stale_queued_job_becomes_failed(store):
    calls: list[str] = []
    _, body = post(store, calls)
    old = (datetime.now(UTC) - timedelta(seconds=301)).isoformat().replace("+00:00", "Z")
    store.update_job(body["jobId"], createdAt=old)
    payload = service.get_job(job_id=body["jobId"], store=store)
    assert payload["status"] == "FAILED"
    assert payload["error"]["code"] == "INVOKE_LOST"


def test_stale_running_job_becomes_failed(store):
    calls: list[str] = []
    _, body = post(store, calls)
    old = (datetime.now(UTC) - timedelta(seconds=331)).isoformat().replace("+00:00", "Z")
    job = store.get_job(body["jobId"])
    job["status"] = "RUNNING"
    job["createdAt"] = old
    job["updatedAt"] = old
    store._write_json(store._job_path(body["jobId"]), job)
    payload = service.get_job(job_id=body["jobId"], store=store)
    assert payload["status"] == "FAILED"
    assert payload["error"]["code"] == "STALE_TIMEOUT"


def test_unknown_job_returns_404(store):
    with pytest.raises(service.ApiError) as exc:
        service.get_job(job_id="nope", store=store)
    assert exc.value.code == "JOB_NOT_FOUND"
    assert exc.value.status == 404


def test_report_pending_returns_409(store):
    calls: list[str] = []
    _, body = post(store, calls)
    with pytest.raises(service.ApiError) as exc:
        service.get_report(job_id=body["jobId"], store=store)
    assert exc.value.code == "REPORT_NOT_READY"
    assert exc.value.status == 409


def test_client_scoped_hash_does_not_cross_dedupe(store):
    calls: list[str] = []
    body = {"filename": "gfp.fasta", "fasta": FASTA, "clientId": "client-a"}
    _, first = post(store, calls, body)
    _, second = post(store, calls, body)
    assert first["jobId"] == second["jobId"]
    _, third = post(store, calls, {**body, "clientId": "client-b"})
    assert third["jobId"] != first["jobId"]
    assert len(calls) == 2


def test_failed_duplicate_requires_a_new_key(store):
    calls: list[str] = []
    body = {"filename": "gfp.fasta", "fasta": FASTA, "clientId": "client-fail"}
    _, first = post(store, calls, body)
    store.update_job(first["jobId"], status="FAILED", error={"code": "INTERNAL", "message": "x"})
    with pytest.raises(service.ApiError) as exc:
        post(store, calls, body)
    assert exc.value.code == "RETRY_WITH_NEW_KEY"
    assert exc.value.status == 409
    _, retry = post(store, calls, {**body, "clientId": "client-fail-2"})
    assert retry["jobId"] != first["jobId"]


def test_ready_report_returns_url(store):
    calls: list[str] = []
    _, body = post(store, calls)
    store.put_report(body["jobId"], b"%PDF-1.4 test")
    store.update_job(body["jobId"], report={"status": "READY"})
    payload = service.get_report(job_id=body["jobId"], store=store)
    assert payload["expiresIn"] == 900
    assert body["jobId"] in payload["url"]


def test_done_job_includes_result(store):
    calls: list[str] = []
    _, body = post(store, calls)
    result = {"schemaVersion": "1.0", "verdict": "BLOCK", "riskScore": 0.9}
    store.put_result(body["jobId"], result)
    store.update_job(body["jobId"], status="DONE", stage="REPORTING")
    payload = service.get_job(job_id=body["jobId"], store=store)
    assert payload["result"]["verdict"] == "BLOCK"


def test_health_reports_checks(store):
    status, payload = service.health(store)
    assert status in (200, 503)
    assert set(payload["checks"]) == {"dynamodb", "s3", "models"}
