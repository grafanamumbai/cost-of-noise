---
last_mapped_commit: 33f78ae63ee3d8b74617bef110e13e16892c9321
last_mapped_at: 2026-12-19
---
# Testing Patterns

**Analysis Date:** 2026-12-19

## Test Framework

**Runner:**
- `pytest==8.3.4`
- Config: `pyproject.toml` (`pythonpath = ["."]`, `testpaths = ["services/tests"]`)

**Assertion Library:**
- Native `pytest` `assert` statements + `fastapi.testclient.TestClient`

**Run Commands:**

```bash
pytest -q                                        # Local backend unit tests
docker compose exec payment-gateway pytest -q    # Inside container
cd services/frontend && npm run build            # Frontend TypeScript check + Vite build
docker compose config --quiet                    # Validate Compose syntax
```

## Test File Organization

**Location:**
- Centralized in `services/tests/`

**Naming:**
- `test_*.py` (`services/tests/test_payment_flow.py`, `services/tests/test_telemetry_traps.py`)

**Structure:**

```text
services/tests/
├── test_payment_flow.py       # Payment flow, high-cardinality label presence, silent mismatch, fault validation
└── test_telemetry_traps.py    # Service /health and /metrics baseline verification
```

## Test Structure

**Suite Organization:**

```python
os.environ["DISABLE_OTLP_EXPORT"] = "true"
os.environ["DISABLE_HEARTBEAT"] = "true"

from fastapi.testclient import TestClient
```

- Environment flags disable background heartbeat threads and live OTLP export before importing FastAPI app modules.

**Patterns:**
- Synchronous `TestClient(app)` invocation against FastAPI apps
- State reset after fault tests (`client.post("/admin/fault", json={"mode": "normal"})`)

## Mocking

**Framework:**
- `pytest` `monkeypatch`

**Patterns:**

```python
class _MockAsyncClient:
    def __init__(self, *args, **kwargs) -> None:
        self._fraud = TestClient(fraud_app)
        self._ledger = TestClient(ledger_app)
...
monkeypatch.setattr(pg_module.httpx, "AsyncClient", _MockAsyncClient)
```

- Replaces `httpx.AsyncClient` in `services.payment_gateway.app` to route downstream calls in-process without Docker networking.

**What to Mock:**
- Inter-service HTTP calls (`httpx.AsyncClient`) during unit tests
- Live OTLP export & heartbeat threads via `DISABLE_OTLP_EXPORT=true` and `DISABLE_HEARTBEAT=true`

**What NOT to Mock:**
- FastAPI request/response validation, fault state transitions, and Prometheus `/metrics` exposition
- Live observability verification (must run against full Docker Compose stack with `traffic-gen --replay-faults`)

## Coverage

**Requirements:** None enforced in CI (`pytest -q` runs without coverage threshold in `.github/workflows/ci.yml`)

## Test Types

**Unit Tests:**
- `services/tests/test_payment_flow.py` and `services/tests/test_telemetry_traps.py`
- Note: `test_happy_payment_and_high_cardinality_metrics` asserts `'user_id="usr_99991"' in metrics_text` and `"tx_id=" in metrics_text` on `payment-gateway`'s raw `/metrics` endpoint — keep high-cardinality label dropping in Alloy (`telemetry/alloy/config.alloy`) unless updating unit tests deliberately.

**Integration / Live Verification:**
- `docker compose exec traffic-gen python -m services.traffic_gen.runner --replay-faults --duration 15`
- Prometheus, Loki, Tempo, and Grafana HTTP API + `mcp-grafana` queries

**Frontend Tests:**
- Currently only `tsc -b && vite build` in CI (no Vitest/Playwright suite yet)

---

*Testing analysis: 2026-12-19*
