# Pitfalls Research

**Domain:** Grafana Alloy Telemetry Optimization & Fintech SaaS Frontend
**Researched:** 2026-12-19
**Confidence:** HIGH (grounded in actual repo code, `docker-compose.yml`, and `services/tests/`)

## Critical Pitfalls

### Pitfall 1: Dropping `silent_mismatch` Traces Because They Return `HTTP 200`
**What goes wrong:** Tail-sampling policies that only keep `status_code >= 500` and `latency > 800ms` sample away 90–95% of `silent_mismatch` incidents, because `payment-gateway` deliberately returns `HTTP 200 OK` with normal latency while posting 10% to the ledger (`services/payment_gateway/app.py:137-151`).
**Why it happens:** Developers equate incidents with HTTP `5xx` or slow latency.
**How to avoid:** Add an explicit `string_attribute` tail-sampling policy for `fintech.silent_mismatch == "true"` (or boolean `true` / `fintech.ledger_mismatch == true`) plus a numeric/string policy for high-value `fintech.amount_inr >= 5000`, AND alert on `increase(fintech_silent_settlement_mismatch_total[2m]) > 0`.
**Warning signs:** `SILENT_SETTLEMENT_MISMATCH` appears in Loki or UI Clearing Delta, but Tempo trace lookup for that `tx_id` returns 404.
**Phase to address:** Phase 3 (Tracing & Tail Sampling) and Phase 4 (Alerting).

### Pitfall 2: Alloy OOM Kill Under `mem_limit: 256m` During `tail_sampling`
**What goes wrong:** `otelcol.processor.tail_sampling` buffers complete trace trees in memory. With default `num_traces = 50000` and high `traffic-gen` bursts, Alloy can exceed `256m` (`docker-compose.yml:17`) and restart mid-demo.
**Why it happens:** Filtering `/health` *after* `tail_sampling` instead of *before* it wastes buffer slots on health probes, and overly large `decision_wait` / `num_traces` spikes heap usage.
**How to avoid:** Drop `/health` spans using `otelcol.processor.filter` *before* `otelcol.processor.tail_sampling`, set bounded `decision_wait` (e.g., `3s`–`5s`) and `num_traces` (e.g., `5000`–`10000`), and monitor `container_memory_usage_bytes` / Alloy `:12345`.
**Warning signs:** Alloy container restarts or `tail_sampling` dropped-span warnings in `docker compose logs alloy`.
**Phase to address:** Phase 3 (Tracing & Tail Sampling).

### Pitfall 3: Breaking Existing Unit Tests (`test_payment_flow.py`)
**What goes wrong:** Removing `user_id` or `tx_id` from Python `FINTECH_REQUESTS_TOTAL` in `services/common/telemetry.py` causes `services/tests/test_payment_flow.py:58-59` (`assert 'user_id="usr_99991"' in metrics_text` and `assert "tx_id=" in metrics_text`) to fail.
**Why it happens:** The starter test suite specifically asserts the raw `/metrics` endpoint emits the intentional high-cardinality trap so Alloy has real noise to filter.
**How to avoid:** Implement `labeldrop` in `telemetry/alloy/config.alloy` (`prometheus.relabel`) rather than removing labels from `services/common/telemetry.py`.
**Warning signs:** `pytest -q` fails on `test_happy_payment_and_high_cardinality_metrics`.
**Phase to address:** Phase 1 (Cardinality Optimization).

### Pitfall 4: Dropping `trace_id` or Breaking Loki Structured Metadata When Filtering Logs
**What goes wrong:** Aggressive regex `stage.replace` or dropping fields breaks `derivedFields` (`trace_?id"?[:=]"?([a-f0-9]{32})`) in `telemetry/grafana/provisioning/datasources/datasources.yaml:25` or drops `SILENT_SETTLEMENT_MISMATCH` / `ledger_amount_divergence` logs.
**Why it happens:** Matching too broadly on `DEBUG` or `200` substrings (notice `SILENT_SETTLEMENT_MISMATCH` contains `status=200` in `services/payment_gateway/app.py:147`!).
**How to avoid:** Drop logs strictly by severity (`severity_text == "DEBUG"` or `level=DEBUG`) or explicit `heartbeat_ok` / `health_probe` markers, and scope PII `stage.replace` regexes strictly to email addresses and `card_last4=\d{4}` so `trace_id` and `tx_id` remain intact.
**Warning signs:** Tempo `tracesToLogsV2` returns empty results during `silent_mismatch` fault replay.
**Phase to address:** Phase 2 (Log Filtering & PII Redaction).

### Pitfall 5: Grafana Iframe Embedding Blocked by Default X-Frame-Options
**What goes wrong:** KuberPay frontend embeds Grafana dashboards via `<iframe>`, but Grafana refuses framing (`X-Frame-Options: deny`) or forces a login prompt inside the iframe.
**Why it happens:** `docker-compose.yml` does not set `GF_SECURITY_ALLOW_EMBEDDING=true` or anonymous viewer access by default.
**How to avoid:** Coordinate `GF_SECURITY_ALLOW_EMBEDDING=true` (and `GF_AUTH_ANONYMOUS_ENABLED=true` / `GF_AUTH_ANONYMOUS_ORG_ROLE=Viewer` if desired for read-only kiosk embeds) in Phase 6 (`INTG-01`), AND implement a clean fallback card with direct deep-links in Samyak's Observability view.
**Warning signs:** Blank iframe or `Refused to display 'http://localhost:3000/...' in a frame` in browser console.
**Phase to address:** Phase 6 (Website Grafana Integration & Shared Coordination).

### Pitfall 6: Measuring `prometheus_tsdb_head_series` Immediately After Hot-Reload
**What goes wrong:** Hot-reloading Alloy (`POST :12345/-/reload`) stops ingesting old high-cardinality series, but existing TSDB head series remain in Prometheus memory until head compaction/chunk expiry, making Before vs. After look unchanged for a few minutes.
**Why it happens:** Prometheus TSDB head retains recently active series across a head block window.
**How to avoid:** Capture the **Before** baseline first, then either track `rate(prometheus_tsdb_head_series_created_total[1m])` / active series over time or restart Prometheus with a clean volume (`docker compose down -v` or `prometheus_data` reset) for clean steady-state After comparison (documenting the exact measurement methodology).
**Warning signs:** `prometheus_tsdb_head_series` stays flat immediately after `/-/reload`.
**Phase to address:** Phase 1 & Phase 7 (Before/After Verification).

## "Looks Done But Isn't" Checklist

- [ ] **Cardinality cuts:** Verified `label_values(fintech_http_requests_total, user_id)` is empty AND `corridor` / `merchant_tier` breakdowns still work AND `pytest -q` still passes.
- [ ] **Log PII masking:** Verified both `email=...` and `card_last4=...` are masked even on `INFO`/`WARN`/`ERROR` lines if present, while `SILENT_SETTLEMENT_MISMATCH` and `trace_id` remain intact.
- [ ] **Tail sampling:** Verified `silent_mismatch` (`HTTP 200`) and `slow_settlement` (`>800ms`) traces are 100% retained in Tempo, not just `5xx` errors.
- [ ] **Alerting:** Verified zero alerts fire during 3+ minutes of normal traffic AND all 4 fault modes fire and auto-resolve.
- [ ] **Frontend security:** Verified `services/frontend/nginx.conf` does NOT proxy `/admin/*` or `/metrics`.

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Breaking `test_payment_flow.py` | Phase 1 | Run `pytest -q` after Alloy relabel |
| `status=200` in `SILENT_SETTLEMENT_MISMATCH` log | Phase 2 | Query Loki during `silent_mismatch` replay |
| Dropping `silent_mismatch` `200` traces / Alloy OOM | Phase 3 | Inspect Tempo traces + Alloy container memory during replay |
| Noisy alerts burying real incidents | Phase 4 | Observe Grafana Alerting state across normal & fault modes |
| Grafana iframe framing blocked | Phase 6 | Verify embedded dashboards render in `:8080` browser UI |
| Stale Prometheus TSDB head series in After check | Phase 7 | Record clean Before/After series & rate snapshots |

## Sources

- `services/common/telemetry.py`, `services/payment_gateway/app.py`, `services/tests/test_payment_flow.py`, `docker-compose.yml`, `telemetry/grafana/provisioning/datasources/datasources.yaml`.

---
*Pitfalls research for: KuberPay (Observability Mumbai Track 2)*
*Researched: 2026-12-19*
