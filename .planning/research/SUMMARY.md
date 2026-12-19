# Project Research Summary

**Project:** KuberPay
**Domain:** Fintech Observability Cost Optimization & Minimal SaaS Frontend (Observability Mumbai Track 2)
**Researched:** 2026-12-19
**Confidence:** HIGH

## Executive Summary

KuberPay is built atop the Track 2 *Cost of Noise* starter repository containing three Python 3.12 FastAPI microservices (`payment-gateway`, `ledger-service`, `fraud-check`), a React 18 + Vite + Tailwind v4 frontend (`services/frontend/`), a traffic/fault replay generator (`traffic-gen`), and a full Grafana Alloy -> Prometheus / Loki / Tempo / Grafana stack. All intentional noise traps — unbounded metric labels (`user_id`, `tx_id`, `request_id`, `instance_ip`), `DEBUG` heartbeats + PII log leaks (`customer_email`, `card_last4`), 100% unfiltered trace ingestion without `spanmetrics`, and 4 flapping legacy alerts — are currently active and unoptimized.

The optimal strategy splits cleanly along the team's ownership boundaries: **Sanshrey** implements all ingestion cuts and signal preservation inside `telemetry/` (Alloy River pipeline, Grafana provisioned dashboards, symptom-based Unified Alerting, and `mcp-grafana`) without breaking Python unit tests (`pytest -q`), while **Samyak** transforms `services/frontend/` into the premium minimal KuberPay fintech SaaS interface (`.planning/research/DESIGN.md` palette `#88A5C3`, `#AACDDC`, `#F0E4D2`, `#D0C4B6`, `#FFFFFF`, inspired by `https://capablverse.vercel.app/`) spanning Payments, Transactions, Fraud Detection, Settlements, and Grafana dashboard integration. Both tracks converge in **Shared** Docker coordination, Before vs. After benchmarking, and live fault replay verification.

The highest technical risks are (1) accidentally sampling away `HTTP 200` `silent_mismatch` traces or dropping `SILENT_SETTLEMENT_MISMATCH` logs that contain `status=200`, (2) exceeding Alloy's `256m` container memory limit with `tail_sampling` unless `/health` spans are filtered upstream, and (3) Grafana iframe embedding restrictions when integrating dashboards into the website. Each risk is mapped directly to phase verification gates.

## Key Findings

### Recommended Stack
- **Observability Pipeline:** `grafana/alloy:v1.5.1` (`prometheus.relabel`, `loki.process`, `otelcol.processor.filter`, `otelcol.connector.spanmetrics`, `otelcol.processor.tail_sampling`) feeding `prom/prometheus:v3.0.1`, `grafana/loki:3.3.2`, `grafana/tempo:2.6.1`, and `grafana/grafana:11.4.0` + `mcp-grafana`.
- **Frontend:** React `18.3.1`, TypeScript `~5.7.2`, Vite `6.0.5`, Tailwind CSS `4.0.0`, `lucide-react` `0.468.0`, served by Nginx `1.27-alpine` (`:8080`).
- **Backend (Existing Starter):** Python `3.12`, FastAPI `0.115.6`, OpenTelemetry `1.29.0`, `prometheus-client==0.21.1`, `pytest==8.3.4`.

### Expected Features
- **Sanshrey:** Cardinality optimization (`CARD-01..02`), Log filtering & PII masking (`LOGS-01..03`), Metric-first `spanmetrics` & tail sampling (`TRAC-01..02`), Alert cleanup & symptom rules (`ALRT-01..02`), Provisioned Dashboards (`DASH-01`), and `mcp-grafana` setup (`MCPV-01`).
- **Samyak:** Design system & shell (`FEUI-01`), Payments (`FEUI-02`), Transactions (`FEUI-03`), Fraud Detection (`FEUI-04`), Settlements (`FEUI-05`), and Grafana Dashboard Integration (`FEUI-06`).
- **Shared:** Docker coordination (`INTG-01`) and Before vs. After + live fault replay verification (`MCPV-02`).

### Architecture Approach
Keep high-cardinality dropping, log filtering, PII redaction, and trace sampling inside `telemetry/alloy/config.alloy` so backend contracts and `services/tests/` stay intact. Modularize `services/frontend/src/` around a shared palette/token system (`.planning/research/DESIGN.md`) and typed state store while preserving Nginx's strict boundary (no `/admin/*` or `/metrics` exposure).

### Critical Pitfalls
1. **`HTTP 200` `silent_mismatch` blind spot:** Must match `fintech.silent_mismatch` attribute in `tail_sampling` and alert on `fintech_silent_settlement_mismatch_total`.
2. **Alloy `256m` memory ceiling:** Drop `/health` spans before `tail_sampling` and tune `decision_wait` / `num_traces`.
3. **Unit test breakage:** Do not strip `user_id`/`tx_id` in `services/common/telemetry.py` without updating tests — strip them in Alloy `prometheus.relabel`.
4. **Grafana iframe restrictions:** Coordinate `GF_SECURITY_ALLOW_EMBEDDING` in `docker-compose.yml` during Shared integration.

## Implications for Roadmap

Suggested 7-phase roadmap respecting **Sanshrey** (Phases 1–4), **Samyak** (Phase 5), and **Shared** (Phases 6–7) ownership boundaries so Phases 1–4 and Phase 5 can execute in parallel without merge conflicts:

### Phase 1: High-Cardinality Metric Optimization (Owner: Sanshrey)
**Delivers:** `prometheus.relabel` cardinality cuts in `telemetry/alloy/config.alloy` + Before baseline capture (`CARD-01`, `CARD-02`).
**Avoids:** Breaking `services/tests/test_payment_flow.py`.

### Phase 2: Log Filtering & PII Redaction (Owner: Sanshrey)
**Delivers:** `loki.process` `stage.drop` and `stage.replace` masking in `telemetry/alloy/config.alloy` (`LOGS-01`, `LOGS-02`, `LOGS-03`).
**Avoids:** Dropping `SILENT_SETTLEMENT_MISMATCH` (`status=200`) or breaking `trace_id` correlation.

### Phase 3: Metric-First Pipeline & Tail-Based Trace Sampling (Owner: Sanshrey)
**Delivers:** `/health` span drop + `otelcol.connector.spanmetrics` + `otelcol.processor.tail_sampling` (`TRAC-01`, `TRAC-02`).
**Avoids:** Blind sampling of `silent_mismatch` and Alloy OOM under `256m` limit.

### Phase 4: Alert Noise Cleanup, Symptom Alerts & Provisioned Dashboards (Owner: Sanshrey)
**Delivers:** Cleaned `telemetry/grafana/provisioning/alerting/` rules + provisioned `dashboards/` (`ALRT-01`, `ALRT-02`, `DASH-01`).

### Phase 5: KuberPay Minimal Fintech SaaS Frontend (Owner: Samyak)
**Delivers:** Complete `.planning/research/DESIGN.md` UI system and Payments, Transactions, Fraud Detection, and Settlements interfaces in `services/frontend/` (`FEUI-01`..`FEUI-05`). Runs cleanly in parallel with Phases 1–4.

### Phase 6: Grafana Website Integration & Docker Coordination (Owner: Samyak + Shared)
**Delivers:** Embedded Grafana observability views in KuberPay UI (`FEUI-06`) + coordinated `docker-compose.yml` settings (`INTG-01`).

### Phase 7: Grafana MCP & Live Fault Replay Verification (Owner: Sanshrey + Shared)
**Delivers:** `mcp-grafana` verification (`MCPV-01`), complete Before vs. After metrics report, and live `POST /admin/fault` + `traffic-gen --replay-faults` validation (`MCPV-02`).

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All versions verified directly from repo manifests and `docker-compose.yml` |
| Features | HIGH | Directly derived from `PROBLEM_STATEMENT.md` and team ownership specs |
| Architecture | HIGH | Directly verified from `services/` and `telemetry/` files |
| Pitfalls | HIGH | Grounded in actual code (`app.py`, `telemetry.py`, `test_payment_flow.py`, `nginx.conf`) |

---
*Research completed: 2026-12-19*
*Ready for roadmap: yes*
