# Roadmap: KuberPay

## Overview

KuberPay transforms the over-instrumented Track 2 *Cost of Noise* starter repository into a cost-optimized, incident-safe fintech platform for **Observability Mumbai**. The roadmap separates **Sanshrey's** observability pipeline work (Phases 1–4 in `telemetry/`) from **Samyak's** minimal fintech SaaS frontend build (Phase 5 in `services/frontend/` and `.planning/research/DESIGN.md`) so both tracks can progress cleanly without merge conflicts, before converging on **Shared** Grafana website integration (Phase 6) and live `mcp-grafana` + fault replay verification (Phase 7).

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3...): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

- [ ] **Phase 1: High-Cardinality Metric Optimization** (Owner: Sanshrey) — Capture baseline TSDB metrics and strip unbounded labels in Grafana Alloy while preserving business & RED signals.
- [ ] **Phase 2: Log Filtering & PII Redaction** (Owner: Sanshrey) — Drop `DEBUG` heartbeats and `/health` log noise, redact customer PII, and preserve `WARN`/`ERROR` + `SILENT_SETTLEMENT_MISMATCH` correlation.
- [ ] **Phase 3: Metric-First Pipeline & Tail-Based Trace Sampling** (Owner: Sanshrey) — Add `spanmetrics` before sampling, drop `/health` spans, and retain 100% of error, slow, high-value, and `silent_mismatch` traces.
- [ ] **Phase 4: Alert Noise Cleanup, Symptom Alerts & Dashboards** (Owner: Sanshrey) — Silence flapping legacy alerts, add symptom-based Unified Alerting rules, and provision Cost-of-Noise & Fintech dashboards.
- [x] **Phase 5: KuberPay Minimal Fintech SaaS Frontend** (Owner: Samyak) — Build the complete KuberPay frontend (`Payments`, `Transactions`, `Fraud Detection`, `Settlements`) adhering to `.planning/research/DESIGN.md`.
- [ ] **Phase 6: Grafana Website Integration & Docker Coordination** (Owner: Samyak + Shared) — Integrate live Grafana dashboards into the KuberPay UI and coordinate Docker Compose embedding/provisioning settings.
- [ ] **Phase 7: Grafana MCP & Live Fault Replay Verification** (Owner: Sanshrey + Shared) — Verify `mcp-grafana` live diagnostics, document Before vs. After savings, and pass live fault replay with zero blind spots.

## Phase Details

### Phase 1: High-Cardinality Metric Optimization
**Owner**: Sanshrey
**Goal**: Eliminate unbounded Prometheus active time series explosion in Grafana Alloy without breaking business/RED metrics or `pytest -q`.
**Depends on**: Nothing (first phase; capture Before baseline first)
**Requirements**: [CARD-01, CARD-02]
**Success Criteria** (what must be TRUE):
  1. `prometheus.relabel` in `telemetry/alloy/config.alloy` drops `user_id`, `tx_id`, `request_id`, and `instance_ip` before `prometheus.remote_write`.
  2. `prometheus_tsdb_head_series` decreases by >= 85% (bounded <= 150 active series steady-state) vs. measured Before baseline.
  3. `corridor`, `merchant_tier`, `service`, `endpoint`, `status`, and `status_code` aggregations remain accurate, and `pytest -q` passes 100%.
**Plans**: TBD

Plans:
- [ ] 01-01: Capture baseline Prometheus series & ingestion rates; implement `prometheus.relabel` drops in Alloy and verify `pytest -q`.

### Phase 2: Log Filtering & PII Redaction
**Owner**: Sanshrey
**Goal**: Slash Loki log ingestion bytes/sec and eliminate customer PII leaks while keeping critical incident and mismatch audit logs 100% searchable with `trace_id`.
**Depends on**: Phase 1 (shares `telemetry/alloy/config.alloy`)
**Requirements**: [LOGS-01, LOGS-02, LOGS-03]
**Success Criteria** (what must be TRUE):
  1. `loki.process` in `telemetry/alloy/config.alloy` drops `DEBUG` heartbeats (`heartbeat_ok`) and `/health` probe logs (`health_probe`), reducing Loki `bytes_rate` by >= 70%.
  2. Customer emails and `card_last4` values are masked with `[REDACTED]` via `stage.replace` so raw PII queries in Loki return 0 matches.
  3. `WARN`, `ERROR`, and `SILENT_SETTLEMENT_MISMATCH` (`status=200`) logs remain 100% searchable in Loki with valid 32-hex `trace_id` links to Tempo.
**Plans**: TBD

Plans:
- [ ] 02-01: Measure Loki baseline bytes/sec; implement `loki.process` `stage.drop` and `stage.replace` rules and verify `trace_id` correlation.

### Phase 3: Metric-First Pipeline & Tail-Based Trace Sampling
**Owner**: Sanshrey
**Goal**: Derive exact RED metrics via `spanmetrics` prior to sampling, filter out `/health` spans, and tail-sample Tempo traces within Alloy's 256m memory budget.
**Depends on**: Phase 2 (shares `telemetry/alloy/config.alloy`)
**Requirements**: [TRAC-01, TRAC-02]
**Success Criteria** (what must be TRUE):
  1. `otelcol.connector.spanmetrics` generates Prometheus RED metrics with exemplars before trace sampling executes.
  2. `/health` spans are dropped upstream of `tail_sampling`, routine healthy `200` payments sample at 5%–10%, and steady-state Tempo span ingestion drops by >= 80%.
  3. 100% of `5xx`, slow (`>800ms`), high-value `INR`, and `fintech.silent_mismatch=true` (`HTTP 200`) traces are retained in Tempo without Alloy OOM under `mem_limit: 256m`.
**Plans**: TBD

Plans:
- [ ] 03-01: Configure `otelcol.processor.filter`, `otelcol.connector.spanmetrics`, and `otelcol.processor.tail_sampling` in `telemetry/alloy/config.alloy` and validate memory & trace retention.

### Phase 4: Alert Noise Cleanup, Symptom Alerts & Dashboards
**Owner**: Sanshrey
**Goal**: Eliminate noisy/duplicate Grafana alerts, provision symptom-based actionable alerts, and provision Cost-of-Noise & Fintech Golden Signal dashboards.
**Depends on**: Phase 1, Phase 2, Phase 3
**Requirements**: [ALRT-01, ALRT-02, DASH-01]
**Success Criteria** (what must be TRUE):
  1. Legacy flapping rules in `telemetry/grafana/provisioning/alerting/noisy-alerts.yaml` are removed/silenced so 0 alerts fire during >= 3 minutes of normal `traffic-gen` steady state.
  2. Symptom alerts fire cleanly on `5xx` error burn, p95 latency (`>800ms`), and HTTP `200` `fintech_silent_settlement_mismatch_total`, and auto-recover on `mode=normal`.
  3. Provisioned dashboards in `telemetry/grafana/provisioning/dashboards/` load automatically in Grafana (`:3000`) showing Before/After telemetry savings and Fintech service health.
**Plans**: TBD

Plans:
- [ ] 04-01: Clean noisy alerts and author symptom-based Grafana Unified Alerting rules.
- [ ] 04-02: Provision Cost-of-Noise & Fintech Operational dashboards under `telemetry/grafana/provisioning/dashboards/`.

### Phase 5: KuberPay Minimal Fintech SaaS Frontend
**Owner**: Samyak
**Goal**: Deliver the complete KuberPay frontend (`Payments`, `Transactions`, `Fraud Detection`, `Settlements`) matching `.planning/research/DESIGN.md` (`#88A5C3`, `#AACDDC`, `#F0E4D2`, `#D0C4B6`, `#FFFFFF`, inspired by `https://capablverse.vercel.app/`).
**Depends on**: Nothing (parallelizable with Phases 1–4; isolated to `services/frontend/`)
**Requirements**: [FEUI-01, FEUI-02, FEUI-03, FEUI-04, FEUI-05]
**UI hint**: yes
**Success Criteria** (what must be TRUE):
  1. Application shell, typography, and components implement `.planning/research/DESIGN.md` palette tokens cleanly and build with zero TypeScript errors (`npm run build`).
  2. User can navigate and operate dedicated **Payments**, **Transactions**, **Fraud Detection**, and **Settlements** interfaces against `/api/pay` and `/health/*`.
  3. Silent HTTP `200` settlement variances (`charged_inr != settled_inr`), `5xx` declines, and `tx_id` copy/correlation cues render clearly in the UI.
**Plans**: TBD

Plans:
- [x] 05-01: Establish KuberPay design tokens (`index.css`), modular navigation shell, and shared state/API layer (`services/frontend/src/`).
- [x] 05-02: Implement Payments, Transactions, Fraud Detection, and Settlements interfaces (plus Overview, Observability standby container, and Settings).

### Phase 6: Grafana Website Integration & Docker Coordination
**Owner**: Samyak + Shared
**Goal**: Embed/link Sanshrey's provisioned Grafana dashboards seamlessly inside the KuberPay website and coordinate Docker Compose & Nginx boundaries.
**Depends on**: Phase 4, Phase 5
**Requirements**: [FEUI-06, INTG-01]
**UI hint**: yes
**Success Criteria** (what must be TRUE):
  1. KuberPay's Observability view renders live embedded Grafana panels/dashboards with deep links to `:3000` and graceful fallback when embedding is unavailable.
  2. `services/frontend/nginx.conf` continues to block/omit `/admin/*` and `/metrics` routes.
  3. `docker compose up --build -d` brings up all 10 containers healthy within memory limits, and CI checks (`pytest -q`, `npm run build`, `docker compose config --quiet`) pass.
**Plans**: TBD

Plans:
- [ ] 06-01: Build KuberPay Grafana Observability view (`FEUI-06`) and coordinate `docker-compose.yml` embedding/provisioning settings (`INTG-01`).

### Phase 7: Grafana MCP & Live Fault Replay Verification
**Owner**: Sanshrey + Shared
**Goal**: Configure `mcp-grafana`, compile the Before vs. After savings scorecard, and prove zero blind spots across all 4 fault scenarios under live judging conditions.
**Depends on**: Phase 6
**Requirements**: [MCPV-01, MCPV-02]
**Success Criteria** (what must be TRUE):
  1. Official `mcp-grafana` server connects to `http://localhost:3000` and executes live PromQL, LogQL, Tempo trace, and Alerting queries.
  2. Full Before vs. After comparison documents measurable savings across Prometheus active series, Loki bytes/sec, Tempo spans/sec, and alert noise.
  3. Running `docker compose exec traffic-gen python -m services.traffic_gen.runner --replay-faults --duration 15` (and manual `POST /admin/fault`) triggers expected alerts, logs (`trace_id`), and Tempo traces with zero blind spots.
**Plans**: TBD

Plans:
- [ ] 07-01: Configure & validate `mcp-grafana`, execute `--replay-faults` + `POST /admin/fault` verification, and record final Before/After evidence.

## Progress

**Execution Order:**
Sanshrey's observability track (`1 → 2 → 3 → 4`) and Samyak's frontend track (`5`) can execute in parallel, converging in `6 → 7`.

| Phase | Owner | Plans Complete | Status | Completed |
|-------|-------|----------------|--------|-----------|
| 1. High-Cardinality Metric Optimization | Sanshrey | 0/1 | Not started | - |
| 2. Log Filtering & PII Redaction | Sanshrey | 0/1 | Not started | - |
| 3. Metric-First Pipeline & Tail-Based Trace Sampling | Sanshrey | 0/1 | Not started | - |
| 4. Alert Noise Cleanup, Symptom Alerts & Dashboards | Sanshrey | 0/2 | Not started | - |
| 5. KuberPay Minimal Fintech SaaS Frontend | Samyak | 2/2 | Implemented (build verified; live E2E pending) | 2026-12-19 |
| 6. Grafana Website Integration & Docker Coordination | Samyak + Shared | 0/1 | Not started | - |
| 7. Grafana MCP & Live Fault Replay Verification | Sanshrey + Shared | 0/1 | Not started | - |
