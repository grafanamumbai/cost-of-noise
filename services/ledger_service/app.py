"""Ledger microservice (port 8012) storing double-entry settlement records.

Note on persistence: records are kept in a bounded in-memory deque (max 500 entries)
so no external database is required for the laptop stack. Entries reset when the
container restarts.
"""

from __future__ import annotations

import os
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

SERVICE_NAME = "ledger-service"
MAX_LEDGER_ENTRIES = 500
STORAGE_DESCRIPTION = (
    "In-memory bounded deque (max 500 entries); entries do not survive container restarts."
)

tracer = trace.get_tracer(SERVICE_NAME)
_ledger_lock = threading.Lock()
recent_entries: deque[dict[str, object]] = deque(maxlen=MAX_LEDGER_ENTRIES)
entries_by_tx: dict[str, dict[str, object]] = {}


class LedgerRecord(BaseModel):
    tx_id: str = Field(min_length=1)
    user_id: str = Field(min_length=1)
    charged_inr: float = Field(ge=0)
    settled_inr: float = Field(ge=0)
    corridor: str = "upi_collect"
    merchant: str = "KuberPay Merchant"
    merchant_tier: str = "retail"
    risk_score: float = 0.0
    risk_decision: str = "ALLOW"
    status_code: int = 200
    duration_ms: int = 0
    timestamp_iso: str | None = None


class ReconcileRequest(BaseModel):
    resolution: Literal["acknowledged", "escalated", "adjusted"] = "acknowledged"
    note: str = Field(default="", max_length=500)
    operator: str = Field(default="ops-console", max_length=120)


def _current_trace_id() -> str:
    span = trace.get_current_span()
    ctx = span.get_span_context() if span else None
    if ctx and ctx.is_valid:
        return f"{ctx.trace_id:032x}"
    return "0" * 32


def _store_entry_locked(record: dict[str, object]) -> None:
    tx_id = str(record["tx_id"])
    if tx_id in entries_by_tx:
        return
    if len(recent_entries) == recent_entries.maxlen and recent_entries:
        evicted = recent_entries.popleft()
        entries_by_tx.pop(str(evicted["tx_id"]), None)
    recent_entries.append(record)
    entries_by_tx[tx_id] = record


def _snapshot_entries(limit: int = MAX_LEDGER_ENTRIES) -> list[dict[str, object]]:
    with _ledger_lock:
        rows = list(recent_entries)
    rows.reverse()
    return [dict(row) for row in rows[:limit]]


@asynccontextmanager
async def lifespan(_: FastAPI):
    start_debug_heartbeat(log, SERVICE_NAME, interval_s=float(os.getenv("HEARTBEAT_INTERVAL_S", "2.0")))
    yield


app = FastAPI(title="Fintech Ledger Service", version="1.1.0", lifespan=lifespan)
log = setup_telemetry(app, SERVICE_NAME)


@app.get("/health")
def health() -> dict[str, object]:
    with _ledger_lock:
        entry_count = len(recent_entries)
    log.debug("health_probe status=ok entries=%d service=%s", entry_count, SERVICE_NAME)
    return {
        "status": "ok",
        "service": SERVICE_NAME,
        "entries": entry_count,
        "persistent": False,
    }


@app.post("/ledger/record")
def record_entry(entry: LedgerRecord) -> dict[str, object]:
    t0 = time.perf_counter()
    req_id = f"req_{uuid.uuid4().hex[:10]}"
    mismatch = abs(entry.charged_inr - entry.settled_inr) > 0.01
    delta_inr = round(entry.settled_inr - entry.charged_inr, 2)
    now_iso = entry.timestamp_iso or datetime.now(timezone.utc).isoformat()

    with tracer.start_as_current_span("ledger.commit") as span:
        span.set_attribute("fintech.tx_id", entry.tx_id)
        span.set_attribute("fintech.ledger_mismatch", mismatch)
        span.set_attribute("fintech.corridor", entry.corridor)
        trace_id = _current_trace_id()

        with _ledger_lock:
            existing = entries_by_tx.get(entry.tx_id)
            if existing is not None:
                log.info("ledger_duplicate_ignored tx_id=%s", entry.tx_id)
                return {
                    "recorded": True,
                    "duplicate": True,
                    "tx_id": entry.tx_id,
                    "mismatch": bool(existing["mismatch"]),
                }

            log.debug(
                "ledger_precheck tx_id=%s user_id=%s double_entry=pending",
                entry.tx_id,
                entry.user_id,
            )
            record: dict[str, object] = {
                "tx_id": entry.tx_id,
                "user_id": entry.user_id,
                "merchant": entry.merchant,
                "merchant_tier": entry.merchant_tier,
                "corridor": entry.corridor,
                "charged_inr": round(entry.charged_inr, 2),
                "settled_inr": round(entry.settled_inr, 2),
                "delta_inr": delta_inr,
                "mismatch": mismatch,
                "reconciliation_status": "mismatch" if mismatch else "settled",
                "reconciled_resolution": None,
                "reconciled_note": None,
                "reconciled_at": None,
                "risk_score": round(entry.risk_score, 3),
                "risk_decision": entry.risk_decision,
                "status_code": entry.status_code,
                "duration_ms": entry.duration_ms,
                "trace_id": trace_id,
                "timestamp_iso": now_iso,
            }
            _store_entry_locked(record)

        if mismatch:
            log.warning(
                "ledger_amount_divergence tx_id=%s charged_inr=%.2f settled_inr=%.2f",
                entry.tx_id,
                entry.charged_inr,
                entry.settled_inr,
            )
        else:
            log.info("ledger_committed tx_id=%s settled_inr=%.2f", entry.tx_id, entry.settled_inr)

    record_high_cardinality_metric(
        service=SERVICE_NAME,
        endpoint="/ledger/record",
        status_code=200,
        user_id=entry.user_id,
        tx_id=entry.tx_id,
        request_id=req_id,
        duration_s=time.perf_counter() - t0,
    )
    return {"recorded": True, "duplicate": False, "tx_id": entry.tx_id, "mismatch": mismatch}


@app.get("/ledger/entries")
def list_ledger_entries(
    limit: int = Query(default=100, ge=1, le=500),
    corridor: str | None = None,
    mismatch_only: bool = False,
    q: str | None = None,
) -> dict[str, object]:
    """Return newest-first in-memory ledger entries with optional filtering."""
    rows = _snapshot_entries(MAX_LEDGER_ENTRIES)
    query_text = (q or "").strip().lower()

    filtered: list[dict[str, object]] = []
    for row in rows:
        if corridor and corridor != "all" and row.get("corridor") != corridor:
            continue
        if mismatch_only and not row.get("mismatch"):
            continue
        if query_text:
            haystack = " ".join(
                [
                    str(row.get("tx_id", "")),
                    str(row.get("user_id", "")),
                    str(row.get("merchant", "")),
                    str(row.get("corridor", "")),
                ]
            ).lower()
            if query_text not in haystack:
                continue
        filtered.append(row)

    return {
        "persistent": False,
        "storage": STORAGE_DESCRIPTION,
        "total": len(filtered),
        "entries": filtered[:limit],
    }


@app.get("/ledger/entries/{tx_id}")
def get_ledger_entry(tx_id: str) -> dict[str, object]:
    """Return a single ledger record by tx_id."""
    with _ledger_lock:
        entry = entries_by_tx.get(tx_id)
        snapshot = dict(entry) if entry is not None else None
    if snapshot is None:
        raise HTTPException(
            status_code=404,
            detail=f"Transaction '{tx_id}' not found in in-memory ledger",
        )
    return {"persistent": False, "entry": snapshot}


@app.get("/settlements")
def list_settlements(
    status: str = Query(default="all"),
    q: str | None = None,
    limit: int = Query(default=200, ge=1, le=500),
) -> dict[str, object]:
    """Return double-entry settlement reconciliation summary and rows."""
    rows = _snapshot_entries(MAX_LEDGER_ENTRIES)
    query_text = (q or "").strip().lower()

    total_charged = round(sum(float(r["charged_inr"]) for r in rows), 2)
    total_settled = round(sum(float(r["settled_inr"]) for r in rows), 2)
    total_variance = round(total_settled - total_charged, 2)
    mismatch_count = sum(1 for r in rows if bool(r.get("mismatch")))
    matched_count = len(rows) - mismatch_count
    reconciled_ratio = (
        min(100.0, round((total_settled / total_charged) * 100, 1))
        if total_charged > 0
        else 100.0
    )

    filtered: list[dict[str, object]] = []
    for row in rows:
        rec_status = str(row.get("reconciliation_status", "settled"))
        if status != "all" and rec_status != status:
            continue
        if query_text:
            haystack = " ".join(
                [
                    str(row.get("tx_id", "")),
                    str(row.get("merchant", "")),
                    str(row.get("corridor", "")),
                    str(row.get("user_id", "")),
                ]
            ).lower()
            if query_text not in haystack:
                continue
        filtered.append(row)

    return {
        "persistent": False,
        "storage": STORAGE_DESCRIPTION,
        "summary": {
            "total_records": len(rows),
            "matched_count": matched_count,
            "mismatch_count": mismatch_count,
            "total_charged_inr": total_charged,
            "total_settled_inr": total_settled,
            "total_variance_inr": total_variance,
            "reconciled_ratio_pct": reconciled_ratio,
        },
        "total": len(filtered),
        "settlements": filtered[:limit],
    }


@app.post("/settlements/{tx_id}/reconcile")
def reconcile_settlement(tx_id: str, body: ReconcileRequest) -> dict[str, object]:
    """Attach an operator reconciliation note/status to an in-memory ledger settlement."""
    with _ledger_lock:
        entry = entries_by_tx.get(tx_id)
        if entry is None:
            raise HTTPException(
                status_code=404,
                detail=f"Settlement '{tx_id}' not found in in-memory ledger",
            )
        entry["reconciled_resolution"] = body.resolution
        entry["reconciled_note"] = body.note.strip() or f"Marked {body.resolution} by {body.operator}"
        entry["reconciled_at"] = datetime.now(timezone.utc).isoformat()
        if body.resolution in ("acknowledged", "adjusted") and entry.get("mismatch"):
            entry["reconciliation_status"] = "reviewed"
        updated = dict(entry)

    log.info(
        "settlement_reconciled tx_id=%s resolution=%s operator=%s",
        tx_id,
        body.resolution,
        body.operator,
    )
    return {"persistent": False, "settlement": updated}
