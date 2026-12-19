"""Fraud scoring microservice (port 8013) with chatty debug logging and case tracking.

Note on persistence: fraud scoring records and investigation cases are stored
in bounded in-memory collections (max 500 entries) and reset on container restart.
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
from typing import Literal

from fastapi import FastAPI, HTTPException, Query
from opentelemetry import trace
from pydantic import BaseModel, Field

from services.common.telemetry import (
    record_high_cardinality_metric,
    setup_telemetry,
    start_debug_heartbeat,
)

SERVICE_NAME = "fraud-check"
MAX_FRAUD_CASES = 500
STORAGE_DESCRIPTION = (
    "In-memory bounded deque (max 500 cases); fraud investigation updates reset on container restart."
)

tracer = trace.get_tracer(SERVICE_NAME)
_fraud_lock = threading.Lock()
recent_cases: deque[dict[str, object]] = deque(maxlen=MAX_FRAUD_CASES)
cases_by_tx: dict[str, dict[str, object]] = {}


class FraudRequest(BaseModel):
    tx_id: str = Field(min_length=1)
    user_id: str = Field(min_length=1)
    amount_inr: float = Field(gt=0)
    simulate_timeout: bool = False
    merchant: str = "KuberPay Merchant"
    corridor: str = "upi_collect"


class FraudInvestigationUpdate(BaseModel):
    status: Literal["cleared", "monitoring", "flagged", "escalated"]
    note: str = Field(default="", max_length=500)
    updated_by: str = Field(default="operator", max_length=120)


def _current_trace_id() -> str:
    span = trace.get_current_span()
    ctx = span.get_span_context() if span else None
    if ctx and ctx.is_valid:
        return f"{ctx.trace_id:032x}"
    return "0" * 32


def _evaluate_risk(amount_inr: float) -> tuple[float, str, str, str, str]:
    """Compute realistic risk score, level, decision, default investigation status, and reason."""
    base = random.uniform(0.02, 0.28)
    if amount_inr >= 20000:
        score = min(0.96, round(base + 0.48, 3))
    elif amount_inr >= 10000:
        score = min(0.84, round(base + 0.28, 3))
    elif amount_inr >= 5000:
        score = min(0.64, round(base + 0.14, 3))
    else:
        score = round(base, 3)

    if score >= 0.85:
        return (
            score,
            "critical",
            "FLAG",
            "escalated",
            f"Very large payment (Rs {amount_inr:,.2f}) exceeded automated safety limit.",
        )
    if score >= 0.65:
        return (
            score,
            "high",
            "FLAG",
            "flagged",
            f"Large payment (Rs {amount_inr:,.2f}) flagged for quick review.",
        )
    if score >= 0.35:
        return (
            score,
            "medium",
            "ALLOW",
            "monitoring",
            "Moderate amount scored within normal range; watching quietly.",
        )
    return (
        score,
        "low",
        "ALLOW",
        "cleared",
        "Normal amount and trusted customer checks passed.",
    )


def _store_case_locked(case: dict[str, object]) -> None:
    tx_id = str(case["tx_id"])
    if tx_id in cases_by_tx:
        return
    if len(recent_cases) == recent_cases.maxlen and recent_cases:
        evicted = recent_cases.popleft()
        cases_by_tx.pop(str(evicted["tx_id"]), None)
    recent_cases.append(case)
    cases_by_tx[tx_id] = case


@asynccontextmanager
async def lifespan(_: FastAPI):
    start_debug_heartbeat(log, SERVICE_NAME, interval_s=float(os.getenv("HEARTBEAT_INTERVAL_S", "2.0")))
    yield


app = FastAPI(title="Fintech Fraud Check Service", version="1.1.0", lifespan=lifespan)
log = setup_telemetry(app, SERVICE_NAME)


@app.get("/health")
def health() -> dict[str, object]:
    with _fraud_lock:
        case_count = len(recent_cases)
    log.debug("health_probe status=ok service=%s cases=%d", SERVICE_NAME, case_count)
    return {
        "status": "ok",
        "service": SERVICE_NAME,
        "cases": case_count,
        "persistent": False,
    }


@app.post("/fraud/score")
async def score_transaction(req: FraudRequest) -> dict[str, object]:
    t0 = time.perf_counter()
    req_id = f"req_{uuid.uuid4().hex[:10]}"
    status_code = 200

    with tracer.start_as_current_span("fraud.evaluate") as span:
        span.set_attribute("fintech.tx_id", req.tx_id)
        span.set_attribute("fintech.amount_inr", req.amount_inr)
        trace_id = _current_trace_id()

        log.debug(
            "fraud_feature_lookup tx_id=%s user_id=%s features=velocity_1h,device_fp,geo_ip",
            req.tx_id,
            req.user_id,
        )
        log.debug(
            "fraud_model_inference tx_id=%s model=xgb-risk-v3 latency_budget_ms=120",
            req.tx_id,
        )

        try:
            if req.simulate_timeout and random.random() < 0.7:
                await asyncio.sleep(1.5)
                status_code = 504
                log.error("fraud_model_timeout tx_id=%s user_id=%s", req.tx_id, req.user_id)
                raise HTTPException(status_code=504, detail="fraud engine timed out")

            await asyncio.sleep(random.uniform(0.015, 0.06))
            risk_score, risk_level, decision, inv_status, reason = _evaluate_risk(req.amount_inr)
            now_iso = datetime.now(timezone.utc).isoformat()
            span.set_attribute("fintech.risk_score", risk_score)
            span.set_attribute("fintech.risk_level", risk_level)

            case_id = f"case_{uuid.uuid4().hex[:8]}"
            with _fraud_lock:
                existing = cases_by_tx.get(req.tx_id)
                if existing is None:
                    case_record: dict[str, object] = {
                        "case_id": case_id,
                        "tx_id": req.tx_id,
                        "user_id": req.user_id,
                        "merchant": req.merchant,
                        "corridor": req.corridor,
                        "amount_inr": round(req.amount_inr, 2),
                        "risk_score": risk_score,
                        "risk_level": risk_level,
                        "decision": decision,
                        "investigation_status": inv_status,
                        "reason": reason,
                        "trace_id": trace_id,
                        "created_at": now_iso,
                        "updated_at": now_iso,
                        "history": [
                            {
                                "timestamp": now_iso,
                                "from_status": None,
                                "to_status": inv_status,
                                "actor": "fraud-check-model",
                                "note": reason,
                            }
                        ],
                    }
                    _store_case_locked(case_record)
                else:
                    case_id = str(existing["case_id"])
                    risk_score = float(existing["risk_score"])
                    risk_level = str(existing["risk_level"])
                    decision = str(existing["decision"])
                    inv_status = str(existing["investigation_status"])
                    reason = str(existing["reason"])

            log.info(
                "fraud_scored tx_id=%s risk_score=%.3f risk_level=%s decision=%s",
                req.tx_id,
                risk_score,
                risk_level,
                decision,
            )
            return {
                "tx_id": req.tx_id,
                "case_id": case_id,
                "risk_score": risk_score,
                "risk_level": risk_level,
                "decision": decision,
                "investigation_status": inv_status,
                "reason": reason,
                "trace_id": trace_id,
            }
        finally:
            record_high_cardinality_metric(
                service=SERVICE_NAME,
                endpoint="/fraud/score",
                status_code=status_code,
                user_id=req.user_id,
                tx_id=req.tx_id,
                request_id=req_id,
                duration_s=time.perf_counter() - t0,
            )


@app.get("/fraud/cases")
def list_fraud_cases(
    risk_level: str = Query(default="all"),
    investigation_status: str = Query(default="all"),
    q: str | None = None,
    limit: int = Query(default=200, ge=1, le=500),
) -> dict[str, object]:
    """List server-side scored fraud evaluations and investigation cases."""
    with _fraud_lock:
        rows = [dict(c) for c in reversed(recent_cases)]

    query_text = (q or "").strip().lower()
    filtered: list[dict[str, object]] = []
    for row in rows:
        if risk_level != "all" and row.get("risk_level") != risk_level:
            continue
        if investigation_status != "all" and row.get("investigation_status") != investigation_status:
            continue
        if query_text:
            haystack = " ".join(
                [
                    str(row.get("tx_id", "")),
                    str(row.get("case_id", "")),
                    str(row.get("merchant", "")),
                    str(row.get("user_id", "")),
                    str(row.get("reason", "")),
                ]
            ).lower()
            if query_text not in haystack:
                continue
        filtered.append(row)

    return {
        "persistent": False,
        "storage": STORAGE_DESCRIPTION,
        "total": len(filtered),
        "cases": filtered[:limit],
    }


@app.get("/fraud/cases/{tx_id}")
def get_fraud_case(tx_id: str) -> dict[str, object]:
    """Retrieve a fraud case and its audit history by tx_id."""
    with _fraud_lock:
        case = cases_by_tx.get(tx_id)
        snapshot = dict(case) if case is not None else None
    if snapshot is None:
        raise HTTPException(status_code=404, detail=f"Fraud case for '{tx_id}' not found")
    return {"persistent": False, "case": snapshot}


@app.patch("/fraud/cases/{tx_id}")
def update_fraud_investigation(tx_id: str, body: FraudInvestigationUpdate) -> dict[str, object]:
    """Update a fraud investigation status server-side and append an audit history entry."""
    now_iso = datetime.now(timezone.utc).isoformat()
    with _fraud_lock:
        case = cases_by_tx.get(tx_id)
        if case is None:
            raise HTTPException(
                status_code=404,
                detail=f"Fraud case for '{tx_id}' not found in in-memory store",
            )
        prev_status = str(case["investigation_status"])
        case["investigation_status"] = body.status
        case["updated_at"] = now_iso
        history = list(case.get("history", []))  # type: ignore[arg-type]
        history.append(
            {
                "timestamp": now_iso,
                "from_status": prev_status,
                "to_status": body.status,
                "actor": body.updated_by,
                "note": body.note.strip() or f"Status changed from {prev_status} to {body.status}",
            }
        )
        case["history"] = history
        updated = dict(case)

    log.info(
        "fraud_case_updated tx_id=%s from=%s to=%s actor=%s",
        tx_id,
        prev_status,
        body.status,
        body.updated_by,
    )
    return {"persistent": False, "case": updated}
