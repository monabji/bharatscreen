"""Local store contract tests: guards, client-scoped hashes, terminal writes."""

from __future__ import annotations

from pipelines.store import LocalStore


def make(store: LocalStore, job_id: str = "j1", client_id: str = "client-a"):
    job, created = store.create_job(
        job_id=job_id,
        fasta=">x\nACGTACGTACGTACGTACGTACGTACGTACGT\n",
        filename="x.fasta",
        input_hash="hash-1",
        client_key=None,
        client_id=client_id,
        input_meta={"filename": "x.fasta", "lengthNt": 32, "sequenceCount": 1, "inputHash": "hash-1"},
        versions={},
    )
    return job, created


def test_hash_pointer_is_client_scoped(tmp_path):
    store = LocalStore(tmp_path)
    _, created_a = make(store, "j1", "client-a")
    _, created_b = make(store, "j2", "client-b")
    assert created_a is True
    assert created_b is True
    assert store.get_job("j1")["jobId"] == "j1"
    assert store.get_job("j2")["jobId"] == "j2"


def test_same_client_content_hash_deduplicates(tmp_path):
    store = LocalStore(tmp_path)
    first, created_a = make(store, "j1", "client-a")
    second, created_b = make(store, "j2", "client-a")
    assert created_a is True
    assert created_b is False
    assert second["jobId"] == first["jobId"]


def test_guard_status_blocks_terminal_overwrite(tmp_path):
    store = LocalStore(tmp_path)
    make(store, "j1")
    job = store.update_job("j1", _guard_status=("QUEUED",), status="RUNNING")
    assert job["status"] == "RUNNING"
    # A late pipeline write with a QUEUED-only guard must not change a RUNNING job.
    job = store.update_job("j1", _guard_status=("QUEUED",), status="DONE")
    assert job["status"] == "RUNNING"
    job = store.update_job("j1", _guard_status=("RUNNING",), status="DONE")
    assert job["status"] == "DONE"
    # A stale detector cannot fail a DONE job.
    job = store.update_job("j1", _guard_status=("RUNNING",), status="FAILED")
    assert job["status"] == "DONE"


def test_guard_updated_at_blocks_a_stale_reader(tmp_path):
    store = LocalStore(tmp_path)
    job, _ = make(store, "j1")
    old_updated_at = job["updatedAt"]
    store.update_job("j1", status="RUNNING")
    result = store.update_job(
        "j1",
        _guard_status=("RUNNING",),
        _guard_updated_at=old_updated_at,
        status="FAILED",
    )
    assert result["status"] == "RUNNING"


def test_terminal_report_write_is_not_guarded(tmp_path):
    store = LocalStore(tmp_path)
    make(store, "j1")
    store.update_job("j1", status="DONE", report={"status": "PENDING"})
    store.update_job("j1", report={"status": "READY"})
    assert store.get_job("j1")["report"]["status"] == "READY"


def test_expired_hash_pointer_allows_a_new_job(tmp_path):
    store = LocalStore(tmp_path)
    make(store, "j1", "client-a")
    pointer = tmp_path / "hash" / "client-a-hash-1.json"
    pointer.write_text('{"jobId": "j1", "expires": 0}', encoding="utf-8")
    _, created = make(store, "j2", "client-a")
    assert created is True
    assert store.get_job("j2")["jobId"] == "j2"
