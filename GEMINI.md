<!-- GSD:project-start source:PROJECT.md -->

## Project

**KuberPay**

KuberPay is a fintech payment authorization, fraud scoring, and double-entry settlement platform built for the **Observability Mumbai** hackathon (**Track 2 — The Cost of Noise: Smarter Signals, Lower Bills**). It pairs an executive-grade minimal fintech SaaS web application (checkout, payments, transactions, fraud detection, settlements, and embedded Grafana observability) with an optimized Grafana Alloy telemetry pipeline feeding Prometheus, Loki, Tempo, Grafana Unified Alerting, and `mcp-grafana`.

**Core Value:** Cut observability ingestion costs (metric active series, log bytes/sec, trace spans/sec, and alert noise) without blinding incident detection across `503` outages, slow settlements, fraud timeouts, and silent HTTP `200` settlement mismatches.

### Constraints

- **Ownership Boundary:** Samyak owns `services/frontend/` (and frontend-facing read-only proxy routes); Sanshrey owns `telemetry/` and `mcp-grafana` setup; backend changes in `services/` require Shared coordination so `pytest -q` and organizer replay traps stay valid.
- **Memory & Portability:** All 10 containers run within strict `mem_limit` bounds in `docker-compose.yml` (`48m`–`384m`, e.g., Alloy `256m`). Tail-sampling buffers must fit comfortably in `256m`.
- **Non-Destructive Verification:** Every ingestion cut must prove Before vs. After savings AND pass `traffic-gen --replay-faults` plus `POST /admin/fault` live judging verification.
- **Design System:** Strictly adhere to `.planning/DESIGN.md` palette (`#88A5C3`, `#AACDDC`, `#F0E4D2`, `#D0C4B6`, `#FFFFFF`) and minimal fintech SaaS aesthetic inspired by `https://capablverse.vercel.app/`.

<!-- GSD:project-end -->

<!-- GSD:stack-start source:codebase/STACK.md -->

## Technology Stack

## Languages

- Python 3.12 - Microservices (`services/payment_gateway/app.py`, `services/ledger_service/app.py`, `services/fraud_check/app.py`), shared telemetry (`services/common/telemetry.py`), traffic generator (`services/traffic_gen/runner.py`), and pytest suite (`services/tests/`)
- TypeScript `~5.7.2` - Frontend web application (`services/frontend/src/App.tsx`, `services/frontend/src/api.ts`, `services/frontend/src/main.tsx`)
- River / Alloy Configuration Syntax - Grafana Alloy telemetry pipeline (`telemetry/alloy/config.alloy`)
- YAML - Docker Compose (`docker-compose.yml`), Prometheus (`telemetry/prometheus/prometheus.yml`), Loki (`telemetry/loki/loki.yaml`), Tempo (`telemetry/tempo/tempo.yaml`), Grafana provisioning (`telemetry/grafana/provisioning/`), GitHub Actions (`.github/workflows/ci.yml`)
- CSS / HTML / Nginx conf - Frontend entry, Tailwind v4 styling, and reverse proxy (`services/frontend/index.html`, `services/frontend/src/index.css`, `services/frontend/nginx.conf`)

## Runtime

- Python `3.12-slim` container runtime (`services/Dockerfile`)
- Node.js `22-alpine` build container (`services/frontend/Dockerfile`) and `nginx:1.27-alpine` static/proxy runtime
- Observability stack containers (`docker-compose.yml`): `grafana/alloy:v1.5.1`, `prom/prometheus:v3.0.1`, `grafana/tempo:2.6.1`, `grafana/loki:3.3.2`, `grafana/grafana:11.4.0`
- `pip` (`services/requirements.txt`) for Python backend services (pinned versions, no lockfile)
- `npm` (`services/frontend/package.json`) with `services/frontend/package-lock.json` present

## Frameworks

- FastAPI `0.115.6` with Uvicorn (`uvicorn[standard]==0.32.1`) and Pydantic `2.10.4` - HTTP APIs for `payment-gateway`, `ledger-service`, and `fraud-check`
- React `^18.3.1` with React DOM `^18.3.1` - Browser UI in `services/frontend/src/`
- `pytest==8.3.4` (`pyproject.toml`, `services/tests/`) - FastAPI `TestClient` unit tests
- Vite `^6.0.5` with `@vitejs/plugin-react` `^4.3.4` (`services/frontend/vite.config.ts`)
- Tailwind CSS `^4.0.0` via `@tailwindcss/vite` `^4.0.0` (`services/frontend/src/index.css`)
- TypeScript `~5.7.2` (`services/frontend/tsconfig.json`, strict mode enabled)

## Key Dependencies

- `prometheus-client==0.21.1` - Exposes `/metrics` on all three Python microservices (`services/common/telemetry.py`)
- `opentelemetry-api==1.29.0`, `opentelemetry-sdk==1.29.0`, `opentelemetry-exporter-otlp-proto-grpc==1.29.0` - Trace and log OTLP gRPC export to Alloy
- `opentelemetry-instrumentation-fastapi==0.50b0`, `opentelemetry-instrumentation-httpx==0.50b0` - Auto-instrumentation for FastAPI endpoints and outbound `httpx` calls
- `httpx==0.28.1` - Inter-service HTTP client (`payment-gateway` -> `fraud-check` & `ledger-service`, plus `traffic-gen`)
- `lucide-react` `^0.468.0` - UI icons in `services/frontend/src/App.tsx`
- Docker Compose (`docker-compose.yml`) - Orchestrates 10 containers with explicit `mem_limit` bounds for laptop portability
- Nginx `1.27-alpine` (`services/frontend/nginx.conf`) - Serves static Vite bundle on `:8080` and proxies `/api/pay` and `/health/*`

## Configuration

- `.env.example` defines `TRAFFIC_INTERVAL_S=0.75`, `HEARTBEAT_INTERVAL_S=2.0`, `INITIAL_FAULT_MODE=normal`, `GF_SECURITY_ADMIN_USER=admin`, `GF_SECURITY_ADMIN_PASSWORD=admin`
- Service URLs and OTLP targets injected via `docker-compose.yml` (`OTEL_EXPORTER_OTLP_ENDPOINT=http://alloy:4317`, `FRAUD_SERVICE_URL`, `LEDGER_SERVICE_URL`, `PAYMENT_GATEWAY_URL`)
- Test-time toggles in `services/common/telemetry.py`: `DISABLE_OTLP_EXPORT`, `DISABLE_HEARTBEAT`
- `pyproject.toml` configures `pytest` (`pythonpath = ["."]`, `testpaths = ["services/tests"]`)
- `services/frontend/tsconfig.json`, `services/frontend/vite.config.ts`, `services/Dockerfile`, `services/frontend/Dockerfile`

## Platform Requirements

- Docker & Docker Compose (or Python 3.12+ and Node.js 22+ locally)
- No persistent external application database required
- Local/demo containerized stack via `docker compose up --build -d` (total container memory caps under ~2.2 GiB)

<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->

## Conventions

## Naming Patterns

- Python: `snake_case.py` (`app.py`, `telemetry.py`, `runner.py`, `test_payment_flow.py`)
- TypeScript / React: `PascalCase.tsx` for React component (`App.tsx`), `camelCase.ts` for non-component modules (`api.ts`, `main.tsx`)
- Python: `snake_case` (`setup_telemetry`, `process_payment`, `record_high_cardinality_metric`)
- TypeScript: `camelCase` (`submitPayment`, `checkAllServicesHealth`, `formatInr`)
- Python constants/metrics: `UPPER_SNAKE_CASE` (`SERVICE_NAME`, `VALID_MODES`, `FINTECH_REQUESTS_TOTAL`)
- TypeScript constants: `UPPER_SNAKE_CASE` (`INITIAL_SERVICES`, `INVOICE_ITEMS`, `CORRIDOR_OPTIONS`)
- Python: Pydantic `BaseModel` subclasses in `PascalCase` (`PayRequest`, `FaultModeRequest`, `LedgerRecord`, `FraudRequest`)
- TypeScript: `PascalCase` interfaces and union types (`PayPayload`, `TxRecord`, `ServiceStatus`, `Corridor`, `MerchantTier`)

## Code Style

- Python: 4-space indentation, `from __future__ import annotations`, explicit type annotations on functions, docstrings on modules and helpers
- TypeScript: 2-space indentation, double quotes, semicolons, `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true` (`services/frontend/tsconfig.json`)
- No ESLint, Prettier, Ruff, or Black config files present in repository; type-checking enforced via `tsc -b` during `npm run build`

## Import Organization

## Error Handling

- Validate inputs with Pydantic + explicit checks raising `HTTPException(status_code=400, ...)`
- Catch `httpx.HTTPError` when calling downstream services, set `span.set_attribute("error", True)`, log `ERROR`, raise `HTTPException(status_code=504, ...)`
- Always record request metrics in `finally:` blocks (`services/payment_gateway/app.py:188`, `services/fraud_check/app.py:81`)
- API helpers (`services/frontend/src/api.ts`) catch network/JSON errors and return structured `TxRecord` with `errorDetail` rather than throwing uncaught rejections

## Logging

- Key-value structured message format: `"event_name key=%s key2=%.2f"`
- Automatic `trace_id`, `span_id`, and `service_name` enrichment via `_TraceJsonFilter`

## Comments

- Module-level docstrings explaining service role and port
- Inline comments highlighting intentional Track 2 observability traps and security boundaries (e.g., `nginx.conf` line 18)

## Module Design

- Python microservices expose module-level `app = FastAPI(...)` for Uvicorn
- Frontend `src/api.ts` exports domain types, preset constants, and async fetch functions

<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->

## Architecture

## System Overview

```text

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

- Synchronous HTTP request-response chain (`payment-gateway` -> `fraud-check` -> `ledger-service`)
- Shared instrumentation library (`services/common/telemetry.py`) attached to every Python FastAPI service
- Intentional Track 2 over-instrumentation traps embedded in `services/common/telemetry.py`, `telemetry/alloy/config.alloy`, and `telemetry/grafana/provisioning/alerting/noisy-alerts.yaml`
- In-memory fault toggle state (`fault_state["mode"]`) and in-memory ledger journal (`deque(maxlen=500)`)

## Layers

- Purpose: Renders merchant UI and hides internal ports/admin endpoints behind same-origin Nginx
- Location: `services/frontend/`
- Contains: React SPA (`src/App.tsx`, `src/api.ts`), Nginx config (`nginx.conf`), Vite dev proxy (`vite.config.ts`)
- Depends on: `payment-gateway` (`/pay`, `/health`), `ledger-service` (`/health`), `fraud-check` (`/health`)
- Purpose: Implements payment authorization, fraud risk scoring, and ledger posting
- Location: `services/payment_gateway/app.py`, `services/fraud_check/app.py`, `services/ledger_service/app.py`
- Contains: FastAPI routes, Pydantic request models, OpenTelemetry manual spans, fault simulation logic
- Depends on: `services/common/telemetry.py`, `httpx`
- Purpose: Standardizes OTLP trace/log export, `/metrics` endpoint registration, and intentional noise/cardinality traps
- Location: `services/common/telemetry.py`
- Contains: Prometheus metric definitions (`FINTECH_REQUESTS_TOTAL`, `FINTECH_PAYMENT_VOLUME_INR`, `FINTECH_REQUEST_DURATION_SECONDS`, `FINTECH_SILENT_MISMATCH_TOTAL`, `FINTECH_ACTIVE_FAULT_GAUGE`), `_TraceJsonFilter`, `setup_telemetry`, `start_debug_heartbeat`, `record_high_cardinality_metric`, `emit_noisy_request_logs`
- Purpose: Collects, transforms, stores, queries, and alerts on metrics, logs, and traces
- Location: `telemetry/`
- Contains: Alloy pipeline (`telemetry/alloy/config.alloy`), Prometheus (`telemetry/prometheus/prometheus.yml`), Loki (`telemetry/loki/loki.yaml`), Tempo (`telemetry/tempo/tempo.yaml`), Grafana provisioning (`telemetry/grafana/provisioning/`)

## Data Flow

### Primary Request Path (`POST /api/pay`)

### Fault Injection & Replay Path

- `fault_state` dict in `services/payment_gateway/app.py` (in-memory per process)
- `recent_entries` `deque(maxlen=500)` in `services/ledger_service/app.py` (in-memory per process)
- Frontend transaction journal kept in React component state (`history`, capped at 15 entries in `services/frontend/src/App.tsx`)

## Key Abstractions

- Purpose: One-call FastAPI + HTTPX + OTel + Prometheus wiring
- Examples: `services/common/telemetry.py:81`, called at module import in all three service `app.py` files
- Purpose: Injects active `trace_id`, `span_id`, and `service_name` onto every Python `LogRecord` for Loki-to-Tempo correlation
- Examples: `services/common/telemetry.py:61`

## Entry Points

- Location: `services/frontend/src/main.tsx` -> `services/frontend/src/App.tsx`
- Triggers: Browser load at `http://localhost:8080`
- `services/payment_gateway/app.py` (`:8011`)
- `services/ledger_service/app.py` (`:8012`)
- `services/fraud_check/app.py` (`:8013`)
- `services/traffic_gen/runner.py` (`python -m services.traffic_gen.runner [--replay-faults --duration 15]`)

## Architectural Constraints

- **Threading:** Each backend service spawns a daemon background thread (`start_debug_heartbeat`) emitting `DEBUG` logs every `HEARTBEAT_INTERVAL_S` seconds (`2.0s` default)
- **Global state:** `fault_state`, `recent_entries`, `_HTTPX_INSTRUMENTED`, and Prometheus metric singletons live at module scope (`services/common/telemetry.py`, `services/payment_gateway/app.py`, `services/ledger_service/app.py`)
- **Memory caps:** All 10 containers have strict `mem_limit` settings in `docker-compose.yml` (`48m`–`384m`)
- **Nginx boundary:** `services/frontend/nginx.conf` must NOT expose `/admin/*` or `/metrics` publicly without explicit design intent

## Error Handling

## Cross-Cutting Concerns

<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->

## Project Skills

No project skills found. Add skills to any of: `.agents/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->

## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-fast` for a trivial task inline, with no subagents and no PLAN.md
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->

## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
