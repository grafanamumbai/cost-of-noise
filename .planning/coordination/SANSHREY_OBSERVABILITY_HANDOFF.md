# Observability Coordination Handoff (for Sanshrey / `feature/sanshrey-observability`)

> **Branch checked:** `origin/feature/sanshrey-observability` (HEAD `33f78ae`, matching `main`).
> Per project ownership rules, Samyak has NOT modified any files in `telemetry/` or Grafana provisioning in `docker-compose.yml`.

## 1. Required Changes for Live Embedded Grafana & Track 2 Cost Cuts

### A. Enable Grafana Iframe Embedding (`docker-compose.yml`)
Add under `services.grafana.environment` in `docker-compose.yml`:
```yaml
GF_SECURITY_ALLOW_EMBEDDING: "true"
```
This allows KuberPay (`http://localhost:8080` -> System Health -> `5. Live Grafana Dashboards`) to embed dashboards safely without `X-Frame-Options` browser blocking, while keeping Grafana credentials private.

### B. High-Cardinality Metric Drop (`telemetry/alloy/config.alloy`)
Replace `prometheus.relabel "passthrough"` with `prometheus.relabel "drop_high_cardinality"`:
```river
prometheus.relabel "drop_high_cardinality" {
  rule {
    action = "labeldrop"
    regex  = "user_id|tx_id|request_id|instance_ip"
  }
  forward_to = [prometheus.remote_write.local.receiver]
}
```
Update `prometheus.scrape "fintech_services"` `forward_to` target accordingly.
- Preserves: `service`, `endpoint`, `status`, `status_code`, `corridor`, `merchant_tier`.
- Drops unbounded IDs so `prometheus_tsdb_head_series` stays bounded (target <= 150 active series).

### C. Log Noise Filtering & PII Redaction (`telemetry/alloy/config.alloy`)
Replace `loki.process "passthrough"` with:
```river
loki.process "filter_and_redact" {
  stage.drop {
    expression = ".*(heartbeat_ok|health_probe| level=DEBUG | DEBUG ).*"
  }
  stage.replace {
    expression = "([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,})"
    replace    = "[REDACTED_EMAIL]"
  }
  stage.replace {
    expression = "card_last4=(\\d{4})"
    replace    = "card_last4=[REDACTED]"
  }
  forward_to = [loki.write.default.receiver]
}
```
- Drops noisy `DEBUG` heartbeats and `/health` probe logs.
- Redacts customer emails and card digits before writing to Loki.
- Retains 100% of `WARN`, `ERROR`, and `SILENT_SETTLEMENT_MISMATCH` logs with `trace_id`.

### D. Metric-First Spanmetrics & Tail Sampling (`telemetry/alloy/config.alloy`)
Insert `otelcol.processor.filter`, `otelcol.connector.spanmetrics`, and `otelcol.processor.tail_sampling` before `otelcol.exporter.otlp.tempo`:
- Drop `/health` spans before storage.
- Derive `spanmetrics` RED counters/histograms with exemplars BEFORE tail sampling.
- Tail-sampling policy (`decision_wait = "5s"`, `num_traces = 5000` to fit safely inside `256m` `mem_limit`):
  1. Keep 100% `status_code == ERROR` (`5xx`, `504` timeouts).
  2. Keep 100% slow traces (`latency > 800ms`).
  3. Keep 100% `fintech.silent_mismatch == true` (`HTTP 200` drift).
  4. Keep 100% high-value INR (`fintech.amount_inr >= 5000`).
  5. Sample 10% probabilistic of routine healthy transactions.

### E. Alert Noise Cleanup & Provisioned Dashboards
- Silence or remove `noisy_latency_flap_1`, `noisy_latency_flap_2_dup`, `noisy_traffic_present`, and `noisy_series_warning` in `telemetry/grafana/provisioning/alerting/noisy-alerts.yaml`.
- Replace with symptom alerts (`5xx Error Burn`, `P95 Latency > 800ms`, `Silent Settlement Mismatch`).
- Provision dashboards in `telemetry/grafana/provisioning/dashboards/` with UIDs:
  - `kuberpay-cost-of-noise`
  - `kuberpay-fintech-signals`
  (KuberPay's UI defaults to those exact UIDs.)
