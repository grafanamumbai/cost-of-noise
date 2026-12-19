# KuberPay

## What This Is

KuberPay is a fintech payment authorization, fraud scoring, and double-entry settlement platform built for the **Observability Mumbai** hackathon (**Track 2 — The Cost of Noise: Smarter Signals, Lower Bills**). It pairs an executive-grade minimal fintech SaaS web application (checkout, payments, transactions, fraud detection, settlements, and embedded Grafana observability) with an optimized Grafana Alloy telemetry pipeline feeding Prometheus, Loki, Tempo, Grafana Unified Alerting, and `mcp-grafana`.

## Core Value

Cut observability ingestion costs (metric active series, log bytes/sec, trace spans/sec, and alert noise) without blinding incident detection across `503` outages, slow settlements, fraud timeouts, and silent HTTP `200` settlement mismatches.

## Requirements

### Validated

- ✓ Python 3.12 FastAPI microservices (`payment-gateway` `:8011`, `ledger-service` `:8012`, `fraud-check` `:8013`) with OpenTelemetry OTLP gRPC and Prometheus `/metrics` — existing
- ✓ Continuous traffic and fault-replay generator (`traffic-gen`) supporting `normal`, `gateway_503`, `slow_settlement`, `silent_mismatch`, and `fraud_timeout` modes — existing
- ✓ React 18 + TypeScript + Vite + Tailwind v4 checkout simulator served by Nginx `:8080` with `/api/pay` and `/health/*` proxies — existing
- ✓ Full Docker Compose observability stack (`grafana/alloy:v1.5.1`, `prom/prometheus:v3.0.1`, `grafana/loki:3.3.2`, `grafana/tempo:2.6.1`, `grafana/grafana:11.4.0`) with datasource cross-linking — existing
- ✓ Baseline unit test suite (`pytest -q` in `services/tests/`) and GitHub Actions CI (`.github/workflows/ci.yml`) — existing

### Active

- [ ] **Deliverable 1 — High-Cardinality Metric Optimization:** Drop unbounded labels (`user_id`, `tx_id`, `request_id`, `instance_ip`) in Alloy while preserving `service`, `endpoint`, `status`/`status_code`, `corridor`, and `merchant_tier`, with measured Before vs. After `prometheus_tsdb_head_series` and ingestion rates.
- [ ] **Deliverable 2 — Log Filtering & PII Redaction:** Filter repetitive `DEBUG` heartbeats and `/health` probe logs in `loki.process`, mask customer emails and card metadata (`card_last4`), and retain 100% of `WARN`/`ERROR` and `SILENT_SETTLEMENT_MISMATCH` audit logs with `trace_id` correlation.
- [ ] **Deliverable 3 — Metric-First Pipeline & Tail-Based Trace Sampling:** Add `otelcol.connector.spanmetrics` (with exemplars) before sampling, drop `/health` spans, and configure `otelcol.processor.tail_sampling` (5–10% baseline on healthy `200`s; 100% retention on `5xx`, `>800ms`, high-value INR, and `silent_mismatch`).
- [ ] **Deliverable 4 — Alert Noise Cleanup & Incident-Safe Alerting:** Replace noisy/duplicate rules in `telemetry/grafana/provisioning/alerting/noisy-alerts.yaml` with symptom-based actionable alerts (`5xx` burn, p95 latency SLA, and HTTP `200` `fintech_silent_settlement_mismatch_total`).
- [ ] **Deliverable 5 — Grafana MCP & Live Fault Replay Verification:** Connect `mcp-grafana` to `http://localhost:3000`, run live fault replay (`POST /admin/fault` and `traffic-gen --replay-faults`), and verify zero blind spots across metrics, logs, traces, and alerts.
- [ ] **KuberPay Frontend Suite & Grafana Integration:** Redesign and expand `services/frontend/` following `.planning/research/DESIGN.md` (`#88A5C3`, `#AACDDC`, `#F0E4D2`, `#D0C4B6`, `#FFFFFF`, inspired by `https://capablverse.vercel.app/`) with dedicated Payments, Transactions, Fraud Detection, Settlements interfaces, and live Grafana dashboard integration.
- [ ] **Provisioned Grafana Dashboards:** Provision executive Cost-of-Noise (Before vs. After) and Fintech Incident Health dashboards in `telemetry/grafana/provisioning/dashboards/`.

### Out of Scope

- Replacing FastAPI/React core stack or introducing an external relational DB — Docker Compose portability and organizer starter structure must stay intact.
- Opening pull requests upstream to `grafanamumbai/cost-of-noise` — forbidden by hackathon ground rules (`README.md`).
- Blindly dropping errors or disabling pipelines to fake savings — explicitly disqualified (`PROBLEM_STATEMENT.md`).
- Exposing unauthenticated `/admin/*` or `/metrics` endpoints publicly via Nginx (`services/frontend/nginx.conf` security boundary).

## Context

- **Event & Track:** Observability Mumbai Hackathon — Track 2: *The Cost of Noise: Smarter Signals, Lower Bills*.
- **Repository State:** Forked starter kit on branch `feature/samyak-website`. Application code (`services/`) and observability configs (`telemetry/`) currently contain intentional Track 2 traps and are untouched during GSD initialization.
- **Team Ownership Boundaries:**
  - **Samyak:** Complete website frontend, UI/UX, Payments interface, Transactions interface, Fraud detection interface, Settlements interface, and Grafana dashboard integration into website.
  - **Sanshrey:** Grafana dashboards, Grafana Alloy optimization, Prometheus cardinality, Loki filtering & PII redaction, Tempo sampling, Grafana alerting, and Grafana MCP (`mcp-grafana`).
  - **Shared:** Integration, Docker coordination, Before/After verification, and live fault replay.

## Constraints

- **Ownership Boundary:** Samyak owns `services/frontend/` (and frontend-facing read-only proxy routes); Sanshrey owns `telemetry/` and `mcp-grafana` setup; backend changes in `services/` require Shared coordination so `pytest -q` and organizer replay traps stay valid.
- **Memory & Portability:** All 10 containers run within strict `mem_limit` bounds in `docker-compose.yml` (`48m`–`384m`, e.g., Alloy `256m`). Tail-sampling buffers must fit comfortably in `256m`.
- **Non-Destructive Verification:** Every ingestion cut must prove Before vs. After savings AND pass `traffic-gen --replay-faults` plus `POST /admin/fault` live judging verification.
- **Design System:** Strictly adhere to `.planning/research/DESIGN.md` palette (`#88A5C3`, `#AACDDC`, `#F0E4D2`, `#D0C4B6`, `#FFFFFF`) and minimal fintech SaaS aesthetic inspired by `https://capablverse.vercel.app/`.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Enforce cardinality & log/trace optimization in Grafana Alloy (`telemetry/alloy/config.alloy`) first | Preserves raw `/metrics` contract tested by `services/tests/test_payment_flow.py` and centralizes Track 2 ingestion cuts | — Pending |
| Separate `.planning/research/DESIGN.md` as single canonical UI contract | Keeps Samyak's 5-interface frontend build aligned on `#88A5C3`/`#AACDDC`/`#F0E4D2`/`#D0C4B6`/`#FFFFFF` tokens without duplicating specs | — Pending |
| Plan Samyak (Frontend) and Sanshrey (Observability) as parallelizable tracks converging on Shared Integration & Verification | Reflects exact team ownership boundaries and prevents merge conflicts between `services/frontend/` and `telemetry/` | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-19 after initialization*
