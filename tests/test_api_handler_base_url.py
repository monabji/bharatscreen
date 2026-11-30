"""The API derives its public base URL from the request, not the template."""

from __future__ import annotations

from api import handler, service


def _event(domain: str, stage: str) -> dict:
    return {
        "rawPath": "/health",
        "requestContext": {
            "domainName": domain,
            "stage": stage,
            "http": {"method": "GET", "path": "/health"},
        },
    }


def test_default_stage_uses_bare_domain() -> None:
    handler.route(_event("abc123.execute-api.ap-southeast-2.amazonaws.com", "$default"))
    assert service.absolute("/jobs/1") == (
        "https://abc123.execute-api.ap-southeast-2.amazonaws.com/jobs/1"
    )


def test_named_stage_is_kept_in_the_path() -> None:
    handler.route(_event("abc123.execute-api.ap-southeast-2.amazonaws.com", "prod"))
    assert service.absolute("/jobs/1") == (
        "https://abc123.execute-api.ap-southeast-2.amazonaws.com/prod/jobs/1"
    )


def test_without_a_domain_the_configured_default_is_used(monkeypatch) -> None:
    monkeypatch.setattr(service, "PUBLIC_API_BASE_URL", "http://localhost:3001")
    handler.route({"rawPath": "/health", "requestContext": {}})
    assert service.absolute("/health") == "http://localhost:3001/health"
