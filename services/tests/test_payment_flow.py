"""Unit & in-process integration tests for KuberPay backend APIs and fault modes."""

from __future__ import annotations

import os

os.environ["DISABLE_OTLP_EXPORT"] = "true"
os.environ["DISABLE_HEARTBEAT"] = "true"

from fastapi.testclient import TestClient

from services.fraud_check.app import app as fraud_app
from services.ledger_service.app import app as ledger_app
from services.payment_gateway import app as pg_module


class _MockAsyncClient:
    """Routes payment-gateway httpx calls in-process to fraud-check and ledger-service."""

    def __init__(self, *args, **kwargs) -> None:
        self._fraud = TestClient(fraud_app)
        self._ledger = TestClient(ledger_app)

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        return False

    async def post(self, url: str, json: dict, **kwargs):
        if "/fraud/score" in url:
            return self._fraud.post("/fraud/score", json=json)
        if "/ledger/record" in url:
            return self._ledger.post("/ledger/record", json=json)
        raise AssertionError(f"Unexpected URL: {url}")


def test_happy_payment_and_high_cardinality_metrics(monkeypatch) -> None:
    monkeypatch.setattr(pg_module.httpx, "AsyncClient", _MockAsyncClient)
    pg_client = TestClient(pg_module.app)
    ledger_client = TestClient(ledger_app)
    fraud_client = TestClient(fraud_app)

    pg_client.post("/admin/fault", json={"mode": "normal"})
    resp = pg_client.post(
        "/pay",
        json={
            "user_id": "usr_99991",
            "amount_inr": 1250.0,
            "corridor": "upi_collect",
            "merchant_tier": "retail",
            "merchant": "Metro Tea Corner",
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    tx_id = body["tx_id"]
    assert body["charged_inr"] == 1250.0
    assert body["settled_inr"] == 1250.0
    assert body["merchant"] == "Metro Tea Corner"

    # High-cardinality Track 2 traps remain intact for Alloy optimization demos
    metrics_text = pg_client.get("/metrics").text
    assert 'user_id="usr_99991"' in metrics_text
    assert "tx_id=" in metrics_text

    # Transaction appears in payment-gateway GET /transactions & detail endpoint
    tx_list = pg_client.get("/transactions", params={"q": tx_id}).json()
    assert tx_list["persistent"] is False
    assert any(row["tx_id"] == tx_id and row["payment_status"] == "success" for row in tx_list["transactions"])
    tx_detail = pg_client.get(f"/transactions/{tx_id}")
    assert tx_detail.status_code == 200
    assert tx_detail.json()["transaction"]["merchant"] == "Metro Tea Corner"

    # Ledger entry recorded cleanly and deduplicated on repeat call
    ledger_entry = ledger_client.get(f"/ledger/entries/{tx_id}")
    assert ledger_entry.status_code == 200
    assert ledger_entry.json()["entry"]["settled_inr"] == 1250.0
    dup_resp = ledger_client.post(
        "/ledger/record",
        json={
            "tx_id": tx_id,
            "user_id": "usr_99991",
            "charged_inr": 1250.0,
            "settled_inr": 1250.0,
            "corridor": "upi_collect",
        },
    )
    assert dup_resp.status_code == 200
    assert dup_resp.json()["duplicate"] is True

    # Fraud case created server-side with audit history
    case_resp = fraud_client.get(f"/fraud/cases/{tx_id}")
    assert case_resp.status_code == 200
    assert len(case_resp.json()["case"]["history"]) == 1


def test_silent_mismatch_and_settlement_reconciliation(monkeypatch) -> None:
    monkeypatch.setattr(pg_module.httpx, "AsyncClient", _MockAsyncClient)
    pg_client = TestClient(pg_module.app)
    ledger_client = TestClient(ledger_app)

    res_mode = pg_client.post("/admin/fault", json={"mode": "silent_mismatch"})
    assert res_mode.status_code == 200

    resp = pg_client.post("/pay", json={"user_id": "usr_88881", "amount_inr": 5000.0})
    assert resp.status_code == 200
    data = resp.json()
    tx_id = data["tx_id"]
    assert data["charged_inr"] == 5000.0
    assert data["settled_inr"] == 500.0
    assert data["mismatch"] is True

    metrics_text = pg_client.get("/metrics").text
    assert "fintech_silent_settlement_mismatch_total" in metrics_text

    settlements = ledger_client.get("/settlements", params={"status": "mismatch"}).json()
    assert settlements["persistent"] is False
    assert settlements["summary"]["mismatch_count"] >= 1
    assert any(row["tx_id"] == tx_id and row["delta_inr"] == -4500.0 for row in settlements["settlements"])

    rec_resp = ledger_client.post(
        f"/settlements/{tx_id}/reconcile",
        json={"resolution": "acknowledged", "note": "Verified 10x truncation fault", "operator": "Samyak"},
    )
    assert rec_resp.status_code == 200
    assert rec_resp.json()["settlement"]["reconciliation_status"] == "reviewed"

    pg_client.post("/admin/fault", json={"mode": "normal"})


def test_fraud_investigation_lifecycle_and_validation() -> None:
    fraud_client = TestClient(fraud_app)

    score_resp = fraud_client.post(
        "/fraud/score",
        json={
            "tx_id": "tx_fraud_case_01",
            "user_id": "usr_77701",
            "amount_inr": 24000.0,
            "merchant": "Apollo Cloud Tech",
        },
    )
    assert score_resp.status_code == 200
    scored = score_resp.json()
    assert scored["risk_score"] >= 0.5

    cases = fraud_client.get("/fraud/cases", params={"q": "tx_fraud_case_01"}).json()
    assert cases["total"] == 1

    patch_resp = fraud_client.patch(
        "/fraud/cases/tx_fraud_case_01",
        json={"status": "escalated", "note": "Manual hold for verification", "updated_by": "Samyak"},
    )
    assert patch_resp.status_code == 200
    updated_case = patch_resp.json()["case"]
    assert updated_case["investigation_status"] == "escalated"
    assert len(updated_case["history"]) == 2

    # Missing case returns 404, invalid status returns 422
    assert fraud_client.get("/fraud/cases/nonexistent_tx").status_code == 404
    assert (
        fraud_client.patch("/fraud/cases/tx_fraud_case_01", json={"status": "bogus"}).status_code
        == 422
    )


def test_gateway_503_recorded_as_failed_and_invalid_inputs(monkeypatch) -> None:
    monkeypatch.setattr(pg_module.httpx, "AsyncClient", _MockAsyncClient)
    monkeypatch.setattr(pg_module.random, "random", lambda: 0.1)
    pg_client = TestClient(pg_module.app)

    pg_client.post("/admin/fault", json={"mode": "gateway_503"})
    fail_resp = pg_client.post(
        "/pay",
        json={"user_id": "usr_50300", "amount_inr": 990.0, "merchant": "Urban Brew Cafe"},
    )
    assert fail_resp.status_code == 503
    pg_client.post("/admin/fault", json={"mode": "normal"})

    failed_rows = pg_client.get("/transactions", params={"status": "failed"}).json()["transactions"]
    assert any(r["user_id"] == "usr_50300" and r["status_code"] == 503 for r in failed_rows)

    # Validation errors
    assert pg_client.post("/pay", json={"user_id": "", "amount_inr": 100}).status_code == 422
    assert pg_client.post("/pay", json={"user_id": "usr_1", "amount_inr": -5}).status_code == 422


def test_invalid_fault_mode_rejected() -> None:
    client = TestClient(pg_module.app)
    resp = client.post("/admin/fault", json={"mode": "nonexistent"})
    assert resp.status_code == 400
