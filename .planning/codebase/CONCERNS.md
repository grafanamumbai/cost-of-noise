---
last_mapped_commit: 33f78ae63ee3d8b74617bef110e13e16892c9321
last_mapped_at: 2026-12-19
---
# Codebase Concerns

**Analysis Date:** 2026-12-19

## Intentional Track 2 Observability Traps (Target Fixes)

**High-Cardinality Prometheus Metrics:**
- Issue: `fintech_http_requests_total` exports `user_id`, `tx_id`, `request_id`, `instance_ip`; `fintech_payment_volume_inr_total` exports `user_id`, `tx_id` (`services/common/telemetry.py:27-37`). Alloy `prometheus.relabel "passthrough"` forwards all labels untouched (`telemetry/alloy/config.alloy:15-18`).
- Impact: Unbounded active time series (`prometheus_tsdb_head_series`) explosion on every transaction.
- Fix approach: Drop `user_id`, `tx_id`, `request_id`, `instance_ip` in `prometheus.relabel` inside `telemetry/alloy/config.alloy` while preserving `service`, `endpoint`, `status`, `status_code`, `corridor`, `merchant_tier`. (Keep Python `/metrics` compatible with `services/tests/test_payment_flow.py` or coordinate test updates.)

**Verbose Log Flood & PII Leaks:**
- Issue: All services run `start_debug_heartbeat` every 2s (`DEBUG` logs), `/health` logs `DEBUG` on every probe, and `emit_noisy_request_logs` logs `DEBUG` lines containing `email=<customer_email>` and `card_last4=<digits>` (`services/common/telemetry.py:134-220`). Alloy `loki.process "passthrough"` performs zero filtering or masking (`telemetry/alloy/config.alloy:63-66`).
- Impact: High Loki ingestion bytes/sec and unredacted PII stored in Loki.
- Fix approach: Configure `loki.process` `stage.drop` (drop `DEBUG` heartbeats & `/health` noise) and `stage.replace` (mask emails and `card_last4` / PANs) while retaining `WARN`/`ERROR` and `SILENT_SETTLEMENT_MISMATCH` with `trace_id`.

**100% Trace Ingestion Without Metric-First Pipeline:**
- Issue: `otelcol.processor.batch "default"` exports 100% of traces (including `/health` and routine `200` payments) directly to Tempo with no `spanmetrics` connector or `tail_sampling` (`telemetry/alloy/config.alloy:39-48`).
- Impact: Excessive Tempo span ingestion and blind spot risk if traces are naively sampled down without `spanmetrics`.
- Fix approach: Add `otelcol.connector.spanmetrics` (with exemplars) before sampling, filter out `/health` spans, and add `otelcol.processor.tail_sampling` (5–10% baseline on healthy `200`s, 100% retention on `5xx`, `>800ms`, high-value INR, and `silent_mismatch`).

**Alert Fatigue & Missing Symptom Alerts:**
- Issue: `telemetry/grafana/provisioning/alerting/noisy-alerts.yaml` defines 4 noisy/duplicate rules (`p95 > 20ms`, duplicate `p90 > 15ms`, `rate > 0`, `head_series > 200`, all `for: 0s`) and zero symptom alerts for `5xx` burn, p95 latency SLA, or `fintech_silent_settlement_mismatch_total`.
- Impact: Constant alert noise buries real production incidents (`gateway_503`, `slow_settlement`, `silent_mismatch`, `fraud_timeout`).

## Missing Capabilities & Integration Gaps

**No Provisioned Grafana Dashboards:**
- Problem: `telemetry/grafana/provisioning/` lacks a `dashboards/` directory and dashboard JSONs.
- Blocks: Sanshrey's dashboard deliverables and Samyak's website Grafana integration.

**Frontend Prototype vs. KuberPay Target Scope:**
- Problem: `services/frontend/src/App.tsx` is a single-page checkout simulator using generic slate/blue styling (`#1D4ED8`, `#F6F8FA`), lacking dedicated Payments, Transactions, Fraud Detection, Settlements interfaces, Grafana embeds, and the KuberPay design palette (`#88A5C3`, `#AACDDC`, `#F0E4D2`, `#D0C4B6`, `#FFFFFF`).
- Safe modification: `services/frontend/nginx.conf` currently only proxies `/api/pay` and `/health/{gateway,ledger,fraud}`. Any new read/telemetry/Grafana APIs needed by the UI must be explicitly routed cleanly without exposing unauthenticated mutation endpoints unintentionally.

**In-Memory Backend State:**
- Problem: `ledger-service` stores only 500 entries in a Python `deque`; `payment-gateway` fault mode is process-local memory.
- Impact: Container restarts reset transaction history and fault state.

## Fragile Areas & Dependencies

**Loki & Tempo Root Volume Ownership:**
- Files: `docker-compose.yml:44-65`
- Why fragile: Both `tempo` and `loki` run as `user: "root"` for named volume permissions on laptops. Do not remove without testing volume initialization.

**Grafana Alloy Memory Budget:**
- Files: `docker-compose.yml:17` (`mem_limit: 256m`)
- Why fragile: `otelcol.processor.tail_sampling` buffers traces in memory (`decision_wait`); excessive `num_traces` or `decision_wait` under burst load could OOM Alloy at `256m`. Tune `num_traces`, `expected_new_traces_per_sec`, and `decision_wait` conservatively.

---

*Concerns audit: 2026-12-19*
