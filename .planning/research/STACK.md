# Stack Research

**Domain:** Fintech Observability Cost Optimization & Minimal SaaS Frontend (Observability Mumbai Track 2)
**Researched:** 2026-12-19
**Confidence:** HIGH (verified directly against `docker-compose.yml`, `services/requirements.txt`, `services/frontend/package.json`, and `telemetry/`)

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Grafana Alloy | `v1.5.1` (`grafana/alloy:v1.5.1`) | Unified OTLP collector, Prometheus scraper, Loki processor, and tail-sampling router | Already deployed in `docker-compose.yml`; supports `prometheus.relabel`, `loki.process`, `otelcol.connector.spanmetrics`, and `otelcol.processor.tail_sampling` natively with hot-reload (`POST :12345/-/reload`) |
| Prometheus | `v3.0.1` (`prom/prometheus:v3.0.1`) | Time-series metric storage with exemplar support | Remote-write receiver and `--enable-feature=exemplar-storage` already enabled in `docker-compose.yml` |
| Grafana Loki | `3.3.2` (`grafana/loki:3.3.2`) | Log aggregation (TSDB `v13`) | Structured metadata enabled (`allow_structured_metadata: true`), pairs with Alloy `loki.process` for `stage.drop` and `stage.replace` PII masking |
| Grafana Tempo | `2.6.1` (`grafana/tempo:2.6.1`) | Distributed trace backend | Receives tail-sampled OTLP traces on `:4317`, supports TraceQL and `tracesToLogsV2`/`tracesToMetrics` |
| Grafana | `11.4.0` (`grafana/grafana:11.4.0`) | Dashboards, Unified Alerting, and `mcp-grafana` target | Provisioned via `./telemetry/grafana/provisioning` |
| React + Vite + Tailwind CSS | React `18.3.1`, Vite `6.0.5`, Tailwind `4.0.0` | KuberPay minimal fintech SaaS frontend | Already wired in `services/frontend/`; zero extra UI library overhead required to implement `.planning/DESIGN.md` |
| FastAPI + OpenTelemetry Python | FastAPI `0.115.6`, OTel `1.29.0` | Fintech microservices (`payment-gateway`, `ledger-service`, `fraud-check`) | Existing backend runtime; tested with `pytest==8.3.4` |

### Supporting Libraries & Tools

| Library / Tool | Version | Purpose | When to Use |
|----------------|---------|---------|-------------|
| `mcp-grafana` | Official Grafana MCP | AI-assisted live inspection of Prometheus, Loki, Tempo, and Alerts | Deliverable 5 live fault replay & judging verification against `http://localhost:3000` |
| `lucide-react` | `^0.468.0` | Crisp minimal fintech iconography | Already installed in `services/frontend/package.json` |
| `httpx` | `0.28.1` | Service-to-service async HTTP and `traffic-gen` | Existing backend client |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| `docker compose` | Full 10-container orchestration | Honors `mem_limit` caps (`48m`–`384m`); `DOCKER_BUILDKIT=0` fallback documented in `README.md` |
| `pytest -q` | Backend regression checks | Configured via `pyproject.toml`; uses `DISABLE_OTLP_EXPORT=true` and `DISABLE_HEARTBEAT=true` |
| `tsc -b && vite build` | Frontend typecheck & production bundle | Runs in `.github/workflows/ci.yml` |

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| Filter/drop labels & logs in `telemetry/alloy/config.alloy` | Edit Python `services/common/telemetry.py` directly | Only edit Python telemetry if Alloy alone cannot meet a target; keeping traps in Python preserves `test_happy_payment_and_high_cardinality_metrics` and proves pipeline-level cost governance |
| Tailwind v4 CSS tokens (`#88A5C3`, `#AACDDC`, `#F0E4D2`, `#D0C4B6`, `#FFFFFF`) | Installing heavy component frameworks (MUI, AntD) | Unnecessary bundle bloat; Tailwind v4 + TypeScript already satisfies all 5 KuberPay interfaces cleanly |

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| Blindly disabling OTLP export or `prometheus.scrape` | Fails Track 2 rule; blinds incident detection | `prometheus.relabel`, `loki.process`, `otelcol.connector.spanmetrics` + `otelcol.processor.tail_sampling` |
| Adding external PostgreSQL/Redis containers | Violates laptop `mem_limit` budget & starter kit assumptions | Keep `ledger-service` bounded `deque` and local Docker volumes |
| Exposing `/admin/fault` or `/metrics` in `nginx.conf` | Security boundary breach on public frontend port `:8080` | Keep `/admin/fault` internal/CLI-only (`traffic-gen` / localhost `:8011`) |

## Version Compatibility

| Package / Image | Compatible With | Notes |
|-----------------|-----------------|-------|
| `grafana/alloy:v1.5.1` | `prom/prometheus:v3.0.1`, `loki:3.3.2`, `tempo:2.6.1` | Supports `otelcol.connector.spanmetrics`, `otelcol.processor.tail_sampling`, `otelcol.processor.filter`, `loki.process`, `prometheus.relabel` |
| `prometheus` `--enable-feature=exemplar-storage` | `otelcol.connector.spanmetrics` + Grafana `exemplarTraceIdDestinations` | Required for trace-to-metric exemplar links |

## Sources

- Repository files inspected directly: `docker-compose.yml`, `telemetry/alloy/config.alloy`, `telemetry/prometheus/prometheus.yml`, `telemetry/loki/loki.yaml`, `telemetry/tempo/tempo.yaml`, `telemetry/grafana/provisioning/datasources/datasources.yaml`, `services/requirements.txt`, `services/frontend/package.json`.

---
*Stack research for: KuberPay (Observability Mumbai Track 2)*
*Researched: 2026-12-19*
