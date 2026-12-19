---
last_mapped_commit: 33f78ae63ee3d8b74617bef110e13e16892c9321
last_mapped_at: 2026-12-19
---
# Technology Stack

**Analysis Date:** 2026-12-19

## Languages

**Primary:**
- Python 3.12 - Microservices (`services/payment_gateway/app.py`, `services/ledger_service/app.py`, `services/fraud_check/app.py`), shared telemetry (`services/common/telemetry.py`), traffic generator (`services/traffic_gen/runner.py`), and pytest suite (`services/tests/`)
- TypeScript `~5.7.2` - Frontend web application (`services/frontend/src/App.tsx`, `services/frontend/src/api.ts`, `services/frontend/src/main.tsx`)

**Secondary:**
- River / Alloy Configuration Syntax - Grafana Alloy telemetry pipeline (`telemetry/alloy/config.alloy`)
- YAML - Docker Compose (`docker-compose.yml`), Prometheus (`telemetry/prometheus/prometheus.yml`), Loki (`telemetry/loki/loki.yaml`), Tempo (`telemetry/tempo/tempo.yaml`), Grafana provisioning (`telemetry/grafana/provisioning/`), GitHub Actions (`.github/workflows/ci.yml`)
- CSS / HTML / Nginx conf - Frontend entry, Tailwind v4 styling, and reverse proxy (`services/frontend/index.html`, `services/frontend/src/index.css`, `services/frontend/nginx.conf`)

## Runtime

**Environment:**
- Python `3.12-slim` container runtime (`services/Dockerfile`)
- Node.js `22-alpine` build container (`services/frontend/Dockerfile`) and `nginx:1.27-alpine` static/proxy runtime
- Observability stack containers (`docker-compose.yml`): `grafana/alloy:v1.5.1`, `prom/prometheus:v3.0.1`, `grafana/tempo:2.6.1`, `grafana/loki:3.3.2`, `grafana/grafana:11.4.0`

**Package Manager:**
- `pip` (`services/requirements.txt`) for Python backend services (pinned versions, no lockfile)
- `npm` (`services/frontend/package.json`) with `services/frontend/package-lock.json` present

## Frameworks

**Core:**
- FastAPI `0.115.6` with Uvicorn (`uvicorn[standard]==0.32.1`) and Pydantic `2.10.4` - HTTP APIs for `payment-gateway`, `ledger-service`, and `fraud-check`
- React `^18.3.1` with React DOM `^18.3.1` - Browser UI in `services/frontend/src/`

**Testing:**
- `pytest==8.3.4` (`pyproject.toml`, `services/tests/`) - FastAPI `TestClient` unit tests

**Build/Dev:**
- Vite `^6.0.5` with `@vitejs/plugin-react` `^4.3.4` (`services/frontend/vite.config.ts`)
- Tailwind CSS `^4.0.0` via `@tailwindcss/vite` `^4.0.0` (`services/frontend/src/index.css`)
- TypeScript `~5.7.2` (`services/frontend/tsconfig.json`, strict mode enabled)

## Key Dependencies

**Critical:**
- `prometheus-client==0.21.1` - Exposes `/metrics` on all three Python microservices (`services/common/telemetry.py`)
- `opentelemetry-api==1.29.0`, `opentelemetry-sdk==1.29.0`, `opentelemetry-exporter-otlp-proto-grpc==1.29.0` - Trace and log OTLP gRPC export to Alloy
- `opentelemetry-instrumentation-fastapi==0.50b0`, `opentelemetry-instrumentation-httpx==0.50b0` - Auto-instrumentation for FastAPI endpoints and outbound `httpx` calls
- `httpx==0.28.1` - Inter-service HTTP client (`payment-gateway` -> `fraud-check` & `ledger-service`, plus `traffic-gen`)
- `lucide-react` `^0.468.0` - UI icons in `services/frontend/src/App.tsx`

**Infrastructure:**
- Docker Compose (`docker-compose.yml`) - Orchestrates 10 containers with explicit `mem_limit` bounds for laptop portability
- Nginx `1.27-alpine` (`services/frontend/nginx.conf`) - Serves static Vite bundle on `:8080` and proxies `/api/pay` and `/health/*`

## Configuration

**Environment:**
- `.env.example` defines `TRAFFIC_INTERVAL_S=0.75`, `HEARTBEAT_INTERVAL_S=2.0`, `INITIAL_FAULT_MODE=normal`, `GF_SECURITY_ADMIN_USER=admin`, `GF_SECURITY_ADMIN_PASSWORD=admin`
- Service URLs and OTLP targets injected via `docker-compose.yml` (`OTEL_EXPORTER_OTLP_ENDPOINT=http://alloy:4317`, `FRAUD_SERVICE_URL`, `LEDGER_SERVICE_URL`, `PAYMENT_GATEWAY_URL`)
- Test-time toggles in `services/common/telemetry.py`: `DISABLE_OTLP_EXPORT`, `DISABLE_HEARTBEAT`

**Build:**
- `pyproject.toml` configures `pytest` (`pythonpath = ["."]`, `testpaths = ["services/tests"]`)
- `services/frontend/tsconfig.json`, `services/frontend/vite.config.ts`, `services/Dockerfile`, `services/frontend/Dockerfile`

## Platform Requirements

**Development:**
- Docker & Docker Compose (or Python 3.12+ and Node.js 22+ locally)
- No persistent external application database required

**Production:**
- Local/demo containerized stack via `docker compose up --build -d` (total container memory caps under ~2.2 GiB)

---

*Stack analysis: 2026-12-19*
