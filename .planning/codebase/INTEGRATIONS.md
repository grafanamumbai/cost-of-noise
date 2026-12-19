---
last_mapped_commit: 33f78ae63ee3d8b74617bef110e13e16892c9321
last_mapped_at: 2026-12-19
---
# External Integrations

**Analysis Date:** 2026-12-19

## APIs & External Services

**Observability Pipeline (Internal Container Mesh):**
- Grafana Alloy (`alloy:4317` OTLP gRPC, `alloy:4318` OTLP HTTP, `alloy:12345` HTTP UI / `/metrics` / `/-/reload`) - Receives OTLP traces/logs from Python services and scrapes `/metrics` (`telemetry/alloy/config.alloy`)
  - SDK/Client: `opentelemetry-exporter-otlp-proto-grpc==1.29.0`, `prometheus-client==0.21.1`
  - Auth: None (`insecure=True` internal Docker network)

**Grafana & MCP Integration:**
- Grafana `11.4.0` (`http://localhost:3000`) - Unified visualization, alerting, and target for `mcp-grafana` (`README.md`, `PROBLEM_STATEMENT.md`)
  - Auth: Basic credentials via `GF_SECURITY_ADMIN_USER` / `GF_SECURITY_ADMIN_PASSWORD` (default `admin` / `admin`)

## Data Storage

**Application Databases:**
- None (no PostgreSQL, Redis, or SQLite database in repository)
  - In-memory ledger buffer: `recent_entries: deque[dict[str, object]] = deque(maxlen=500)` in `services/ledger_service/app.py`

**Telemetry Stores:**
- Prometheus `v3.0.1` (`http://prometheus:9090`) - TSDB with `--web.enable-remote-write-receiver`, `--enable-feature=exemplar-storage`, `6h` retention (`docker-compose.yml`, `telemetry/prometheus/prometheus.yml`)
- Loki `3.3.2` (`http://loki:3100`) - TSDB `v13` filesystem storage (`/tmp/loki`), `allow_structured_metadata: true`, `6h` retention (`telemetry/loki/loki.yaml`)
- Tempo `2.6.1` (`http://tempo:3200`, OTLP gRPC `:4317`) - Local filesystem trace blocks (`/tmp/tempo/blocks`, WAL `/tmp/tempo/wal`), `6h` retention (`telemetry/tempo/tempo.yaml`)

**File Storage:**
- Named Docker volumes `prometheus_data`, `tempo_data`, `loki_data`, `grafana_data` (`docker-compose.yml`)

**Caching:**
- None (Nginx caches `/assets/` with `Cache-Control: public, immutable` in `services/frontend/nginx.conf`)

## Authentication & Identity

**Auth Provider:**
- None for fintech APIs (`payment-gateway`, `ledger-service`, `fraud-check`, `frontend` are unauthenticated demo endpoints)
- Grafana admin login via `GF_SECURITY_ADMIN_USER` / `GF_SECURITY_ADMIN_PASSWORD` with `GF_USERS_ALLOW_SIGN_UP: "false"` (`docker-compose.yml`)

## Monitoring & Observability

**Metrics:**
- Python services expose Prometheus text format on `GET /metrics`; Alloy scrapes every `10s` and remote-writes to Prometheus (`telemetry/alloy/config.alloy`)
- Prometheus scrapes `localhost:9090` and `alloy:12345` every `15s` (`telemetry/prometheus/prometheus.yml`)

**Logs:**
- Python `logging` (`DEBUG` level) exports via `BatchLogRecordProcessor` + `OTLPLogExporter` to Alloy -> Loki (`services/common/telemetry.py`)
- Each log record is enriched with `trace_id`, `span_id`, `service_name` via `_TraceJsonFilter`

**Traces:**
- OpenTelemetry `TracerProvider` exports via `BatchSpanProcessor` + `OTLPSpanExporter` to Alloy -> Tempo
- Grafana datasource cross-links configured in `telemetry/grafana/provisioning/datasources/datasources.yaml` (Prometheus exemplars -> Tempo, Loki `derivedFields` -> Tempo, Tempo `tracesToLogsV2` -> Loki, Tempo `tracesToMetrics` & `serviceMap` -> Prometheus)

**Alerting:**
- Provisioned Grafana Unified Alerting in `telemetry/grafana/provisioning/alerting/noisy-alerts.yaml` (folder `Fintech-Noise`)

## CI/CD & Deployment

**Hosting:**
- Local Docker Compose stack (`docker-compose.yml`)

**CI Pipeline:**
- GitHub Actions workflow `.github/workflows/ci.yml` on `push`/`pull_request` to `main`:
  - Python `3.12`: `pip install -r services/requirements.txt` and `pytest -q`
  - Node `22`: `npm ci && npm run build` in `services/frontend`
  - Docker Compose: `docker compose config --quiet`

## Environment Configuration

**Required env vars:**
- `.env.example`: `TRAFFIC_INTERVAL_S`, `HEARTBEAT_INTERVAL_S`, `INITIAL_FAULT_MODE`, `GF_SECURITY_ADMIN_USER`, `GF_SECURITY_ADMIN_PASSWORD`

**Secrets location:**
- Local `.env` (gitignored via `.gitignore`); `.env.example` contains demo defaults only

## Webhooks & Callbacks

**Incoming:**
- None (synchronous REST endpoints only)

**Outgoing:**
- None

---

*Integration audit: 2026-12-19*
