# Architecture Research

**Domain:** Fintech Microservices + Metric-First Grafana Alloy Observability + Minimal SaaS Frontend
**Researched:** 2026-12-19
**Confidence:** HIGH (verified against existing codebase)

## System Overview

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                 SAMYAK'S BOUNDARY: KuberPay Frontend (`:8080`)                │
│  [Payments]  [Transactions]  [Fraud Detection]  [Settlements]  [Observability]│
│  Nginx proxy: /api/pay, /health/{gateway,ledger,fraud} (never /admin/*)       │
└───────────────────────────────┬──────────────────────────────┬───────────────┘
                                │ POST /api/pay                │ Grafana Embed /
                                ▼                              │ Deep-Link (:3000)
┌──────────────────────────────────────────────────────────┐   │
│         Fintech Microservices (Organizer Starter)         │   │
│  payment-gateway (:8011) ─▶ fraud-check (:8013)          │   │
│         └─────────────────▶ ledger-service (:8012)       │   │
└───────────────────────────────┬──────────────────────────┘   │
                                │ /metrics (10s) + OTLP (:4317)│
                                ▼                              ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│             SANSHREY'S BOUNDARY: Grafana Alloy Pipeline (`config.alloy`)      │
│                                                                              │
│  Metrics: prometheus.scrape ─▶ prometheus.relabel (drop user_id/tx_id/...)   │
│           ─▶ prometheus.remote_write ──────────────────────▶ Prometheus (:9090)│
│                                                                              │
│  Logs:    otelcol.receiver.otlp ─▶ otelcol.exporter.loki                     │
│           ─▶ loki.process (drop DEBUG/health, mask PII) ───▶ Loki (:3100)    │
│                                                                              │
│  Traces:  otelcol.receiver.otlp ─▶ filter(/health) ─┬─▶ spanmetrics ─▶ Prom  │
│                                                     └─▶ tail_sampling ─▶Tempo│
└──────────────────────────────────────────────────────────────┬───────────────┘
                                                               ▼
                                          Grafana (:3000) ◀── mcp-grafana
                                          (Dashboards + Symptom Alerts)
```

## Component Responsibilities

| Component | Responsibility | Owner |
|-----------|----------------|-------|
| `services/frontend/` | KuberPay SaaS UI (Payments, Transactions, Fraud Detection, Settlements, Grafana integration) | Samyak |
| `telemetry/alloy/config.alloy` | Cardinality relabeling, log drop/PII redaction, spanmetrics connector, tail sampling | Sanshrey |
| `telemetry/grafana/provisioning/` | Provisioned dashboards (`dashboards/`) and cleaned symptom alerts (`alerting/`) | Sanshrey |
| `mcp-grafana` config | AI-assisted live telemetry diagnostics against `http://localhost:3000` | Sanshrey |
| `docker-compose.yml` + fault replay | Container coordination, Grafana embed settings, Before/After + fault replay checks | Shared |

## Architectural Patterns

### Pattern 1: Metric-First Trace Pipeline in Alloy
**What:** Route OTLP traces through `/health` exclusion, then fan out to `otelcol.connector.spanmetrics` (producing Prometheus RED histograms + exemplars) in parallel with `otelcol.processor.tail_sampling` (keeping 100% of errors, slow `>800ms`, high-value INR, and `silent_mismatch`, while sampling healthy `200`s at `5–10%`).
**Trade-offs:** `tail_sampling` requires holding spans in Alloy RAM for `decision_wait` (e.g., `5s`). Must size `num_traces` carefully for `mem_limit: 256m`.

### Pattern 2: Pipeline-Layer Cardinality & PII Governance
**What:** Drop `user_id`, `tx_id`, `request_id`, `instance_ip` in Alloy `prometheus.relabel` and redact `customer_email` / `card_last4` in `loki.process` `stage.replace` rather than altering backend `/metrics` contracts.
**Trade-offs:** Keeps `services/tests/test_payment_flow.py` green out-of-the-box and mirrors real-world platform engineering where Alloy protects storage tiers.

### Pattern 3: Modular KuberPay SaaS Frontend with Clean Proxy Boundary
**What:** Split monolithic `App.tsx` (818 lines) into clean view modules (`PaymentsView`, `TransactionsView`, `FraudView`, `SettlementsView`, `ObservabilityView`) sharing a typed transaction/health store and `.planning/research/DESIGN.md` tokens.
**Trade-offs:** Backend `ledger-service` has no `GET /ledger/entries` list endpoint in the starter code; frontend session history + health endpoints work immediately without modifying backend source code, or read-only inspection endpoints can be coordinated via Shared if desired.

## Data Flow

1. **Payment & Telemetry Flow:** Checkout / `traffic-gen` -> `payment-gateway` -> `fraud-check` + `ledger-service` -> OTLP (:4317) + `/metrics` (:8011–8013) -> Alloy -> Prometheus / Loki / Tempo -> Grafana -> KuberPay UI & `mcp-grafana`.
2. **Fault Replay Flow:** `traffic-gen --replay-faults` -> `POST /admin/fault` (`gateway_503` -> `slow_settlement` -> `silent_mismatch` -> `fraud_timeout` -> `normal`) -> Symptom alerts fire in Grafana -> Verified via Grafana UI & `mcp-grafana`.

## Anti-Patterns

- **Head-based random sampling before `spanmetrics`:** Corrupts error rate and p95 latency metrics. Always run `spanmetrics` before `tail_sampling`.
- **Single-file 800+ line React monolith:** Hard for Samyak to iterate across 5 distinct fintech interfaces cleanly; modularize under `services/frontend/src/components/`.

## Integration Points

| Boundary | Communication | Notes |
|----------|---------------|-------|
| Frontend ↔ Backend | Nginx reverse proxy (`/api/pay`, `/health/*`) | Never expose `/admin/*` or `/metrics` |
| Frontend ↔ Grafana | Iframe/panel embed + external links to `localhost:3000` | Requires `GF_SECURITY_ALLOW_EMBEDDING=true` (and optional anonymous read-only org role) in `docker-compose.yml` if embedded inline |
| `mcp-grafana` ↔ Grafana | HTTP API `http://localhost:3000` (`admin`/`admin`) | Queries Prometheus, Loki, Tempo, and Unified Alerting |

## Sources

- `docker-compose.yml`, `telemetry/alloy/config.alloy`, `telemetry/grafana/provisioning/datasources/datasources.yaml`, `services/frontend/nginx.conf`, `services/payment_gateway/app.py`.

---
*Architecture research for: KuberPay (Observability Mumbai Track 2)*
*Researched: 2026-12-19*
