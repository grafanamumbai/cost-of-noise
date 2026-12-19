# KuberPay — Grafana Cloud Dual-Export Deployment Guide

**Target Stack:** `https://playfulredwood3094.grafana.net`  
**OTLP Gateway:** `https://otlp-gateway-prod-ap-south-1.grafana.net/otlp` (ap-south-1 Mumbai)  
**Verified Date:** `2026-12-19`  
**Local Stack:** 100% preserved and healthy alongside Grafana Cloud (zero volumes deleted, zero frontend edits).

---

## 1. Dual-Export Architecture (Alloy `v1.5.1`)

All telemetry passes through the existing optimization stages **first**, then fans out to **both** local LGTM and Grafana Cloud via unified OTLP HTTP (`otelcol.exporter.otlphttp.grafana_cloud`):

- **Metrics**:
  - Bounded `fintech_*` (via `prometheus.relabel.fintech_metrics_guard`) → local Prometheus remote write **+** `otelcol.receiver.prometheus.cloud_metrics` → Cloud OTLP `/v1/metrics`
  - Pre-sampling `traces_spanmetrics_*` (with exemplars) → local Prometheus **+** Cloud OTLP `/v1/metrics`
  - Minimal collector self-monitoring (6 Alloy metrics + 2 local TSDB metrics) → Cloud OTLP `/v1/metrics` (no duplicate local scrape)
- **Logs**:
  - Local branch: `loki.process.fintech_log_guard` → local Loki `:3100`
  - Cloud branch: `otelcol.processor.filter.cloud_logs_guard` (`DEBUG`, `heartbeat_ok`, `health_probe` dropped) → `otelcol.processor.transform.cloud_logs_redact` (`email=`, bare email, `card_last4=`, `user_id=`) → Cloud OTLP `/v1/logs`
  - Plus Python source-level `_PiiSanitizeFilter` runs *before* stdout or OTLP export (triple-layer defense!).
- **Traces**:
  - Post-`drop_noise_spans` (`/health`, `/metrics` dropped) → post-`tag_high_value` (`fintech.high_value=true`) → post-`tail_sampling` (`8%` routine, `100%` critical) → **both** local Tempo `:4317` and Cloud OTLP `/v1/traces`.

> **Why separate `GRAFANA_CLOUD_PROM_*` / `GRAFANA_CLOUD_LOKI_*` endpoints & tenant IDs are NOT required here:** Grafana Cloud's unified OTLP Gateway (`/otlp`) automatically routes OTLP metrics → Mimir, OTLP logs → Loki, and OTLP traces → Tempo using the single `GRAFANA_CLOUD_OTLP_USERNAME` + `GRAFANA_CLOUD_TOKEN` (`glc_***`) pair.

---

## 2. Live Export Verification (Measured from Alloy `:12345/metrics`)

| Signal | Local Stack Counter | Cloud OTLP Sent | Cloud Failed | Parity Check |
|--------|---------------------|-----------------|--------------|--------------|
| **Metrics** | local Prometheus `:9090` | **`1,779` points** | **`0`** | HTTP `2xx` accepted |
| **Logs** | `1,121` total, `847` dropped (`114` hb + `457` debug + `276` health) | **`274` records** | **`0`** | `1,121 - 847 = 274` (**exact!**) |
| **Traces** | `221` spans to local Tempo | **`221` spans** | **`0`** | `221 == 221` (**exact!**) |
| **Alloy Errors** | `0` error/4xx/5xx log lines | — | — | Clean |
| **Memory (`docker stats`)** | `alloy`: **`116.9 / 256 MiB` (`45.65%`)** | — | — | Healthy |

*Honest note on Cloud read-back verification:* We verified **push/ingestion acceptance** at Alloy (`sent > 0`, `failed = 0`, `0` errors). We do **not** have a Grafana Cloud read/admin Service Account Token in `.env`, so we cannot programmatically query back stored rows from `playfulredwood3094.grafana.net` without you checking **Explore** in the Cloud UI (or supplying a separate Service Account Token).

---

## 3. Import the Cloud Dashboard (1-Click)

File: **`kuberpay-cloud-dashboard.json`** (repo root — **`48` panels, `10` sections**, zero hardcoded `localhost` URLs, zero secrets).

1. Sign in to `https://playfulredwood3094.grafana.net`.
2. Go to **Dashboards → New → Import**.
3. Upload **`kuberpay-cloud-dashboard.json`**.
4. Map the 3 datasource prompts:
   - **Grafana Cloud Prometheus (Mimir)** → `grafanacloud-*-prom`
   - **Grafana Cloud Loki** → `grafanacloud-*-logs`
   - **Grafana Cloud Tempo** → `grafanacloud-*-traces`
5. Click **Import** and set time range to **Last 15 minutes** (refresh `10s`).

*Note:* Panels showing `Local Prom TSDB Head Series`, `Local Prom Sample Rate`, and `Alloy Process Resident Memory` explicitly disclose that they reflect the local KuberPay Prometheus/Alloy collector (forwarded via Alloy), NOT Grafana Cloud Mimir's global tenant usage.

---

## 4. Import / Deploy the 4 Cloud Alerts

File: **`telemetry/grafana-cloud/kuberpay-cloud-alerts.yaml`**

- **Option A — Cloud UI (Recommended, no extra token needed):** Recreate or import the 4 rules under folder **`KuberPay-Incidents`** selecting your `grafanacloud-*-prom` datasource.
- **Option B — Automated API / Provisioning:** Replace `<PROMETHEUS_DATASOURCE_UID>` with your Cloud Prometheus datasource UID and authenticate with a **separate Grafana Service Account Token** (NOT `GRAFANA_CLOUD_TOKEN` `glc_***` ingestion token!).
  - **Minimum Service Account permissions needed:**
    - `Dashboards: Write` (for automated dashboard upload)
    - `Folders: Write` (for `KuberPay` / `KuberPay-Incidents` folders)
    - `Alerting: Write` (for provisioning the 4 alert rules)
    - `Data sources: Read` (to resolve the Cloud Prometheus/Loki/Tempo UIDs for automated verification)

---

## 5. Security Checklist
- `GRAFANA_CLOUD_OTLP_ENDPOINT`, `GRAFANA_CLOUD_OTLP_USERNAME`, `GRAFANA_CLOUD_TOKEN` are injected **strictly into the `alloy` container only** via `docker-compose.yml` env substitution (`:-` empty defaults keep `docker compose config --quiet` valid anywhere).
- `fintech-frontend` verified **`0`** `GRAFANA_CLOUD_*` env vars.
- `.env` verified gitignored; zero tokens printed, logged, or committed.
- To verify a checkout payment in Cloud: open `http://localhost:8080`, submit a payment, copy the `tx_id`, then search `|= "<tx_id>"` in **Grafana Cloud → Explore → Loki** and click the `TraceID` link to open it in **Cloud Tempo** (note: routine `200` payments are sampled at `8%`; payments `>= ₹5,000` or any fault mode are retained **`100%`**).
