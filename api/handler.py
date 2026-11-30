"""API Lambda entry point (API Gateway HTTP API payload v2)."""

from __future__ import annotations

import base64
import json
import os
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from api import service
from pipelines.common.config import ALLOWED_ORIGIN
from pipelines.store import get_store

_STORE = None


def _store():
    global _STORE
    if _STORE is None:
        _STORE = get_store()
    return _STORE


def _invoke_pipeline(job_id: str) -> None:
    import boto3

    function_name = os.environ.get("PIPELINE_FUNCTION_NAME", "")
    if not function_name:
        raise RuntimeError("PIPELINE_FUNCTION_NAME is not set")
    client = boto3.client("lambda")
    response = client.invoke(
        FunctionName=function_name,
        InvocationType="Event",
        Payload=json.dumps({"jobId": job_id}).encode("utf-8"),
    )
    if response.get("StatusCode") not in (202, 200):
        raise RuntimeError(f"pipeline invoke returned {response.get('StatusCode')}")


def _headers() -> dict[str, str]:
    return {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "access-control-allow-origin": ALLOWED_ORIGIN,
        "access-control-allow-headers": "content-type, idempotency-key",
        "access-control-allow-methods": "GET,POST,OPTIONS",
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
    }


def _json_default(value: Any) -> Any:
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return str(value)


def _response(status: int, payload: dict) -> dict[str, Any]:
    return {
        "statusCode": status,
        "headers": _headers(),
        "body": json.dumps(payload, default=_json_default),
    }


def _request_base_url(event: dict[str, Any]) -> str | None:
    """Build the public base URL from the API Gateway event.

    The API cannot reference its own HTTP API in the template (that is a
    CloudFormation cycle), so the base URL is taken from the request context.
    """
    request_context = event.get("requestContext") or {}
    domain = request_context.get("domainName")
    if not domain:
        return None
    stage = request_context.get("stage")
    base = f"https://{domain}"
    if stage and stage not in ("$default", ""):
        base = f"{base}/{stage}"
    return base


def route(event: dict[str, Any]) -> dict[str, Any]:
    base_url = _request_base_url(event)
    if base_url:
        service.PUBLIC_API_BASE_URL = base_url
    http = event.get("requestContext", {}).get("http", {})
    method = (http.get("method") or event.get("httpMethod") or "GET").upper()
    path = event.get("rawPath") or event.get("path") or "/"
    if method == "OPTIONS":
        return _response(204, {})
    if path.endswith("/health") and method == "GET":
        status, payload = service.health(_store())
        return _response(status, payload)

    body = event.get("body") or ""
    if event.get("isBase64Encoded"):
        body = base64.b64decode(body).decode("utf-8", errors="replace")
    headers = {key.lower(): value for key, value in (event.get("headers") or {}).items()}

    parts = [part for part in path.split("/") if part]
    try:
        if method == "POST" and parts and parts[-1] == "jobs":
            status, payload = service.create_job(
                raw_body=body.encode("utf-8"),
                headers=headers,
                store=_store(),
                invoker=_invoke_pipeline,
            )
            return _response(status, payload)
        if method == "GET" and len(parts) >= 2 and parts[-2] == "jobs":
            return _response(200, service.get_job(job_id=parts[-1], store=_store()))
        if method == "GET" and len(parts) >= 3 and parts[-3] == "jobs" and parts[-1] == "report":
            return _response(200, service.get_report(job_id=parts[-2], store=_store()))
        return _response(404, {"error": "NOT_FOUND", "message": f"No route for {method} {path}"})
    except service.ApiError as exc:
        return _response(exc.status, exc.as_dict())
    except Exception:  # noqa: BLE001 - never leak a stack trace
        return _response(500, {"error": "INTERNAL", "message": "Internal error."})


def api_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    return route(event or {})


def health_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    return api_handler(event, context)
