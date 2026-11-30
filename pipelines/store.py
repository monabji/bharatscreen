"""Job store: DynamoDB + S3 in AWS, file-backed locally.

The local store mirrors the DynamoDB contract (transactional idempotency, daily counter, TTL
semantics) closely enough that the same API service code runs in both modes.
"""

from __future__ import annotations

import json
import os
import threading
import time
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path

from pipelines.common.config import (
    DAILY_COUNTER_TTL_SECONDS,
    DAILY_JOB_CAP,
    DATA_BUCKET,
    IDEMPOTENCY_TTL_SECONDS,
    JOB_TTL_SECONDS,
    JOBS_TABLE,
    KEY_REPORT,
    KEY_RESULT,
    KEY_UPLOAD,
    LOCAL_MODE,
    MODEL_DIR,
    MODEL_VERSION,
    PUBLIC_API_BASE_URL,
    REPORT_URL_TTL_SECONDS,
    VAR_DIR,
)


class DailyCapError(RuntimeError):
    pass


def _dynamo_safe(value: object) -> object:
    """Convert floats to Decimal for DynamoDB.

    boto3 refuses Python floats ("Float types are not supported"). Scores,
    percentages and timings are floats everywhere else in the pipeline, so the
    conversion happens at the store boundary instead of in every caller.
    """
    if isinstance(value, float):
        return Decimal(str(value))
    if isinstance(value, dict):
        return {key: _dynamo_safe(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_dynamo_safe(item) for item in value]
    return value


class StoreError(RuntimeError):
    pass


def now_iso() -> str:
    return datetime.now(UTC).isoformat(timespec="microseconds").replace("+00:00", "Z")


def now_epoch() -> int:
    return int(time.time())


def _ttl_job() -> int:
    return now_epoch() + JOB_TTL_SECONDS


def _ttl_idem() -> int:
    return now_epoch() + IDEMPOTENCY_TTL_SECONDS


def today() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%d")


class LocalStore:
    """File-backed store for local development and the demo fallback."""

    def __init__(self, root: Path = VAR_DIR):
        self.root = Path(root)
        for sub in ("jobs", "uploads", "intermediate", "results", "reports", "idem", "hash", "daily"):
            (self.root / sub).mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()

    # -- files ------------------------------------------------------------
    def _write_json(self, path: Path, payload: dict) -> None:
        tmp = path.with_suffix(path.suffix + ".tmp")
        tmp.write_text(json.dumps(payload, default=str), encoding="utf-8")
        os.replace(tmp, path)

    def _read_json(self, path: Path) -> dict | None:
        if not path.exists():
            return None
        return json.loads(path.read_text(encoding="utf-8"))

    def _job_path(self, job_id: str) -> Path:
        return self.root / "jobs" / f"{job_id}.json"

    # -- contract ---------------------------------------------------------
    def get_job(self, job_id: str) -> dict | None:
        with self._lock:
            job = self._read_json(self._job_path(job_id))
        if job:
            job.pop("pk", None)
            job.pop("sk", None)
        return job

    def create_job(
        self,
        *,
        job_id: str,
        fasta: str,
        filename: str,
        input_hash: str,
        client_key: str | None,
        client_id: str,
        input_meta: dict,
        versions: dict,
        ttl: int | None = None,
    ) -> tuple[dict, bool]:
        with self._lock:
            if client_key:
                pointer = self._read_json(self.root / "idem" / f"{client_key}.json")
                if pointer and pointer.get("expires", 0) > now_epoch():
                    existing = self.get_job(pointer["jobId"])
                    if existing:
                        return existing, False
            pointer = self._read_json(self.root / "hash" / f"{client_id}-{input_hash}.json")
            if pointer and pointer.get("expires", 0) > now_epoch():
                existing = self.get_job(pointer["jobId"])
                if existing:
                    return existing, False

            daily_path = self.root / "daily" / f"{today()}.json"
            counter = self._read_json(daily_path) or {"count": 0, "expires": now_epoch() + DAILY_COUNTER_TTL_SECONDS}
            if counter["count"] >= DAILY_JOB_CAP:
                raise DailyCapError(f"daily job cap of {DAILY_JOB_CAP} reached")
            counter["count"] += 1
            counter["expires"] = now_epoch() + DAILY_COUNTER_TTL_SECONDS
            self._write_json(daily_path, counter)

            created = now_iso()
            job = {
                "jobId": job_id,
                "status": "QUEUED",
                "stage": "QUEUED",
                "createdAt": created,
                "updatedAt": created,
                "ttl": ttl or _ttl_job(),
                "inputHash": input_hash,
                "input": input_meta,
                "summary": None,
                "branches": {
                    "homology": {"status": "PENDING", "ms": None},
                    "function": {"status": "PENDING", "ms": None},
                },
                "report": {"status": "PENDING"},
                "s3": {
                    "input": KEY_UPLOAD.format(job_id=job_id),
                    "result": KEY_RESULT.format(job_id=job_id),
                    "report": KEY_REPORT.format(job_id=job_id),
                },
                "versions": versions,
                "error": None,
            }
            self._write_json(self._job_path(job_id), job)
            (self.root / "uploads" / f"{job_id}.fasta").write_text(fasta, encoding="utf-8")
            if client_key:
                self._write_json(
                    self.root / "idem" / f"{client_key}.json",
                    {"jobId": job_id, "expires": _ttl_idem()},
                )
            self._write_json(
                self.root / "hash" / f"{client_id}-{input_hash}.json",
                {"jobId": job_id, "expires": _ttl_idem()},
            )
            return job, True

    def update_job(
        self,
        job_id: str,
        *,
        _guard_status: tuple[str, ...] | None = None,
        _guard_updated_at: str | None = None,
        **updates,
    ) -> dict:
        with self._lock:
            job = self._read_json(self._job_path(job_id))
            if not job:
                raise StoreError(f"job {job_id} not found")
            if _guard_status is not None and job.get("status") not in _guard_status:
                return job
            if _guard_updated_at is not None and job.get("updatedAt") != _guard_updated_at:
                return job
            for key, value in updates.items():
                if isinstance(value, dict) and isinstance(job.get(key), dict):
                    job[key].update(value)
                else:
                    job[key] = value
            job["updatedAt"] = now_iso()
            self._write_json(self._job_path(job_id), job)
            return job

    def put_upload(self, job_id: str, fasta: str) -> None:
        with self._lock:
            (self.root / "uploads" / f"{job_id}.fasta").write_text(fasta, encoding="utf-8")

    def get_upload(self, job_id: str) -> str:
        path = self.root / "uploads" / f"{job_id}.fasta"
        if not path.exists():
            raise StoreError(f"upload for {job_id} not found")
        return path.read_text(encoding="utf-8")

    def put_intermediate(self, job_id: str, name: str, payload: dict) -> None:
        directory = self.root / "intermediate" / job_id
        directory.mkdir(parents=True, exist_ok=True)
        self._write_json(directory / f"{name}.json", payload)

    def put_result(self, job_id: str, payload: dict) -> None:
        self._write_json(self.root / "results" / f"{job_id}.json", payload)

    def get_result(self, job_id: str) -> dict | None:
        return self._read_json(self.root / "results" / f"{job_id}.json")

    def put_report(self, job_id: str, pdf: bytes) -> None:
        (self.root / "reports" / f"{job_id}.pdf").write_bytes(pdf)

    def report_path(self, job_id: str) -> Path:
        return self.root / "reports" / f"{job_id}.pdf"

    def presign_report(self, job_id: str) -> str | None:
        if not self.report_path(job_id).exists():
            return None
        base = PUBLIC_API_BASE_URL.rstrip("/")
        return f"{base}/reports/{job_id}.pdf"

    def health(self) -> dict:
        checks = {"dynamodb": "ok", "s3": "ok", "models": "ok"}
        try:
            probe = self.root / "jobs" / ".health"
            probe.write_text("ok", encoding="utf-8")
            probe.unlink()
        except OSError:
            checks["dynamodb"] = "fail"
            checks["s3"] = "fail"
        if not (MODEL_DIR / "model_manifest.json").exists():
            checks["models"] = "fail"
        return checks


class DynamoStore:
    """DynamoDB + S3 store used by the Lambdas."""

    def __init__(self, table: str = JOBS_TABLE, bucket: str = DATA_BUCKET):
        import boto3

        self.table_name = table
        self.bucket = bucket
        self.ddb = boto3.resource("dynamodb")
        self.table = self.ddb.Table(table)
        self.s3 = boto3.client("s3")

    def get_job(self, job_id: str) -> dict | None:
        response = self.table.get_item(
            Key={"pk": f"JOB#{job_id}", "sk": "META"}, ConsistentRead=True
        )
        item = response.get("Item")
        if not item:
            return None
        item.pop("pk", None)
        item.pop("sk", None)
        return item

    def create_job(
        self,
        *,
        job_id: str,
        fasta: str,
        filename: str,
        input_hash: str,
        client_key: str | None,
        client_id: str,
        input_meta: dict,
        versions: dict,
        ttl: int | None = None,
    ) -> tuple[dict, bool]:
        from botocore.exceptions import ClientError

        created = now_iso()
        job = {
            "pk": f"JOB#{job_id}",
            "sk": "META",
            "jobId": job_id,
            "status": "QUEUED",
            "stage": "QUEUED",
            "createdAt": created,
            "updatedAt": created,
            "ttl": ttl or _ttl_job(),
            "inputHash": input_hash,
            "input": input_meta,
            "summary": None,
            "branches": {
                "homology": {"status": "PENDING", "ms": None},
                "function": {"status": "PENDING", "ms": None},
            },
            "report": {"status": "PENDING"},
            "s3": {
                "input": KEY_UPLOAD.format(job_id=job_id),
                "result": KEY_RESULT.format(job_id=job_id),
                "report": KEY_REPORT.format(job_id=job_id),
            },
            "versions": versions,
            "error": None,
        }
        items = [
            {
                "Put": {
                    "TableName": self.table_name,
                    "Item": _dynamo_safe(job),
                    "ConditionExpression": "attribute_not_exists(pk)",
                }
            },
            {
                "Put": {
                    "TableName": self.table_name,
                    "Item": {
                        "pk": f"HASH#{client_id}#{input_hash}",
                        "sk": "META",
                        "jobId": job_id,
                        "ttl": _ttl_idem(),
                    },
                    "ConditionExpression": "attribute_not_exists(pk) OR #ttl < :now",
                    "ExpressionAttributeNames": {"#ttl": "ttl"},
                    "ExpressionAttributeValues": {":now": now_epoch()},
                }
            },
            {
                "Update": {
                    "TableName": self.table_name,
                    "Key": {"pk": f"DAILY#{today()}", "sk": "META"},
                    "UpdateExpression": "ADD #count :one SET #ttl = :ttl",
                    "ConditionExpression": "attribute_not_exists(pk) OR #count < :cap",
                    "ExpressionAttributeNames": {"#count": "count", "#ttl": "ttl"},
                    "ExpressionAttributeValues": {
                        ":one": 1,
                        ":ttl": now_epoch() + DAILY_COUNTER_TTL_SECONDS,
                        ":cap": DAILY_JOB_CAP,
                    },
                }
            },
        ]
        if client_key:
            items.insert(
                1,
                {
                    "Put": {
                        "TableName": self.table_name,
                        "Item": {
                            "pk": f"IDEM#{client_key}",
                            "sk": "META",
                            "jobId": job_id,
                            "ttl": _ttl_idem(),
                        },
                        "ConditionExpression": "attribute_not_exists(pk) OR #ttl < :now",
                        "ExpressionAttributeNames": {"#ttl": "ttl"},
                        "ExpressionAttributeValues": {":now": now_epoch()},
                    }
                },
            )
        self.s3.put_object(
            Bucket=self.bucket,
            Key=KEY_UPLOAD.format(job_id=job_id),
            Body=fasta.encode("utf-8"),
            ContentType="text/plain; charset=utf-8",
            ServerSideEncryption="AES256",
        )
        try:
            self.ddb.meta.client.transact_write_items(TransactItems=items)
        except ClientError as exc:
            code = exc.response.get("Error", {}).get("Code", "")
            if code in ("TransactionCanceledException", "ConditionalCheckFailedException"):
                for pointer_key in (
                    f"IDEM#{client_key}" if client_key else None,
                    f"HASH#{client_id}#{input_hash}",
                ):
                    if not pointer_key:
                        continue
                    pointer = self.table.get_item(Key={"pk": pointer_key, "sk": "META"}).get("Item")
                    if pointer and int(pointer.get("ttl", 0)) > now_epoch():
                        existing = self.get_job(pointer["jobId"])
                        if existing:
                            return existing, False
                counter = self.table.get_item(
                    Key={"pk": f"DAILY#{today()}", "sk": "META"}
                ).get("Item", {})
                if int(counter.get("count", 0)) >= DAILY_JOB_CAP:
                    raise DailyCapError(f"daily job cap of {DAILY_JOB_CAP} reached") from exc
            raise

        job.pop("pk", None)
        job.pop("sk", None)
        return job, True

    def update_job(
        self,
        job_id: str,
        *,
        _guard_status: tuple[str, ...] | None = None,
        _guard_updated_at: str | None = None,
        **updates,
    ) -> dict:
        from botocore.exceptions import ClientError

        names: dict[str, str] = {}
        values: dict[str, object] = {}
        sets: list[str] = []
        for key, value in updates.items():
            if key in ("branches", "report") and isinstance(value, dict):
                for sub_key, sub_value in value.items():
                    names[f"#{key}{sub_key}"] = sub_key
                    names[f"#{key}"] = key
                    values[f":{key}{sub_key}"] = _dynamo_safe(sub_value)
                    sets.append(f"#{key}.#{key}{sub_key} = :{key}{sub_key}")
                continue
            names[f"#{key}"] = key
            values[f":{key}"] = _dynamo_safe(value)
            sets.append(f"#{key} = :{key}")
        names["#updatedAt"] = "updatedAt"
        values[":updatedAt"] = now_iso()
        sets.append("#updatedAt = :updatedAt")
        kwargs: dict[str, object] = {
            "Key": {"pk": f"JOB#{job_id}", "sk": "META"},
            "UpdateExpression": "SET " + ", ".join(sets),
            "ExpressionAttributeNames": names,
            "ExpressionAttributeValues": values,
        }
        conditions: list[str] = []
        if _guard_status is not None:
            placeholders = []
            for index, status in enumerate(_guard_status):
                key = f":guard{index}"
                values[key] = status
                placeholders.append(key)
            conditions.append("#status IN (" + ", ".join(placeholders) + ")")
            names["#status"] = "status"
        if _guard_updated_at is not None:
            conditions.append("#updatedAt = :expectedUpdatedAt")
            values[":expectedUpdatedAt"] = _guard_updated_at
        if conditions:
            kwargs["ConditionExpression"] = " AND ".join(conditions)
        kwargs["ReturnValues"] = "ALL_NEW"
        try:
            response = self.table.update_item(**kwargs)
        except ClientError as exc:
            if exc.response.get("Error", {}).get("Code") == "ConditionalCheckFailedException":
                return self.get_job(job_id) or {}
            raise
        item = dict(response.get("Attributes") or {})
        item.pop("pk", None)
        item.pop("sk", None)
        return item

    def put_upload(self, job_id: str, fasta: str) -> None:
        self.s3.put_object(
            Bucket=self.bucket,
            Key=KEY_UPLOAD.format(job_id=job_id),
            Body=fasta.encode("utf-8"),
            ServerSideEncryption="AES256",
        )

    def get_upload(self, job_id: str) -> str:
        response = self.s3.get_object(Bucket=self.bucket, Key=KEY_UPLOAD.format(job_id=job_id))
        return response["Body"].read().decode("utf-8")

    def put_intermediate(self, job_id: str, name: str, payload: dict) -> None:
        self.s3.put_object(
            Bucket=self.bucket,
            Key=f"intermediate/{job_id}/{name}.json",
            Body=json.dumps(payload, default=str).encode("utf-8"),
            ContentType="application/json",
            ServerSideEncryption="AES256",
        )

    def put_result(self, job_id: str, payload: dict) -> None:
        self.s3.put_object(
            Bucket=self.bucket,
            Key=KEY_RESULT.format(job_id=job_id),
            Body=json.dumps(payload, default=str).encode("utf-8"),
            ContentType="application/json",
            ServerSideEncryption="AES256",
        )

    def get_result(self, job_id: str) -> dict | None:
        from botocore.exceptions import ClientError

        try:
            response = self.s3.get_object(Bucket=self.bucket, Key=KEY_RESULT.format(job_id=job_id))
        except ClientError:
            return None
        return json.loads(response["Body"].read().decode("utf-8"))

    def put_report(self, job_id: str, pdf: bytes) -> None:
        self.s3.put_object(
            Bucket=self.bucket,
            Key=KEY_REPORT.format(job_id=job_id),
            Body=pdf,
            ContentType="application/pdf",
            ServerSideEncryption="AES256",
        )

    def presign_report(self, job_id: str) -> str | None:
        from botocore.exceptions import ClientError

        key = KEY_REPORT.format(job_id=job_id)
        try:
            self.s3.head_object(Bucket=self.bucket, Key=key)
        except ClientError:
            return None
        return self.s3.generate_presigned_url(
            "get_object",
            Params={"Bucket": self.bucket, "Key": key},
            ExpiresIn=REPORT_URL_TTL_SECONDS,
        )

    def health(self) -> dict:
        checks = {"dynamodb": "ok", "s3": "ok", "models": "ok"}
        try:
            # A single GetItem proves table access without needing DescribeTable.
            self.table.get_item(Key={"pk": "HEALTH#probe", "sk": "META"})
        except Exception:
            checks["dynamodb"] = "fail"
        try:
            self.s3.head_object(
                Bucket=self.bucket, Key=f"models/{MODEL_VERSION}/manifest.json"
            )
        except Exception:
            checks["s3"] = "fail"
            checks["models"] = "fail"
        return checks


def get_store():
    if not LOCAL_MODE and JOBS_TABLE and DATA_BUCKET:
        return DynamoStore()
    return LocalStore()
