"""Payment Gateway microservice (port 8011) with triggerable fintech faults.

Note on persistence: recent transaction attempts (including failed 5xx and silent
mismatch runs) are held in a bounded in-memory deque (max 500 transactions) and reset
when the service restarts.
"""

from __future__ import annotations

import asyncio
import os
import random
import threading
import time
import uuid
from collections import deque
from contextlib import asynccontextmanager
from datetime import datetime, timezone

import httpx
from fastapi import FastAPI, HTTPException, Query
from opentelemetry import trace
from pydantic import BaseModel, Field

from services.common.telemetry import (
    FINTECH_ACTIVE_FAULT_GAUGE,
    FINTECH_SILENT_MISMATCH_TOTAL,
    emit_noisy_request_logs,
    record_high_cardinality_metric,
    setup_telemetry,
    start_debug_heartbeat,
)

SERVICE_NAME = "payment-gateway"
FRAUD_URL = os.getenv("FRAUD_SERVICE_URL", "http://fraud-check:8013")
LEDGER_URL = os.getenv("LEDGER_SERVICE_URL", "http://ledger-service:8012")
VALID_MODES = ("normal", "gateway_503", "slow_settlement", "silent_mismatch", "fraud_timeout")
MAX_TX_HISTORY = 500
STORAGE_DESCRIPTION = (
    "In-memory bounded deque (max 500 recent payment attempts); resets on container restart."
)

DEFAULT_MERCHANT_BY_TIER = {
    "enterprise": "Apollo Cloud Tech",
    "smb": "Urban Brew Cafe",
    "retail": "FreshBasket Mart",
}

fault_state: dict[str, str] = {"mode": os.getenv("INITIAL_FAULT_MODE", "normal")}
tracer = trace.get_tracer(SERVICE_NAME)

_tx_lock = threading.Lock()
recent_transactions: deque[dict[str, object]] = deque(maxlen=MAX_TX_HISTORY)
tx_by_id: dict[str, dict[str, object]] = {}


class PayRequest(BaseModel):
    user_id: str = Field(min_length=1)
    amount_inr: float = Field(gt=0)
    corridor: str = "upi_collect"
    merchant_tier: str = "retail"
    merchant: str | None = None
    customer_email: str = "user@example.in"
    card_last4: str = "4242"


class FaultModeRequest(BaseModel):
    mode: str


def _current_trace_id() -> str:
    span = trace.get_current_span()
    ctx = span.get_span_context() if span else None
    if ctx and ctx.is_valid:
        return f"{ctx.trace_id:032x}"
    return "0" * 32


def _store_tx_locked(record: dict[str, object]) -> None:
    tx_id = str(record["tx_id"])
    if len(recent_transactions) == recent_transactions.maxlen and recent_transactions:
        evicted = recent_transactions.popleft()
        tx_by_id.pop(str(evicted["tx_id"]), None)
    recent_transactions.append(record)
    tx_by_id[tx_id] = record


def _record_transaction(record: dict[str, object]) -> None:
    with _tx_lock:
        _store_tx_locked(record)


@asynccontextmanager
async def lifespan(_: FastAPI):
    start_debug_heartbeat(log, SERVICE_NAME, interval_s=float(os.getenv("HEARTBEAT_INTERVAL_S", "2.0")))
    for m in VALID_MODES:
        FINTECH_ACTIVE_FAULT_GAUGE.labels(service=SERVICE_NAME, mode=m).set(
            1 if fault_state["mode"] == m else 0
        )
    yield


app = FastAPI(title="Fintech Payment Gateway", version="1.1.0", lifespan=lifespan)
log = setup_telemetry(app, SERVICE_NAME)


@app.get("/health")
def health() -> dict[str, object]:
    # Intentionally logs on every probe so Alloy log/trace filtering has real noise to drop.
    with _tx_lock:
        tracked = len(recent_transactions)
    log.debug("health_probe status=ok endpoint=/health service=%s", SERVICE_NAME)
    return {
        "status": "ok",
        "service": SERVICE_NAME,
        "mode": fault_state["mode"],
        "tracked_transactions": tracked,
        "persistent": False,
    }


@app.post("/admin/fault")
def set_fault_mode(body: FaultModeRequest) -> dict[str, str]:
    if body.mode not in VALID_MODES:
        raise HTTPException(status_code=400, detail=f"mode must be one of {VALID_MODES}")
    fault_state["mode"] = body.mode
    for m in VALID_MODES:
        FINTECH_ACTIVE_FAULT_GAUGE.labels(service=SERVICE_NAME, mode=m).set(1 if m == body.mode else 0)
    log.warning("fault_mode_changed service=%s mode=%s", SERVICE_NAME, body.mode)
    return {"service": SERVICE_NAME, "mode": fault_state["mode"]}


@app.post("/pay")
async def process_payment(req: PayRequest) -> dict[str, object]:
    t0 = time.perf_counter()
    tx_id = f"tx_{uuid.uuid4().hex[:12]}"
    req_id = f"req_{uuid.uuid4().hex[:10]}"
    mode = fault_state["mode"]
    merchant_name = (req.merchant or "").strip() or DEFAULT_MERCHANT_BY_TIER.get(
        req.merchant_tier, "KuberPay Merchant"
    )
    status_code = 200
    settled_amount: float | None = None
    risk_score = 0.1
    risk_level = "low"
    risk_decision = "ALLOW"
    error_detail: str | None = None
    mismatch = False
    now_iso = datetime.now(timezone.utc).isoformat()

    with tracer.start_as_current_span("payment.authorize") as span:
        span.set_attribute("fintech.tx_id", tx_id)
        span.set_attribute("fintech.corridor", req.corridor)
        span.set_attribute("fintech.amount_inr", req.amount_inr)
        span.set_attribute("fintech.fault_mode", mode)
        trace_id = _current_trace_id()

        emit_noisy_request_logs(
            log,
            tx_id=tx_id,
            user_id=req.user_id,
            customer_email=req.customer_email,
            card_last4=req.card_last4,
            payload=req.model_dump(),
        )

        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                fraud_resp = await client.post(
                    f"{FRAUD_URL}/fraud/score",
                    json={
                        "tx_id": tx_id,
                        "user_id": req.user_id,
                        "amount_inr": req.amount_inr,
                        "simulate_timeout": mode == "fraud_timeout",
                        "merchant": merchant_name,
                        "corridor": req.corridor,
                    },
                )
                if fraud_resp.status_code >= 500:
                    status_code = 502
                    error_detail = "fraud check unavailable"
                    raise HTTPException(status_code=502, detail=error_detail)

                fraud_data = fraud_resp.json()
                risk_score = float(fraud_data.get("risk_score", 0))
                risk_level = str(fraud_data.get("risk_level", "low"))
                risk_decision = str(fraud_data.get("decision", "ALLOW"))
                span.set_attribute("fintech.risk_score", risk_score)

                if mode == "gateway_503" and random.random() < 0.65:
                    status_code = 503
                    error_detail = "acquiring bank unavailable"
                    span.set_attribute("error", True)
                    log.error(
                        "payment_gateway_rejected tx_id=%s amount_inr=%.2f reason=upstream_bank_503",
                        tx_id,
                        req.amount_inr,
                    )
                    raise HTTPException(status_code=503, detail=error_detail)

                if mode == "slow_settlement":
                    delay = random.uniform(1.0, 2.2)
                    span.set_attribute("fintech.settlement_delay_s", round(delay, 3))
                    await asyncio.sleep(delay)

                settled_amount = req.amount_inr
                if mode == "silent_mismatch":
                    # Trap: HTTP returns 200 OK while ledger posts 10x less or drops decimal precision.
                    settled_amount = round(req.amount_inr * 0.1, 2)
                    mismatch = True
                    span.set_attribute("fintech.silent_mismatch", True)
                    span.set_attribute("fintech.charged_inr", req.amount_inr)
                    span.set_attribute("fintech.settled_inr", settled_amount)
                    FINTECH_SILENT_MISMATCH_TOTAL.labels(
                        service=SERVICE_NAME, corridor=req.corridor
                    ).inc()
                    log.error(
                        "SILENT_SETTLEMENT_MISMATCH tx_id=%s charged_inr=%.2f settled_inr=%.2f status=200",
                        tx_id,
                        req.amount_inr,
                        settled_amount,
                    )

                duration_ms_pre = int(round((time.perf_counter() - t0) * 1000))
                ledger_resp = await client.post(
                    f"{LEDGER_URL}/ledger/record",
                    json={
                        "tx_id": tx_id,
                        "user_id": req.user_id,
                        "charged_inr": req.amount_inr,
                        "settled_inr": settled_amount,
                        "corridor": req.corridor,
                        "merchant": merchant_name,
                        "merchant_tier": req.merchant_tier,
                        "risk_score": risk_score,
                        "risk_decision": risk_decision,
                        "status_code": 200,
                        "duration_ms": duration_ms_pre,
                        "timestamp_iso": now_iso,
                    },
                )
                if ledger_resp.status_code >= 500:
                    status_code = 503
                    settled_amount = None
                    error_detail = "ledger post failed"
                    raise HTTPException(status_code=503, detail=error_detail)

                log.info(
                    "payment_completed tx_id=%s corridor=%s charged_inr=%.2f settled_inr=%.2f",
                    tx_id,
                    req.corridor,
                    req.amount_inr,
                    settled_amount,
                )
                duration_ms = int(round((time.perf_counter() - t0) * 1000))
                return {
                    "status": "SUCCESS",
                    "tx_id": tx_id,
                    "charged_inr": req.amount_inr,
                    "settled_inr": settled_amount,
                    "corridor": req.corridor,
                    "merchant": merchant_name,
                    "merchant_tier": req.merchant_tier,
                    "risk_score": risk_score,
                    "risk_level": risk_level,
                    "risk_decision": risk_decision,
                    "mismatch": mismatch,
                    "duration_ms": duration_ms,
                    "trace_id": trace_id,
                    "timestamp_iso": now_iso,
                }
        except HTTPException as exc:
            if not error_detail:
                error_detail = str(exc.detail)
            settled_amount = None
            raise
        except httpx.HTTPError as exc:
            status_code = 504
            settled_amount = None
            error_detail = f"downstream error: {type(exc).__name__}"
            span.set_attribute("error", True)
            log.error("downstream_http_error tx_id=%s error=%s", tx_id, type(exc).__name__)
            raise HTTPException(status_code=504, detail=error_detail)
        finally:
            elapsed_s = time.perf_counter() - t0
            duration_ms = int(round(elapsed_s * 1000))
            payment_status = (
                "failed"
                if status_code >= 500
                else ("variance" if mismatch else "success")
            )
            settlement_status = (
                "failed"
                if status_code >= 500
                else ("mismatch" if mismatch else "settled")
            )
            _record_transaction(
                {
                    "tx_id": tx_id,
                    "user_id": req.user_id,
                    "merchant": merchant_name,
                    "merchant_tier": req.merchant_tier,
                    "corridor": req.corridor,
                    "charged_inr": round(req.amount_inr, 2),
                    "settled_inr": round(settled_amount, 2) if settled_amount is not None else None,
                    "payment_status": payment_status,
                    "settlement_status": settlement_status,
                    "mismatch": mismatch,
                    "status_code": status_code,
                    "duration_ms": duration_ms,
                    "risk_score": round(risk_score, 3),
                    "risk_level": risk_level,
                    "risk_decision": risk_decision,
                    "fault_mode": mode,
                    "error_detail": error_detail,
                    "trace_id": trace_id,
                    "timestamp_iso": now_iso,
                }
            )
            record_high_cardinality_metric(
                service=SERVICE_NAME,
                endpoint="/pay",
                status_code=status_code,
                user_id=req.user_id,
                tx_id=tx_id,
                request_id=req_id,
                duration_s=elapsed_s,
                amount_inr=req.amount_inr,
                merchant_tier=req.merchant_tier,
            )


@app.get("/transactions")
def list_transactions(
    limit: int = Query(default=200, ge=1, le=500),
    status: str = Query(default="all"),
    merchant: str = Query(default="all"),
    corridor: str = Query(default="all"),
    tier: str = Query(default="all"),
    q: str | None = None,
) -> dict[str, object]:
    """Return newest-first in-memory payment attempts (success, mismatch, and 5xx failures)."""
    with _tx_lock:
        rows = [dict(tx) for tx in reversed(recent_transactions)]

    query_text = (q or "").strip().lower()
    filtered: list[dict[str, object]] = []
    for row in rows:
        if status != "all" and row.get("payment_status") != status:
            continue
        if merchant != "all" and row.get("merchant") != merchant:
            continue
        if corridor != "all" and row.get("corridor") != corridor:
            continue
        if tier != "all" and row.get("merchant_tier") != tier:
            continue
        if query_text:
            haystack = " ".join(
                [
                    str(row.get("tx_id", "")),
                    str(row.get("merchant", "")),
                    str(row.get("user_id", "")),
                    str(row.get("corridor", "")),
                    str(row.get("error_detail", "")),
                ]
            ).lower()
            if query_text not in haystack:
                continue
        filtered.append(row)

    return {
        "persistent": False,
        "storage": STORAGE_DESCRIPTION,
        "fault_mode": fault_state["mode"],
        "total": len(filtered),
        "transactions": filtered[:limit],
    }


@app.get("/transactions/{tx_id}")
def get_transaction(tx_id: str) -> dict[str, object]:
    """Return a single recorded transaction from payment-gateway in-memory history."""
    with _tx_lock:
        tx = tx_by_id.get(tx_id)
        snapshot = dict(tx) if tx is not None else None
    if snapshot is None:
        raise HTTPException(
            status_code=404,
            detail=f"Transaction '{tx_id}' not found in payment-gateway memory",
        )
    return {"persistent": False, "transaction": snapshot}
