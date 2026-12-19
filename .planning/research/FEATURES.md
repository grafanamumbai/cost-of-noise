# Feature Research

**Domain:** Fintech Payment Operations UI + Observability Cost-Optimization Pipeline
**Researched:** 2026-12-19
**Confidence:** HIGH (grounded in `PROBLEM_STATEMENT.md`, `README.md`, `services/frontend/`, and `telemetry/`)

## Feature Landscape

### Table Stakes (Judges & Users Expect These)

| Feature | Why Expected | Owner | Complexity | Notes |
|---------|--------------|-------|------------|-------|
| High-cardinality label stripping in Alloy | Core Deliverable 1: stop `prometheus_tsdb_head_series` explosion | Sanshrey | LOW | Drop `user_id`, `tx_id`, `request_id`, `instance_ip`; keep `service`, `endpoint`, `status`/`status_code`, `corridor`, `merchant_tier` |
| Log noise drop & PII redaction | Core Deliverable 2: cut Loki `bytes_rate` & remove email/card leaks | Sanshrey | MEDIUM | Drop `DEBUG` heartbeats + `/health` probes; `stage.replace` on `email=` and `card_last4=` while preserving `WARN`/`ERROR` + `SILENT_SETTLEMENT_MISMATCH` |
| Metric-first `spanmetrics` + tail sampling | Core Deliverable 3: keep exact RED metrics while cutting Tempo spans | Sanshrey | MEDIUM | `otelcol.connector.spanmetrics` before `otelcol.processor.tail_sampling` (5–10% healthy `200`, 100% errors / `>800ms` / high-value INR / `silent_mismatch`) |
| Alert noise cleanup + symptom alerts | Core Deliverable 4: eliminate flapping rules, catch real incidents | Sanshrey | MEDIUM | Remove `noisy-alerts.yaml` noise; alert on `5xx` burn, p95 latency, and `fintech_silent_settlement_mismatch_total` |
| `mcp-grafana` + live fault replay proof | Core Deliverable 5: live judging verification with zero blind spots | Sanshrey / Shared | MEDIUM | Prove Before vs. After metrics + live `POST /admin/fault` diagnosis |
| KuberPay multi-interface Fintech SaaS UI | Samyak's core scope: Payments, Transactions, Fraud Detection, Settlements | Samyak | MEDIUM | Implements `.planning/research/DESIGN.md` (`#88A5C3`, `#AACDDC`, `#F0E4D2`, `#D0C4B6`, `#FFFFFF`) |
| Embedded Grafana observability in website | Connects Samyak's UI with Sanshrey's provisioned dashboards | Samyak + Sanshrey | MEDIUM | Embed/link Cost-of-Noise & Fintech Golden Signals without exposing `/admin/*` |

### Differentiators (Competitive Advantage)

| Feature | Value Proposition | Owner | Complexity | Notes |
|---------|-------------------|-------|------------|-------|
| Dedicated Cost-of-Noise Before/After Grafana Dashboard | Visualizes exact series, log byte, and span reduction live for judges | Sanshrey | MEDIUM | Embedded directly inside KuberPay's Observability view |
| Silent Settlement Variance Spotlight (`HTTP 200` mismatch) | Highlights the hardest Track 2 trap (`charged_inr != settled_inr` returning `200`) across UI, metrics, logs, and traces | Samyak + Sanshrey | LOW | Correlates `tx_id` in UI Settlements view with Tempo/Loki |
| Exemplar-linked Metric-to-Trace drilldown | Proves metric-first sampling keeps trace diagnostics 1-click away | Sanshrey | LOW | Uses already-configured `exemplarTraceIdDestinations` |

### Anti-Features (Commonly Requested, Often Problematic)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Exposing `/admin/fault` chaos buttons in public Nginx UI | Convenient for demos | `nginx.conf` explicitly forbids exposing `/admin/*` or `/metrics`; security anti-pattern | Trigger chaos via `traffic-gen --replay-faults` or localhost `:8011/admin/fault` |
| Dropping all `200` traces unconditionally | Maximum Tempo savings | Drops `silent_mismatch` (`HTTP 200`) and slow (`>800ms`) `200` settlements — fails fault replay! | Tail-sample on `fintech.silent_mismatch == true`, latency `>800ms`, high-value INR, and `status_code >= 500` |
| Dropping `tx_id` from logs | Saves bytes | Destroys `SILENT_SETTLEMENT_MISMATCH` audit trail & `derivedFields` correlation | Keep `tx_id` & `trace_id` in `WARN`/`ERROR` logs; drop `DEBUG` volume and redact PII only |

## Feature Dependencies

```text
[CARD-01/02 Alloy Relabel] ──┐
[LOGS-01/02/03 Loki Process] ├──> [DASH-01 Provisioned Dashboards] ──> [FEUI-06 UI Grafana Integration]
[TRAC-01/02 Spanmetrics+Tail]┤                                               ▲
[ALRT-01/02 Symptom Alerts] ─┘                                               │
                                                                 [FEUI-01..05 KuberPay UI]
All of the above ──> [INTG-01 Shared Docker Coordination] ──> [MCPV-01/02 Live Fault Replay]
```

## MVP Definition

### Launch With (v1 — Hackathon Submission)
- [x] Existing starter microservices & traffic generator preserved intact
- [ ] All 5 Track 2 deliverables implemented in `telemetry/` and verified via Before/After + `mcp-grafana`
- [ ] KuberPay minimal fintech SaaS UI (`#88A5C3`, `#AACDDC`, `#F0E4D2`, `#D0C4B6`, `#FFFFFF`) covering Payments, Transactions, Fraud Detection, Settlements, and Grafana dashboard integration

### Future Consideration (v2+)
- Persistent database backing for `ledger-service`
- User authentication & RBAC for merchant/operator personas

## Feature Prioritization Matrix

| Feature | User / Judge Value | Implementation Cost | Priority |
|---------|--------------------|---------------------|----------|
| Deliverable 1–4 Alloy & Alerting Pipeline | HIGH | LOW–MEDIUM | P1 |
| Deliverable 5 `mcp-grafana` & Fault Replay | HIGH | LOW | P1 |
| KuberPay 5-Interface SaaS UI (`.planning/research/DESIGN.md`) | HIGH | MEDIUM | P1 |
| Provisioned Dashboards + Website Embed | HIGH | MEDIUM | P1 |

## Sources

- `PROBLEM_STATEMENT.md` (5 Mandatory Deliverables)
- `services/frontend/src/App.tsx`, `services/frontend/nginx.conf`
- `telemetry/alloy/config.alloy`, `telemetry/grafana/provisioning/alerting/noisy-alerts.yaml`

---
*Feature research for: KuberPay (Observability Mumbai Track 2)*
*Researched: 2026-12-19*
