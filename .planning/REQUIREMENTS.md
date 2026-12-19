# Requirements: KuberPay

**Defined:** 2026-12-19
**Core Value:** Cut observability ingestion costs (metric active series, log bytes/sec, trace spans/sec, and alert noise) without blinding incident detection across `503` outages, slow settlements, fraud timeouts, and silent HTTP `200` settlement mismatches.

## v1 Requirements

Requirements for hackathon v1 delivery. Each requirement maps to a roadmap phase and explicit developer ownership (**Samyak**, **Sanshrey**, or **Shared**).

### Deliverable 1 — High-Cardinality Metric Optimization (Owner: Sanshrey)

- [ ] **CARD-01**: Alloy `prometheus.relabel` drops unbounded labels (`user_id`, `tx_id`, `request_id`, `instance_ip`) before `prometheus.remote_write` while retaining `service`, `endpoint`, `status`, `status_code`, `corridor`, and `merchant_tier`.
  - *Acceptance Criteria:* `prometheus_tsdb_head_series` drops by **>= 85%** (e.g., from unbounded growth >2,000+ series under traffic to a bounded **<= 150 active series**) steady-state, and `label_values(fintech_http_requests_total, user_id)` returns empty while `corridor` and `merchant_tier` remain queryable.
- [ ] **CARD-02**: High-cardinality metric cuts preserve exact business & RED aggregations (`fintech_http_requests_total`, `fintech_payment_volume_inr_total`, `fintech_request_duration_seconds`, `fintech_silent_settlement_mismatch_total`) without breaking `pytest -q`.
  - *Acceptance Criteria:* All existing backend unit tests pass (`pytest -q` exits 0), and total INR volume / error rate queries match actual `traffic-gen` and checkout volume.

### Deliverable 2 — Log Filtering & PII Redaction (Owner: Sanshrey)

- [ ] **LOGS-01**: Alloy `loki.process` drops repetitive `DEBUG` heartbeats (`heartbeat_ok`) and `/health` probe logs (`health_probe`) before shipping to Loki.
  - *Acceptance Criteria:* Measured Loki ingestion `sum(bytes_rate({service_name=~".+"}[1m]))` and `sum(rate({service_name=~".+"}[1m]))` decrease by **>= 70%** under steady `traffic-gen` load, with zero `heartbeat_ok` or `/health` `DEBUG` records stored after reload.
- [ ] **LOGS-02**: Alloy `loki.process` redacts customer PII (`customer_email` / email patterns and `card_last4` / PAN-like digits) using `stage.replace` before Loki storage.
  - *Acceptance Criteria:* Loki LogQL queries for raw `@example.in` email addresses or unmasked `card_last4=\d{4}` return **0 matches** post-optimization while retaining `[REDACTED]` placeholders.
- [ ] **LOGS-03**: Critical audit and failure logs (`WARN`, `ERROR`, `SILENT_SETTLEMENT_MISMATCH`, `payment_gateway_rejected`, `fraud_model_timeout`) remain 100% searchable in Loki with `trace_id` correlation to Tempo.
  - *Acceptance Criteria:* Triggering each fault mode yields searchable `WARN`/`ERROR` log lines in Loki carrying valid 32-hex `trace_id` attributes that link to Tempo traces via Grafana `derivedFields`.

### Deliverable 3 — Metric-First Pipeline & Tail-Based Trace Sampling (Owner: Sanshrey)

- [ ] **TRAC-01**: Alloy derives RED metrics from traces *before* sampling using `otelcol.connector.spanmetrics` (with exemplars enabled) so latency histograms and error counts remain 100% accurate.
  - *Acceptance Criteria:* `traces_spanmetrics_calls_total` / `traces_spanmetrics_duration_milliseconds_bucket` (or configured spanmetrics series) appear in Prometheus with exemplars pointing to Tempo `trace_id`s, matching un-sampled request counts.
- [ ] **TRAC-02**: Alloy drops `/health` spans and applies `otelcol.processor.tail_sampling` so healthy routine `HTTP 200` payments sample down to `5%–10%` while **100%** of `5xx` errors, slow traces (`>800ms`), high-value INR payments, and `fintech.silent_mismatch=true` traces are retained.
  - *Acceptance Criteria:* Steady-state Tempo span ingestion rate drops by **>= 80%** vs. baseline, zero `/health` spans enter Tempo, and **100%** of injected `gateway_503`, `slow_settlement`, `fraud_timeout`, and `silent_mismatch` fault traces are retrievable in Tempo within Alloy's `256m` memory limit.

### Deliverable 4 — Alert Noise Cleanup & Incident-Safe Alerting (Owner: Sanshrey)

- [ ] **ALRT-01**: Audit and remove/silence the 4 noisy/duplicate rules (`noisy_latency_flap_1`, `noisy_latency_flap_2_dup`, `noisy_traffic_present`, `noisy_series_warning`) in `telemetry/grafana/provisioning/alerting/noisy-alerts.yaml`.
  - *Acceptance Criteria:* Under normal `traffic-gen` steady state (`INITIAL_FAULT_MODE=normal`), **0 alerts** fire for at least 3 consecutive minutes.
- [ ] **ALRT-02**: Provision symptom-based actionable Grafana Unified Alerting rules covering `5xx` gateway/fraud error burn, p95 latency SLA degradation (`>800ms` sustained), and HTTP `200` silent settlement mismatch (`increase(fintech_silent_settlement_mismatch_total[...]) > 0`).
  - *Acceptance Criteria:* Every fault mode (`gateway_503`, `slow_settlement`, `fraud_timeout`, `silent_mismatch`) transitions its corresponding symptom alert to `Firing` during fault injection and recovers cleanly to `Normal` when `mode=normal` is restored.

### Deliverable 5 — Grafana MCP & Live Fault Replay Verification (Owner: Sanshrey & Shared)

- [ ] **MCPV-01**: Configure and verify official `mcp-grafana` server against `http://localhost:3000` (`admin`/`admin` or provisioned credentials) with live Prometheus, Loki, Tempo, and Alerting inspection tools.
  - *Acceptance Criteria:* `mcp-grafana` successfully executes live PromQL (`prometheus_tsdb_head_series`), LogQL (`bytes_rate`), Tempo trace lookup, and Grafana alert state queries against the running stack.
- [ ] **MCPV-02**: Execute full Before vs. After baseline measurement and live fault replay (`POST /admin/fault` and `traffic-gen --replay-faults --duration 15`) with zero blind spots.
  - *Acceptance Criteria:* Written Before vs. After metrics table proves reductions across metrics active series, Loki bytes/sec, Tempo spans/sec, and firing noise alerts, while all 4 fault scenarios are detected and diagnosed via Grafana + `mcp-grafana`.

### Provisioned Grafana Dashboards (Owner: Sanshrey)

- [ ] **DASH-01**: Provision Grafana dashboards under `telemetry/grafana/provisioning/dashboards/` covering (a) Cost-of-Noise Telemetry Savings (Before/After series, log bytes/sec, spans/sec, Alloy health) and (b) Fintech Golden Signals & Incident Diagnostics (Payments, Fraud, Ledger Reconciliation, Silent Mismatch).
  - *Acceptance Criteria:* Dashboards load automatically in Grafana (`:3000`) on container startup with zero broken panels and support embedding/linking from KuberPay UI.

### KuberPay Website Frontend & Grafana Integration (Owner: Samyak)

- [x] **FEUI-01**: Implement KuberPay design system and responsive minimal fintech SaaS shell in `services/frontend/` matching `.planning/research/DESIGN.md` (`#88A5C3`, `#AACDDC`, `#F0E4D2`, `#D0C4B6`, `#FFFFFF`, inspired by `https://capablverse.vercel.app/`).
  - *Acceptance Criteria:* All views use the documented palette and typography tokens, pass `npm run build` (`tsc -b && vite build`) with zero TypeScript errors, and serve cleanly via Nginx `:8080`.
- [x] **FEUI-02**: Build **Payments Interface** supporting invoice presets, corridor selection (`upi_collect`, `upi_qr`, `imps`, `card_3ds`), merchant tier, single & batch payment execution against `POST /api/pay`, and live clearing receipt.
  - *Acceptance Criteria:* User can submit single and 5-tx batch payments, copy `tx_id`, and view HTTP status, latency, and variance feedback in real time.
- [x] **FEUI-03**: Build **Transactions Interface** displaying filterable/searchable transaction activity, status outcomes (`200 OK`, `200 VARIANCE`, `5xx`), corridor/tier metadata, and `tx_id` inspection.
  - *Acceptance Criteria:* User can filter transactions by status/corridor/search term and inspect per-transaction authorization and clearing telemetry.
- [x] **FEUI-04**: Build **Fraud Detection Interface** surfacing risk evaluation flow (`fraud-check` `:8013` health, risk score indicators, timeout/decline visibility, and high-value transaction flagging).
  - *Acceptance Criteria:* User can monitor `fraud-check` service health, inspect risk/decline behavior during normal and `fraud_timeout` states, and trace flagged payments.
- [x] **FEUI-05**: Build **Settlements Interface** highlighting double-entry clearing (`charged_inr` vs `settled_inr`), clearing delta, silent mismatch (`HTTP 200` discrepancy) alerts, and ledger journal reconciliation.
  - *Acceptance Criteria:* Silent mismatches (`charged_inr != settled_inr` on `HTTP 200`) are visually highlighted with variance totals and `tx_id` correlation hints.
- [ ] **FEUI-06**: Integrate **Grafana Dashboards** directly into the KuberPay website (embedded panels/kiosk views and deep-links to Grafana `:3000` / Explore / Alerting) without exposing unauthenticated `/admin/*` or `/metrics` endpoints on Nginx.
  - *Acceptance Criteria:* Website displays live Grafana observability panels/views (with graceful fallback if Grafana frame/auth isn't active) and Nginx preserves security boundaries (`nginx.conf` does not expose `/admin/*` or `/metrics`).

### Shared Integration & Docker Coordination (Owner: Shared)

- [ ] **INTG-01**: Coordinate `docker-compose.yml` (e.g., Grafana embedding env vars `GF_SECURITY_ALLOW_EMBEDDING` / anonymous viewer if needed, dashboard provisioning mounts, memory limits) and verify full-stack startup (`docker compose up --build -d`) plus CI (`pytest -q`, `npm run build`, `docker compose config --quiet`).
  - *Acceptance Criteria:* Full 10-container stack starts healthy within laptop `mem_limit` bounds, CI checks pass 100%, and Frontend + Alloy + Grafana + `mcp-grafana` work cohesively end-to-end.

## v2 Requirements

Deferred beyond the 3–4 hour hackathon target unless time permits.

### Extended Platform Capabilities

- **HIST-01**: Persistent PostgreSQL storage for `ledger-service` double-entry records across container restarts.
- **AUTH-01**: Role-based merchant/operator authentication for KuberPay web UI and `/admin/fault` controls.
- **TEST-01**: Automated Playwright E2E and Vitest component suite for `services/frontend/`.

## Out of Scope

| Feature | Reason |
|---------|--------|
| External SQL database migration | Starter stack uses in-memory ledger `deque(maxlen=500)`; adding Postgres risks Docker memory overhead and breaks starter assumptions |
| Upstream PR to `grafanamumbai/cost-of-noise` | Explicitly prohibited in `README.md` |
| Disabling telemetry pipelines to fake cost reduction | Disqualified per `PROBLEM_STATEMENT.md`; must prove signal preservation via fault replay |
| Exposing `/admin/*` or `/metrics` on public frontend Nginx | Explicit security boundary noted in `services/frontend/nginx.conf` |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Owner | Phase | Status |
|-------------|-------|-------|--------|
| CARD-01 | Sanshrey | Phase 1 | Pending |
| CARD-02 | Sanshrey | Phase 1 | Pending |
| LOGS-01 | Sanshrey | Phase 2 | Pending |
| LOGS-02 | Sanshrey | Phase 2 | Pending |
| LOGS-03 | Sanshrey | Phase 2 | Pending |
| TRAC-01 | Sanshrey | Phase 3 | Pending |
| TRAC-02 | Sanshrey | Phase 3 | Pending |
| ALRT-01 | Sanshrey | Phase 4 | Pending |
| ALRT-02 | Sanshrey | Phase 4 | Pending |
| DASH-01 | Sanshrey | Phase 4 | Pending |
| FEUI-01 | Samyak | Phase 5 | Implemented (build verified; live browser check pending) |
| FEUI-02 | Samyak | Phase 5 | Implemented (build verified; live API check pending) |
| FEUI-03 | Samyak | Phase 5 | Implemented (build verified) |
| FEUI-04 | Samyak | Phase 5 | Implemented (build verified) |
| FEUI-05 | Samyak | Phase 5 | Implemented (build verified) |
| FEUI-06 | Samyak | Phase 6 | Observability page & Grafana container prepared; live embed pending Sanshrey dashboards |
| INTG-01 | Shared | Phase 6 | Pending |
| MCPV-01 | Sanshrey | Phase 7 | Pending |
| MCPV-02 | Shared | Phase 7 | Pending |

**Coverage:**
- v1 requirements: 19 total
- Mapped to phases: 19
- Unmapped: 0 ✓

---
*Requirements defined: 2026-12-19*
*Last updated: 2026-12-19 after initial definition*
