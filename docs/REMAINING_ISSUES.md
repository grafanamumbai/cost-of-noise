# Remaining Issues, Caveats & Honest Corrections

*Produced during the independent read-only audit (`33f78ae` → `cbd1f8a`) on `2026-12-19`.*  
*No code, telemetry config, frontend, or tests were modified during this audit.*

## 1. Corrections to Previous Phase Reports (Honest Independent Verification)

| Previous Claim | Independent Audit Reality | Impact |
|----------------|---------------------------|--------|
| "`1,714` call + `7,688` bucket exemplars link Prometheus to Tempo" | **Overstated.** Because `spanmetrics` runs *before* `tail_sampling` drops `92%` of routine `200` payments, a live audit of 20 recent exemplars each showed **`3/20` (`15.0%`) hit rate** on `traces_spanmetrics_calls_total` and **`13/20` (`65.0%`) hit rate** on `traces_spanmetrics_duration_milliseconds_bucket` (remaining returned Tempo HTTP `404`). | Critical traces (5xx, >800ms, high-value, mismatch) link 100%, but routine `200` exemplars mostly 404. |
| "Active `fintech_*` series = `70` (`-99.09%`)" | **`70` in pure normal traffic; `135` once fault modes (`502`/`503`/`504`, 4 mismatch corridors) are exercised (`-98.25%` vs `7,706`).** Also, Phase 4 added **`532` bounded `traces_spanmetrics_*` series** to Prometheus (clean-start total ≈ `1,460 + 532 = 1,992`, **`~-78.3%`** vs `9,176`). | Disclose `spanmetrics` series cost honestly alongside `fintech_*` savings. |
| "Dashboard Row 5 shows Alloy memory vs `256 MiB` limit" | **Visually misleading.** Row 5 plots `process_resident_memory_bytes` (Go RSS = **`321.58 MiB`**) under title `(budget: 256 MiB)`, looking *over budget* even though Docker cgroup memory is **`175.2 MiB / 256 MiB` (`68.44%`)**. | Clarify verbally in demo; switch to cgroup metric (e.g., cAdvisor) if extended later. |
| "Row 7 shows Payment Volume (INR/min)" | **Includes failed payments.** `fintech_payment_volume_inr_total` increments in `finally:` for `status="error"` too (`₹68,078.70` live vs `₹5,916,929.55` `status="ok"`). Row 7 sums both without filtering `status="ok"`. | Explain the `status` label separates attempted vs succeeded; update panel filter in a follow-up fix. |
| "Row 2 / Row 10 `7,706` baseline" | `7,706` **includes `3,834` `*_created` gauges** from `prometheus_client`. Still a valid apples-to-apples TSDB active-series reduction, since disabling `*_created` genuinely eliminated those series. | Disclose openly to judges. |
| "`prometheus_remote_write_*` in Phase 1" | Alloy `v1.5.1` exposes `prometheus_remote_storage_*` instead (properly marked `null` in Phase 1 JSON). | None — Phase 2 switched to `prometheus_remote_storage_*`. |

---

## 2. Unfixed Genuine Bugs & Limitations (Outside Intentional Fault Modes)

| ID | Severity | Location | Issue & Recommended Future Fix |
|----|----------|----------|-------------------------------|
| **BUG-11** | Medium | `telemetry/alloy/config.alloy` | **Dropped routine exemplars (`15%` calls / `65%` duration hit rate):** Pre-sampling `spanmetrics` attaches exemplars to traces that `tail_sampling` later drops. *Fix option:* attach exemplars only from sampled traces, or increase sampling on slow-tail buckets. |
| **BUG-12** | **High** | `services/payment_gateway/app.py#L188-L199` + Row 7 dashboard | **Payment volume counts failed attempts & charged (not settled) INR:** Live Prometheus has `status="error"` = **`₹68,078.70`**, `status="ok"` = **`₹5,916,929.55`**. On `silent_mismatch`, `status="ok"` records `charged_inr`, not `settled_amount` (`0.1x`). *Fix option:* filter Row 7 to `status="ok"`, rename error metric clearly as `attempted`/`failed_volume`, and add separate `fintech_settled_volume_inr_total`. |
| **BUG-13** | Medium | `services/payment_gateway/app.py#L114-L116`, `#L163-L165`; `services/fraud_check/app.py#L70-L74` | **Missing OTel error span status/attribute on `502`/`503`/`504`:** Downstream fraud timeout (`502` gateway / `504` fraud-check) and ledger `503` do not set `span.set_attribute("error", True)` or `StatusCode.ERROR`. Mitigated in Alloy via `http.status_code` `500–599` policy, still unfixed at Python source. |
| **BUG-14** | Low | `telemetry/grafana/provisioning/dashboards/kuberpay-observability.json` | **Dashboard UX gaps:** Row 5 Go RSS vs cgroup mismatch; Row 1 `Active Fault Mode` shows `0`/`1` rather than mode label name; Row 7 lacks `status="ok"` filter; Row 10 `Before vs After` mixes live (which briefly spikes after fault replay) with normal-mode baseline constants. |
| **BUG-15** | Low | `services/common/telemetry.py#L43` | **Missing `0.8s` histogram bucket:** `fintech_request_duration_seconds` buckets are `(0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0)`. The `P95 > 800ms` alert relies on linear interpolation between `0.5s` and `1.0s` (note: `spanmetrics` histogram *does* have an explicit `800ms` bucket!). |
| **REM-01** | Medium | `services/common/telemetry.py#L134-L155`, `#L199-L220`; `services/fraud_check/app.py#L73` | **Stdout still contains `DEBUG` & raw PII:** Alloy drops/redacts everything before Loki (`0` leaks in Loki), but raw `email=`, `card_last4=`, `user_id=`, and `pod_ip=` still appear in container stdout (`docker logs`). |
| **REM-02** | Low | `services/common/telemetry.py#L204` | **Misleading function name:** `record_high_cardinality_metric` now records *bounded* metrics (kept name for backwards compatibility across services). |
| **REM-03** | Low | `services/payment_gateway/app.py#L104` | **Per-request `httpx.AsyncClient`:** Opens a new HTTP client/connection pool on every `/pay` request instead of reusing a lifespan-scoped client. |
| **REM-04** | Low | `services/payment_gateway/app.py#L143` | **Mismatch counter incremented before ledger POST succeeds:** If `ledger-service` returned `503` during `silent_mismatch`, `fintech_silent_settlement_mismatch_total` would still increment. |
| **REM-05** | Low | `services/ledger_service/app.py#L23` | **In-memory `deque(maxlen=500)`:** Ledger entries are non-persistent and lost on container restart (intentional starter-kit simplification). |
| **REM-06** | Low | `docker-compose.yml` | **Retained Phase 1 historical series in Prometheus `:9090`:** Total head series is `16,246` (historical `user_id`: `1,431`, `tx_id`: `1,699`, `request_id`: `5,047`) until 6h TSDB compaction/expiry. Active forbidden-label series = **`0`**. |
| **REM-07** | Low | `docker-compose.yml` / Grafana `11.4.0` | **Known starter-kit quirks:** `tempo`/`loki` run as `user: "root"` (volume permissions); default `admin`/`admin` fallback creds; `GET /api/datasources/uid/tempo/health` returns `404` in Grafana `11.4.0` (queries work); Alertmanager logs `SMTP not configured`; only `frontend` has a Docker `healthcheck:`. |
| **REM-08** | Low | `services/tests/` | **No automated Alloy config/PII/tail-sampling unit test:** Regression tests cover Python metrics (`9/9 passed`); Alloy `loki.process` & `tail_sampling` are verified via live integration checks. |

## 3. Recommended Next Actions (Post-Hackathon / Optional Polish)
1. Fix **BUG-12** (filter Row 7 panel to `status="ok"` and split attempted vs settled INR).
2. Fix **BUG-13** (add `StatusCode.ERROR` / `error=True` on `502`/`503`/`504` in Python).
3. Fix **BUG-15** (add `0.8` bucket to `fintech_request_duration_seconds`).
4. Fix **BUG-14** (show active fault mode label in Row 1 and annotate Go RSS vs cgroup in Row 5).
5. Note on **OpenAI integration**: Paused per updated hackathon scope (`0` API calls made; policy remains `gpt-6-luna` / optional `text-embedding-3-small`).
