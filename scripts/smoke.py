#!/usr/bin/env python3
"""End-to-end smoke test against a running API.

Usage: python scripts/smoke.py [base_url]
Default: http://localhost:3001
"""

from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EXAMPLES = ROOT / "frontend" / "public" / "data" / "examples"
BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3001").rstrip("/")
# A stable per-run client id with a fresh idempotency key per request, like the web
# client: identical content from the same client dedupes, so a rerun after a failure
# must not reuse the old key.
CLIENT_ID = f"smoke-{uuid.uuid4().hex[:12]}"


def request(method: str, path: str, body: dict | None = None) -> tuple[int, dict | bytes]:
    data = json.dumps(body).encode() if body is not None else None
    headers = {"content-type": "application/json"} if data else {}
    if method == "POST":
        headers["idempotency-key"] = uuid.uuid4().hex
    url = path if path.startswith(("http://", "https://")) else BASE + path
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            payload = response.read()
            if response.headers.get("content-type", "").startswith("application/json"):
                return response.status, json.loads(payload)
            return response.status, payload
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read() or b"{}")


def run_example(slug: str, expected: str) -> dict:
    payload = json.loads((EXAMPLES / f"{slug}.json").read_text(encoding="utf-8"))
    started = time.perf_counter()
    status, body = request(
        "POST",
        "/jobs",
        {"filename": f"{slug}.fasta", "fasta": payload["fasta"], "clientId": CLIENT_ID},
    )
    if status != 202:
        raise SystemExit(f"{slug}: POST returned {status}: {body}")
    job_id = body["jobId"]
    print(f"{slug}: queued {job_id}")
    while time.perf_counter() - started < 240:
        time.sleep(1.5)
        status, state = request("GET", f"/jobs/{job_id}")
        if status != 200:
            raise SystemExit(f"{slug}: poll returned {status}: {state}")
        if state["status"] in ("DONE", "FAILED"):
            break
    else:
        raise SystemExit(f"{slug}: timed out")
    elapsed = time.perf_counter() - started
    if state["status"] != "DONE":
        raise SystemExit(f"{slug}: {state['status']} {state.get('error')}")
    result = state["result"]
    verdict = result["verdict"]
    print(
        f"{slug}: {verdict} risk {result['riskScore']:.2f} toxin {result['function']['toxinScore']:.2f} "
        f"homology {result['homology']['maxToxinPctId']:.1f}% in {elapsed:.1f}s"
    )
    if verdict != expected:
        raise SystemExit(f"{slug}: expected {expected}, got {verdict}")
    status, report = request("GET", f"/jobs/{job_id}/report")
    if status != 200:
        raise SystemExit(f"{slug}: report returned {status}: {report}")
    status, pdf = request("GET", report["url"])
    if status != 200 or not bytes(pdf).startswith(b"%PDF"):
        raise SystemExit(f"{slug}: not a valid PDF")
    print(f"{slug}: PDF {len(pdf):,} bytes")
    return {"slug": slug, "jobId": job_id, "verdict": verdict, "seconds": round(elapsed, 1)}


def main() -> int:
    status, health = request("GET", "/health")
    print(f"health: {status} {health}")
    if status != 200:
        raise SystemExit("health check failed")
    results = [run_example("gfp", "PASS"), run_example("recoded-toxin", "BLOCK")]
    print("\nSMOKE OK")
    for result in results:
        print(f"  {result['slug']:<16} {result['verdict']:<6} {result['seconds']:>6}s  {result['jobId']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
