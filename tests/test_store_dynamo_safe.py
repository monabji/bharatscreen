"""DynamoDB refuses Python floats; the store converts them at the boundary."""

from __future__ import annotations

from decimal import Decimal

import pytest

from pipelines import store as store_module


def test_floats_become_decimal_recursively() -> None:
    converted = store_module._dynamo_safe(
        {
            "riskScore": 0.99,
            "branches": {"homology": {"ms": 12.5}},
            "scores": [1.5, 2],
            "label": "BLOCK",
            "empty": None,
        }
    )
    assert converted == {
        "riskScore": Decimal("0.99"),
        "branches": {"homology": {"ms": Decimal("12.5")}},
        "scores": [Decimal("1.5"), 2],
        "label": "BLOCK",
        "empty": None,
    }


def _store_with_fake_table(captured: dict) -> store_module.DynamoStore:
    class FakeTable:
        def update_item(self, **kwargs):
            captured.update(kwargs)
            return {"Attributes": {}}

    store = store_module.DynamoStore.__new__(store_module.DynamoStore)
    store.table = FakeTable()
    store.table_name = "obex-jobs"
    store.bucket = "obex-data"
    return store


def test_update_job_sends_decimal_not_float() -> None:
    pytest.importorskip("botocore")  # only present where the AWS SDK is installed
    captured: dict = {}
    store = _store_with_fake_table(captured)

    store.update_job(
        "job-1",
        summary={"riskScore": 0.42, "verdict": "REVIEW"},
        branches={"homology": {"status": "DONE", "ms": 81.7}},
    )

    names = captured["ExpressionAttributeNames"]
    values = captured["ExpressionAttributeValues"]
    summary_name = next(name for name, key in names.items() if key == "summary")
    assert values[f":{summary_name.lstrip('#')}"] == {
        "riskScore": Decimal("0.42"),
        "verdict": "REVIEW",
    }
    ms_name = next(name for name, key in names.items() if key == "ms")
    assert values[f":{ms_name.lstrip('#')}"] == Decimal("81.7")
