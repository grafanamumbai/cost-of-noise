# KuberPay — Judges Technical Viva Q&A (24 Questions)

*All answers are grounded strictly in verified code (`33f78ae` → `cbd1f8a`) and live measurements.*

**1. What was the core problem in the starter kit?**  
Four intentional observability traps: unbounded Prometheus labels (`user_id`, `tx_id`, `request_id`, `instance_ip`), verbose `DEBUG`/`/health` log floods with raw PII (`email`, `card_last4`, `user_id`), 100% unfiltered traces (77% `/health` & `/metrics`), and 4 noisy/duplicate alerts that missed HTTP `200` silent settlement mismatches.

**2. Why couldn't you just use `action = "labeldrop"` in Alloy's `prometheus.relabel` to drop `tx_id`?**  
Because `prometheus.relabel` runs *per sample* inside a single scrape without summing counters. Dropping `tx_id` across 950 distinct counter series in one scrape collapses them onto identical label sets, causing duplicate-sample errors and lost request/INR counts. We cleaned labels at source (`services/common/telemetry.py`) and used series-level `action = "drop"` in Alloy only as a regression guardrail.

**3. How did high cardinality literally break Prometheus `rate()`?**  
Every `tx_id` and `request_id` created a series incremented exactly once. PromQL `rate()` needs ≥2 samples in a series to compute a slope, so `sum(rate(fintech_http_requests_total[1m|5m]))` returned **`0.0`** in baseline. After cleanup, it accurately returns **`3.6207 rps`**, matching `fintech_request_duration_seconds_count`.

**4. Why does live Prometheus `:9090` still show `16,246` head series?**  
Because we did **not** delete Docker volumes. Phase 1's historical unbounded series (`user_id`: `1,431`, `tx_id`: `1,699`, `request_id`: `5,047`) stay in TSDB head blocks until Prometheus's normal compaction/6h retention expires them. Currently *active* forbidden-label series = **`0`**, and an isolated clean-start Prometheus (`:19090`) proved steady state is **`1,460`** head series (`-84.09%` vs `9,176`) before adding `532` `spanmetrics` series.

**5. What were those `3,834` `*_created` series you removed?**  
`prometheus_client==0.21.1` automatically emits `<metric>_created` gauges for every counter/histogram. Calling `disable_created_metrics()` removed `2,878` HTTP `_created` + `953` volume `_created` + `3` histogram `_created` series cleanly (`-100%`).

**6. What happens if a caller sends an arbitrary `corridor` or `merchant_tier` string?**  
Strict allowlist sanitizers (`ALLOWED_CORRIDORS`, `ALLOWED_MERCHANT_TIERS`, etc.) in `services/common/telemetry.py` map unknown values to `"other"`, preventing label-injection cardinality explosions. Tested in `test_arbitrary_user_values_cannot_create_unbounded_labels`.

**7. Why did you keep `record_high_cardinality_metric` as the function name?**  
Minimal-diff compatibility across all 3 services (`payment-gateway`, `ledger-service`, `fraud-check`) so we didn't refactor unrelated call sites. The function accepts and discards `user_id`/`tx_id`/`request_id` for metrics; documented honestly in `REMAINING_ISSUES.md`.

**8. Did you cheat by disabling heartbeats or OTLP export?**  
No. Neither `DISABLE_HEARTBEAT` nor `DISABLE_OTLP_EXPORT` is set in `docker-compose.yml` or runtime containers. All savings come from real Alloy pipeline filtering, PII redaction, trace sampling, and proper metric schema design.

**9. How did you verify Loki logs lost 76.34% of bytes without dropping errors?**  
We compared two identical 5-minute normal windows (`2,922,635` B → `691,499` B, `4,459` → `1,074` lines), then ran a separate fault test proving `WARN fault_mode_changed` (`3`), `ERROR payment_gateway_rejected` (`8`), `ERROR SILENT_SETTLEMENT_MISMATCH` (`10`), `WARN ledger_amount_divergence` (`10`), and `ERROR fraud_model_timeout` (`4`) all survived 100% with valid Tempo `traceid` correlation (`HTTP 200`).

**10. How did you verify zero PII leaks in Loki?**  
Regex LogQL counts over 5m returned **`0`** raw emails (both `email=` and bare regex), **`0`** `card_last4=[0-9]{4}`, and **`0`** `user_id=usr_*` (`362 → 0`, `362 → 0`, `1,086 → 0`). During `fraud_timeout`, all `4/4` `ERROR` lines contained `user_id=[REDACTED_USER]`.

**11. Where does PII still exist?**  
Honest caveat: container stdout (`docker logs`) still receives raw Python log lines before Alloy redacts them for Loki. Source-level scrubbing is listed in `docs/REMAINING_ISSUES.md`.

**12. Why did you use an OTTL `transform` processor in Phase 4?**  
Live Tempo inspection revealed `fintech.amount_inr` is exported as an OTel `doubleValue` (float). Alloy's `tail_sampling` `numeric_attribute` policy evaluates **integers only**, so it would silently drop high-value INR payments! Our OTTL statement sets boolean `fintech.high_value = true` when `amount_inr >= 5000.0`, guaranteeing **`32/32` (`100%`)** retention.

**13. Why generate `spanmetrics` *before* `tail_sampling`?**  
So RED metrics (request rate, error rate, latency histograms) stay **exact** even when 92% of healthy routine traces are discarded. Verified live on `POST /pay`: `spanmetrics` RPS **`1.2035`** vs app **`1.2069`**, P95 **`97.96 ms`** vs **`97.82 ms`**.

**14. Do ALL exemplars link to retained Tempo traces?**  
**No — great catch from our independent audit!** Because `spanmetrics` runs *before* `tail_sampling`, exemplars attached to routine `200` payments can point to dropped traces: live check of 20 recent exemplars found **`3/20` (`15%`)** on `calls_total` and **`13/20` (`65%`)** on `duration_milliseconds_bucket` return HTTP `200` in Tempo. Error, slow, high-value, and mismatch traces are retained `100%`.

**15. How did you handle `fraud_timeout` `502` / `503` traces missing `error=true`?**  
`payment-gateway` raises `502` (`fraud_timeout`) and `503` (`ledger`) without calling `span.set_attribute("error", True)`. Our `tail_sampling` checks `status_code=ERROR`, `error=true`, **AND** `http.status_code` `500–599` — capturing **`40/40` (`100%`)** of `5xx` traces (including all `13` `502` traces lacking `error=true`).

**16. How do you detect an HTTP `200` silent settlement mismatch?**  
Three layers: (1) alert `kuberpay_silent_settlement_mismatch` on `sum(increase(fintech_silent_settlement_mismatch_total[2m])) or vector(0)` (`noDataState: OK`, `for: 0s`); (2) `tail_sampling` retaining `fintech.silent_mismatch=true` / `fintech.ledger_mismatch=true` (`42/42 = 100%`); (3) `SILENT_SETTLEMENT_MISMATCH` logs searchable in Loki with `traceid`.

**17. Why does `fintech_payment_volume_inr_total` include failed payments?**  
Honest unfixed bug in the starter kit (`BUG-12`): `payment_gateway/app.py` calls `record_high_cardinality_metric` inside `finally:` regardless of status, so `status="error"` holds **`₹68,078.70`** (vs `status="ok"` **`₹5,916,929.55`**). Our alert intentionally uses `status="error"` to catch high-value failures, while Row 7 of the dashboard needs a `status="ok"` filter in a follow-up fix.

**18. Why does the `P95 > 800ms` alert rely on interpolation?**  
The starter app's histogram buckets are `(0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0)` — no `0.8` bucket. It interpolates between `0.5s` and `1.0s` (still accurately fires during `slow_settlement`'s `1.0–2.2s` delay). Meanwhile `spanmetrics` *does* include an explicit `800ms` bucket.

**19. Why were the 4 legacy alerts noisy, and how did you verify removal?**  
`noisy_latency_flap_1` (P95 > `20ms`) and `noisy_latency_flap_2_dup` (P90 > `15ms`) fired constantly on normal `~97ms` traffic; `noisy_series_warning` fired continuously above `200` series; `noisy_traffic_present` paged on any traffic `> 0`. We removed all 4 using Grafana `deleteRules` so stale DB rows were purged, verified `0/4` firing in normal mode, and verified `4/4` new actionable rules fired during fault replay.

**20. Why did you change the organizer's `test_payment_flow.py`?**  
`test_happy_payment_and_high_cardinality_metrics` explicitly asserted `'user_id="usr_99991"' in metrics_text` and `"tx_id=" in metrics_text` (testing the intentional *unoptimized trap*). We kept the test, replaced only those 2 obsolete assertions with *stronger* assertions (absence of all 4 forbidden labels + presence of 5 bounded business labels), and added 5 new regression tests (`9/9 passed`).

**21. How did you verify `mcp-grafana` without committing secrets?**  
We ran the official `mcp/grafana:latest` Docker image over `stdio` attached to `grafana_default`, passing credentials via environment variables only. All `5/5` tool calls succeeded (`search_dashboards`, `list_datasources`, `alerting_manage_rules`, `query_prometheus`, `query_loki_logs`), exposing `65` tools.

**22. Why does Row 5 Alloy Memory plot `321 MiB` against a `256 MiB` budget?**  
Honest dashboard caveat (`BUG-14`): `process_resident_memory_bytes` reports Go virtual/RSS pages (`~321 MiB`), whereas Docker's actual cgroup memory usage is **`175.2 MiB / 256 MiB` (`68.44%`)** — safely under limit with zero OOM restarts.

**23. Did you modify Samyak's frontend or the fault injector?**  
Zero changes. `git diff --stat 33f78ae..HEAD -- services/frontend/` is completely empty, and all 4 `POST /admin/fault` modes remain intact.

**24. Can you claim exact dollar savings?**  
No. We intentionally avoided fabricating dollar numbers because no vendor pricing tier is configured. All savings are real, measured telemetry reductions (`-84% to -99%` series, `-86%` samples/s, `-76%` Loki bytes, `-91%` Tempo spans/s, `-100%` normal-mode alert noise, `-100%` PII in Loki).
