"""API Lambda entry point.

Phase 0 scope: the health endpoint, which is the deploy smoke test. Job routes land in Phase 4.
The handler is deliberately import-light so cold starts stay fast; heavier modules are imported
inside the routes that need them.
"""

from __future__ import annotations

import json
import os
import time
from typing import Any

VERSION = "0.1.0"
STARTED_AT = time.time()


def _response(status: int, body: dict[str, Any], origin: str | None = None) -> dict[str, Any]:
    allow = origin or os.environ.get("ALLOWED_ORIGIN", "*")
    return {
        "statusCode": status,
        "headers": {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "no-store",
            "access-control-allow-origin": allow,
            "access-control-allow-headers": "content-type",
            "access-control-allow-methods": "GET,POST,OPTIONS",
        },
        "body": json.dumps(body, default=str),
    }


def route(event: dict[str, Any]) -> dict[str, Any]:
    method = (event.get("requestContext", {}).get("http", {}).get("method") or "GET").upper()
    path = event.get("rawPath") or "/"
    if method == "OPTIONS":
        return _response(204, {})
    if path.rstrip("/") in ("", "/health") and method == "GET":
        return _response(
            200,
            {
                "status": "ok",
                "service": "bharatscreen",
                "version": VERSION,
                "uptime_s": round(time.time() - STARTED_AT, 1),
                "stage": os.environ.get("STAGE", "local"),
            },
        )
    return _response(404, {"error": "not_found", "message": f"No route for {method} {path}"})


def api_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """AWS Lambda entry point (payload format v2)."""
    try:
        return route(event or {})
    except Exception as exc:  # fail closed, never leak a stack trace to the client
        return _response(500, {"error": "internal_error", "message": str(exc)})


def health_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Legacy alias kept so both handler names stay deployable."""
    return api_handler(event, context)
