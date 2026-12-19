---
last_mapped_commit: 33f78ae63ee3d8b74617bef110e13e16892c9321
last_mapped_at: 2026-12-19
---
<!-- refreshed: 2026-12-19 -->

# Architecture

**Analysis Date:** 2026-12-19

## System Overview

```text
┌──────────────────────────────────────────────────────────────────────┐
│                         Client & Traffic Layer                        │
├─────────────────────────────────┬────────────────────────────────────┤
│  frontend (Nginx + React :8080) │  traffic-gen (Python CLI loop)     │
│  `services/frontend/`           │  `services/traffic_gen/runner.py`  │
└────────────────┬────────────────┴─────────────────┬──────────────────┘
                 │ POST /api/pay, GET /health/*     │ /health, /pay, /admin/fault
                 ▼                                  ▼
┌──────────────────────────────────────────────────────────────────────┐
│                      Fintech Microservices Layer                      │
│  payment-gateway (:8011) ──HTTP──▶ fraud-check (:8013)               │
│  `services/payment_gateway/`       `services/fraud_check/`           │
│           │                                                          │
│           └────────────────HTTP──▶ ledger-service (:8012)            │
│                                    `services/ledger_service/`        │
└────────────────┬─────────────────────────────────────────────────────┘
                 │ OTLP gRPC (:4317) + Prometheus scrape (/metrics :10s)
                 ▼
┌──────────────────────────────────────────────────────────────────────┐
│                     Telemetry Pipeline (Grafana Alloy)                │
│                     `telemetry/alloy/config.alloy`                   │
├────────────────────┬─────────────────────────┬───────────────────────┤
│   Prometheus       │         Loki            │        Tempo          │
│   (:9090)          │        (:3100)          │       (:3200)         │
└─────────┬──────────┴────────────┬────────────┴──────────┬────────────┘
          │                       │                       │
          └───────────────────────┼───────────────────────┘
                                  ▼
                         Grafana (:3000) + mcp-grafana
                 `telemetry/grafana/provisioning/`
```

## Component Responsibilities

| Component | Responsibility | File |
|-----------|----------------|------|
| `frontend` | Merchant checkout UI, same-origin Nginx API/health proxy | `services/frontend/src/App.tsx`, `services/frontend/nginx.conf` |
| `payment-gateway` | Authorizes INR payments, orchestrates fraud/ledger calls, injects chaos faults | `services/payment_gateway/app.py` |
| `fraud-check` | Evaluates transaction risk score and simulates timeout faults | `services/fraud_check/app.py` |
| `ledger-service` | Commits double-entry settlement records to bounded in-memory deque | `services/ledger_service/app.py` |
| `common.telemetry` | Configures OTel tracing/logs, Prometheus metrics, heartbeat thread, noisy logs | `services/common/telemetry.py` |
| `traffic-gen` | Drives continuous `/health` + `/pay` noise and `--replay-faults` chaos replay | `services/traffic_gen/runner.py` |
| `alloy` | Scrapes `/metrics`, ingests OTLP traces/logs, routes to backends | `telemetry/alloy/config.alloy` |

## Pattern Overview

**Overall:** Containerized polyglot microservices (React/Vite/Nginx frontend + Python FastAPI backends) feeding a unified OpenTelemetry + Prometheus observability stack via Grafana Alloy.

**Key Characteristics:**
- Synchronous HTTP request-response chain (`payment-gateway` -> `fraud-check` -> `ledger-service`)
- Shared instrumentation library (`services/common/telemetry.py`) attached to every Python FastAPI service
- Intentional Track 2 over-instrumentation traps embedded in `services/common/telemetry.py`, `telemetry/alloy/config.alloy`, and `telemetry/grafana/provisioning/alerting/noisy-alerts.yaml`
- In-memory fault toggle state (`fault_state["mode"]`) and in-memory ledger journal (`deque(maxlen=500)`)

## Layers

**Presentation & Reverse Proxy Layer:**
- Purpose: Renders merchant UI and hides internal ports/admin endpoints behind same-origin Nginx
- Location: `services/frontend/`
- Contains: React SPA (`src/App.tsx`, `src/api.ts`), Nginx config (`nginx.conf`), Vite dev proxy (`vite.config.ts`)
- Depends on: `payment-gateway` (`/pay`, `/health`), `ledger-service` (`/health`), `fraud-check` (`/health`)

**Service API Layer:**
- Purpose: Implements payment authorization, fraud risk scoring, and ledger posting
- Location: `services/payment_gateway/app.py`, `services/fraud_check/app.py`, `services/ledger_service/app.py`
- Contains: FastAPI routes, Pydantic request models, OpenTelemetry manual spans, fault simulation logic
- Depends on: `services/common/telemetry.py`, `httpx`

**Shared Telemetry & Instrumentation Layer:**
- Purpose: Standardizes OTLP trace/log export, `/metrics` endpoint registration, and intentional noise/cardinality traps
- Location: `services/common/telemetry.py`
- Contains: Prometheus metric definitions (`FINTECH_REQUESTS_TOTAL`, `FINTECH_PAYMENT_VOLUME_INR`, `FINTECH_REQUEST_DURATION_SECONDS`, `FINTECH_SILENT_MISMATCH_TOTAL`, `FINTECH_ACTIVE_FAULT_GAUGE`), `_TraceJsonFilter`, `setup_telemetry`, `start_debug_heartbeat`, `record_high_cardinality_metric`, `emit_noisy_request_logs`

**Observability Pipeline & Storage Layer:**
- Purpose: Collects, transforms, stores, queries, and alerts on metrics, logs, and traces
- Location: `telemetry/`
- Contains: Alloy pipeline (`telemetry/alloy/config.alloy`), Prometheus (`telemetry/prometheus/prometheus.yml`), Loki (`telemetry/loki/loki.yaml`), Tempo (`telemetry/tempo/tempo.yaml`), Grafana provisioning (`telemetry/grafana/provisioning/`)

## Data Flow

### Primary Request Path (`POST /api/pay`)

1. User submits checkout form in `services/frontend/src/App.tsx` -> `submitPayment()` in `services/frontend/src/api.ts` sends `POST /api/pay`.
2. Nginx (`services/frontend/nginx.conf`) proxies `/api/pay` to `http://payment-gateway:8011/pay`.
3. `process_payment()` (`services/payment_gateway/app.py:80`) creates span `payment.authorize`, emits noisy `DEBUG` logs with PII (`customer_email`, `card_last4`), and calls `POST http://fraud-check:8013/fraud/score`.
4. `score_transaction()` (`services/fraud_check/app.py:50`) creates span `fraud.evaluate`, logs `DEBUG` feature/inference lines, optionally sleeps 1.5s + raises `504` if `simulate_timeout` is active, records high-cardinality metrics, and returns risk score.
5. `process_payment()` evaluates `gateway_503` (65% chance HTTP `503`), `slow_settlement` (1.0–2.2s delay), or `silent_mismatch` (sets `settled_amount = round(amount * 0.1, 2)`, increments `fintech_silent_settlement_mismatch_total`, logs `ERROR SILENT_SETTLEMENT_MISMATCH`, still returns HTTP `200`).
6. `process_payment()` calls `POST http://ledger-service:8012/ledger/record`, which appends to `recent_entries`, logs mismatch warning if `abs(charged - settled) > 0.01`, and records metrics.
7. `payment-gateway` `finally` block calls `record_high_cardinality_metric()` exporting `user_id`, `tx_id`, `request_id`, and `instance_ip`.

### Fault Injection & Replay Path

1. Operator or `traffic-gen --replay-faults` sends `POST http://payment-gateway:8011/admin/fault` with `mode` (`normal`, `gateway_503`, `slow_settlement`, `silent_mismatch`, `fraud_timeout`).
2. `set_fault_mode()` updates `fault_state["mode"]` and `fintech_active_fault_mode` gauge, logging a `WARNING`.

**State Management:**
- `fault_state` dict in `services/payment_gateway/app.py` (in-memory per process)
- `recent_entries` `deque(maxlen=500)` in `services/ledger_service/app.py` (in-memory per process)
- Frontend transaction journal kept in React component state (`history`, capped at 15 entries in `services/frontend/src/App.tsx`)

## Key Abstractions

**`setup_telemetry(app, service_name)`:**
- Purpose: One-call FastAPI + HTTPX + OTel + Prometheus wiring
- Examples: `services/common/telemetry.py:81`, called at module import in all three service `app.py` files

**`_TraceJsonFilter`:**
- Purpose: Injects active `trace_id`, `span_id`, and `service_name` onto every Python `LogRecord` for Loki-to-Tempo correlation
- Examples: `services/common/telemetry.py:61`

## Entry Points

**Frontend Web UI:**
- Location: `services/frontend/src/main.tsx` -> `services/frontend/src/App.tsx`
- Triggers: Browser load at `http://localhost:8080`

**Backend HTTP Services:**
- `services/payment_gateway/app.py` (`:8011`)
- `services/ledger_service/app.py` (`:8012`)
- `services/fraud_check/app.py` (`:8013`)

**Traffic & Fault Runner:**
- `services/traffic_gen/runner.py` (`python -m services.traffic_gen.runner [--replay-faults --duration 15]`)

## Architectural Constraints

- **Threading:** Each backend service spawns a daemon background thread (`start_debug_heartbeat`) emitting `DEBUG` logs every `HEARTBEAT_INTERVAL_S` seconds (`2.0s` default)
- **Global state:** `fault_state`, `recent_entries`, `_HTTPX_INSTRUMENTED`, and Prometheus metric singletons live at module scope (`services/common/telemetry.py`, `services/payment_gateway/app.py`, `services/ledger_service/app.py`)
- **Memory caps:** All 10 containers have strict `mem_limit` settings in `docker-compose.yml` (`48m`–`384m`)
- **Nginx boundary:** `services/frontend/nginx.conf` must NOT expose `/admin/*` or `/metrics` publicly without explicit design intent

## Error Handling

**Strategy:** FastAPI `HTTPException` responses for `400`, `502`, `503`, `504`; `httpx.HTTPError` caught and converted to `504`; `silent_mismatch` deliberately returns HTTP `200` while logging `ERROR` and incrementing `fintech_silent_settlement_mismatch_total`.

## Cross-Cutting Concerns

**Logging:** Python `logging` at `DEBUG` level streamed to stdout and OTLP gRPC (`services/common/telemetry.py`)
**Validation:** Pydantic v2 `BaseModel` schemas at FastAPI boundaries; client-side validation in `services/frontend/src/App.tsx`
**Authentication:** Unauthenticated internal service endpoints; Grafana protected by admin credentials

---

*Architecture analysis: 2026-12-19*
