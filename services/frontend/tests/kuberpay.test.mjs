import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

import {
  checkAllServicesHealth,
  classifyRisk,
  fetchBackendSettlements,
  fetchBackendTransactions,
  fetchFraudCases,
  reconcileBackendSettlement,
  scoreFraudTransaction,
  submitPayment,
  updateFraudCaseStatus,
  validatePayPayload,
} from "../src/services/api.ts";
import { fetchLiveTelemetrySnapshot } from "../src/services/observabilityApi.ts";
import {
  buildTransactionsCsv,
  filterTransactions,
  sortTransactions,
} from "../src/services/transactionUtils.ts";
import { DEMO_TRANSACTIONS } from "../src/services/demoData.ts";

// ---------------------------------------------------------------------------
// 1. Form Validation Tests
// ---------------------------------------------------------------------------
test("validatePayPayload validates required fields and card digits", () => {
  const valid = {
    user_id: "usr_10420",
    amount_inr: 1250,
    corridor: "upi_collect",
    merchant_tier: "retail",
    customer_email: "aarav@example.in",
    card_last4: "4242",
  };
  assert.equal(validatePayPayload(valid), null);
  assert.match(validatePayPayload({ ...valid, user_id: "   " }) ?? "", /account ID/i);
  assert.match(validatePayPayload({ ...valid, amount_inr: 0 }) ?? "", /greater than/i);
  assert.match(validatePayPayload({ ...valid, customer_email: "invalid" }) ?? "", /email/i);
  assert.match(validatePayPayload({ ...valid, card_last4: "42" }) ?? "", /4 digits/i);
});

// ---------------------------------------------------------------------------
// 2. Filtering, Sorting, and CSV Export Tests
// ---------------------------------------------------------------------------
test("filterTransactions, sortTransactions, and buildTransactionsCsv behave accurately", () => {
  const baseCriteria = {
    query: "",
    status: "all",
    merchant: "all",
    corridor: "all",
    tier: "all",
    source: "all",
    datePreset: "all",
    fromDate: "",
    toDate: "",
    nowMs: Date.now(),
  };

  const all = filterTransactions(DEMO_TRANSACTIONS, baseCriteria);
  assert.equal(all.length, DEMO_TRANSACTIONS.length);

  const variances = filterTransactions(DEMO_TRANSACTIONS, {
    ...baseCriteria,
    status: "variance",
  });
  assert.equal(variances.length, 1);
  assert.equal(variances[0].txId, "tx_7c1d88a2b340");

  const recent15m = filterTransactions(DEMO_TRANSACTIONS, {
    ...baseCriteria,
    datePreset: "15m",
  });
  assert.equal(recent15m.length, 3); // 2m, 6m, 11m ago

  const byAmountDesc = sortTransactions(DEMO_TRANSACTIONS, "charged_inr", "desc");
  assert.ok(byAmountDesc[0].charged_inr >= byAmountDesc[1].charged_inr);

  const csv = buildTransactionsCsv(variances);
  const lines = csv.split("\n");
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith("tx_id,timestamp,merchant"));
  assert.ok(lines[1].includes("tx_7c1d88a2b340"));
});

// ---------------------------------------------------------------------------
// 3. Risk Classification Tests
// ---------------------------------------------------------------------------
test("classifyRisk separates normal, high-value, slow, mismatch, and 5xx fault states", () => {
  assert.equal(classifyRisk(450, 200, false, 45).level, "low");
  assert.equal(classifyRisk(6500, 200, false, 45).level, "medium");
  assert.equal(classifyRisk(450, 200, false, 1100).level, "medium");
  assert.equal(classifyRisk(5000, 200, true, 50).level, "high");
  assert.equal(classifyRisk(5000, 503, false, 50).level, "medium");
  assert.equal(classifyRisk(5000, 502, false, 1500).level, "critical");
});

// ---------------------------------------------------------------------------
// 4. Backend API Integration & Fault Mode Harness (Exact Backend Schemas)
// ---------------------------------------------------------------------------
test("API service handles normal, silent_mismatch, 503, 502/504, timeout, and observability queries", async () => {
  let faultMode = "normal";
  let ledgerUp = true;
  let fraudUp = true;

  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const rawBody = Buffer.concat(chunks).toString("utf8");
    const parsed = rawBody ? JSON.parse(rawBody) : {};
    const url = req.url ?? "/";

    res.setHeader("Content-Type", "application/json");

    if (url === "/health/gateway") {
      res.writeHead(200);
      res.end(JSON.stringify({ status: "ok", service: "payment-gateway", mode: faultMode }));
      return;
    }
    if (url === "/health/ledger") {
      res.writeHead(ledgerUp ? 200 : 503);
      res.end(JSON.stringify(ledgerUp ? { status: "ok", service: "ledger-service", entries: 42 } : { detail: "down" }));
      return;
    }
    if (url === "/health/fraud") {
      res.writeHead(fraudUp ? 200 : 503);
      res.end(JSON.stringify(fraudUp ? { status: "ok", service: "fraud-check" } : { detail: "down" }));
      return;
    }

    if (url === "/api/pay" && req.method === "POST") {
      if (faultMode === "gateway_503") {
        res.writeHead(503);
        res.end(JSON.stringify({ detail: "acquiring bank unavailable" }));
        return;
      }
      if (faultMode === "fraud_timeout") {
        res.writeHead(502);
        res.end(JSON.stringify({ detail: "fraud check unavailable" }));
        return;
      }
      if (faultMode === "slow_settlement") {
        await new Promise((r) => setTimeout(r, 120));
      }
      const charged = Number(parsed.amount_inr);
      const settled = faultMode === "silent_mismatch" ? Math.round(charged * 0.1 * 100) / 100 : charged;
      res.writeHead(200);
      res.end(
        JSON.stringify({
          status: "SUCCESS",
          tx_id: "tx_mock1234abcd",
          charged_inr: charged,
          settled_inr: settled,
          corridor: parsed.corridor,
        })
      );
      return;
    }

    if (url.startsWith("/api/transactions") && req.method === "GET") {
      res.writeHead(200);
      res.end(
        JSON.stringify({
          persistent: false,
          transactions: [
            {
              tx_id: "tx_mock1234abcd",
              user_id: "usr_99991",
              merchant: "Apollo Cloud Tech",
              merchant_tier: "enterprise",
              corridor: "imps",
              charged_inr: 5000,
              settled_inr: 5000,
              payment_status: "success",
              settlement_status: "settled",
              mismatch: false,
              status_code: 200,
              duration_ms: 42,
              risk_score: 0.14,
              risk_level: "low",
              error_detail: null,
              timestamp_iso: new Date().toISOString(),
            },
          ],
        })
      );
      return;
    }

    if (url.startsWith("/api/fraud/cases") && req.method === "GET") {
      res.writeHead(200);
      res.end(
        JSON.stringify({
          persistent: false,
          cases: [
            {
              case_id: "case_mock01",
              tx_id: "tx_mock1234abcd",
              user_id: "usr_99991",
              merchant: "Apollo Cloud Tech",
              corridor: "imps",
              amount_inr: 5000,
              risk_score: 0.42,
              risk_level: "medium",
              decision: "ALLOW",
              investigation_status: "monitoring",
              reason: "Routine check",
              trace_id: "a".repeat(32),
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              history: [],
            },
          ],
        })
      );
      return;
    }

    if (url.startsWith("/api/fraud/cases/") && req.method === "PATCH") {
      res.writeHead(200);
      res.end(
        JSON.stringify({
          persistent: false,
          case: {
            case_id: "case_mock01",
            tx_id: "tx_mock1234abcd",
            user_id: "usr_99991",
            merchant: "Apollo Cloud Tech",
            corridor: "imps",
            amount_inr: 5000,
            risk_score: 0.42,
            risk_level: "medium",
            decision: "ALLOW",
            investigation_status: parsed.status,
            reason: "Routine check",
            trace_id: "a".repeat(32),
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            history: [
              {
                timestamp: new Date().toISOString(),
                from_status: "monitoring",
                to_status: parsed.status,
                actor: parsed.updated_by,
                note: parsed.note,
              },
            ],
          },
        })
      );
      return;
    }

    if (url.startsWith("/api/settlements") && req.method === "GET") {
      res.writeHead(200);
      res.end(
        JSON.stringify({
          persistent: false,
          summary: {
            total_records: 1,
            matched_count: 1,
            mismatch_count: 0,
            total_charged_inr: 5000,
            total_settled_inr: 5000,
            total_variance_inr: 0,
            reconciled_ratio_pct: 100,
          },
          settlements: [
            {
              tx_id: "tx_mock1234abcd",
              reconciliation_status: "settled",
              reconciled_note: null,
              reconciled_resolution: null,
            },
          ],
        })
      );
      return;
    }

    if (url.includes("/reconcile") && req.method === "POST") {
      res.writeHead(200);
      res.end(JSON.stringify({ persistent: false, settlement: { tx_id: "tx_mock1234abcd" } }));
      return;
    }

    if (url === "/api/fraud/score" && req.method === "POST") {
      if (parsed.simulate_timeout) {
        res.writeHead(504);
        res.end(JSON.stringify({ detail: "fraud engine timed out" }));
        return;
      }
      res.writeHead(200);
      res.end(JSON.stringify({ tx_id: parsed.tx_id, risk_score: 0.182, decision: "ALLOW" }));
      return;
    }

    if (url.startsWith("/obs/prometheus/api/v1/query")) {
      const q = decodeURIComponent(url.split("query=")[1] ?? "");
      const val = q.includes("head_series") ? "132" : q.includes("5..") ? "1.2" : "1.85";
      res.writeHead(200);
      res.end(JSON.stringify({ status: "success", data: { result: [{ value: [1700000000, val] }] } }));
      return;
    }
    if (url === "/obs/prometheus/api/v1/alerts") {
      res.writeHead(200);
      res.end(
        JSON.stringify({
          status: "success",
          data: {
            alerts: [
              {
                labels: { alertname: "SilentMismatchAlert", severity: "critical", service: "payment-gateway" },
                annotations: { summary: "HTTP 200 settlement mismatch detected" },
                state: "firing",
              },
            ],
          },
        })
      );
      return;
    }
    if (url.startsWith("/obs/loki/loki/api/v1/query_range")) {
      res.writeHead(200);
      res.end(
        JSON.stringify({
          status: "success",
          data: {
            result: [
              {
                stream: { service_name: "payment-gateway", severity_text: "ERROR" },
                values: [[`${Date.now()}000000`, "SILENT_SETTLEMENT_MISMATCH trace_id=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]],
              },
            ],
          },
        })
      );
      return;
    }
    if (url.startsWith("/obs/loki/loki/api/v1/query")) {
      res.writeHead(200);
      res.end(JSON.stringify({ status: "success", data: { result: [{ value: [1700000000, "11400"] }] } }));
      return;
    }
    if (url.startsWith("/obs/tempo/api/search")) {
      res.writeHead(200);
      res.end(
        JSON.stringify({
          traces: [
            {
              traceID: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
              rootServiceName: "payment-gateway",
              rootTraceName: "POST /pay",
              durationMs: 49,
            },
          ],
        })
      );
      return;
    }

    res.writeHead(404);
    res.end(JSON.stringify({ detail: "not found" }));
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const rawUrl = typeof input === "string" ? input : input.url;
    if (rawUrl.startsWith("/")) {
      return originalFetch(`${baseUrl}${rawUrl}`, init);
    }
    return originalFetch(input, init);
  };

  try {
    const samplePayload = {
      user_id: "usr_99991",
      amount_inr: 5000,
      corridor: "imps",
      merchant_tier: "enterprise",
      customer_email: "test@example.in",
      card_last4: "4242",
    };

    // Normal payment
    const okRec = await submitPayment(samplePayload, "RazorEdge Enterprise");
    assert.equal(okRec.statusCode, 200);
    assert.equal(okRec.paymentStatus, "success");
    assert.equal(okRec.settled_inr, 5000);
    assert.equal(okRec.source, "live");

    // Silent mismatch
    faultMode = "silent_mismatch";
    const mismatchRec = await submitPayment(samplePayload);
    assert.equal(mismatchRec.statusCode, 200);
    assert.equal(mismatchRec.paymentStatus, "variance");
    assert.equal(mismatchRec.settlementStatus, "mismatch");
    assert.equal(mismatchRec.settled_inr, 500);

    // Gateway 503
    faultMode = "gateway_503";
    const err503 = await submitPayment(samplePayload);
    assert.equal(err503.statusCode, 503);
    assert.equal(err503.paymentStatus, "failed");
    assert.equal(err503.errorDetail, "acquiring bank unavailable");

    // Fraud timeout (502 on /pay)
    faultMode = "fraud_timeout";
    const err502 = await submitPayment(samplePayload);
    assert.equal(err502.statusCode, 502);
    assert.equal(err502.riskLevel, "critical");

    // Fraud scoring endpoint normal + 504 timeout
    const fraudOk = await scoreFraudTransaction({
      tx_id: "tx_eval_1",
      user_id: "usr_1",
      amount_inr: 1500,
      simulate_timeout: false,
    });
    assert.equal(fraudOk.statusCode, 200);
    assert.equal(fraudOk.risk_score, 0.182);
    assert.equal(fraudOk.decision, "ALLOW");

    const fraudErr = await scoreFraudTransaction({
      tx_id: "tx_eval_2",
      user_id: "usr_1",
      amount_inr: 1500,
      simulate_timeout: true,
    });
    assert.equal(fraudErr.statusCode, 504);
    assert.equal(fraudErr.risk_score, null);
    assert.equal(fraudErr.errorDetail, "fraud engine timed out");

    // Health checks (all up vs partial down)
    faultMode = "normal";
    const healthUp = await checkAllServicesHealth();
    assert.equal(healthUp.every((s) => s.up), true);

    ledgerUp = false;
    fraudUp = false;
    const healthPartial = await checkAllServicesHealth();
    assert.equal(healthPartial.find((s) => s.key === "gateway")?.up, true);
    assert.equal(healthPartial.find((s) => s.key === "ledger")?.up, false);
    assert.equal(healthPartial.find((s) => s.key === "fraud")?.up, false);

    // Live backend read & reconciliation APIs
    const backendTxs = await fetchBackendTransactions();
    assert.equal(backendTxs.ok, true);
    assert.equal(backendTxs.transactions[0].txId, "tx_mock1234abcd");

    const fraudCasesRes = await fetchFraudCases();
    assert.equal(fraudCasesRes.ok, true);
    assert.equal(fraudCasesRes.cases[0].case_id, "case_mock01");

    const patchedCase = await updateFraudCaseStatus(
      "tx_mock1234abcd",
      "cleared",
      "Verified ok",
      "Samyak"
    );
    assert.equal(patchedCase.ok, true);
    assert.equal(patchedCase.caseRecord?.investigation_status, "cleared");

    const settleRes = await fetchBackendSettlements();
    assert.equal(settleRes.ok, true);
    assert.equal(settleRes.summary?.reconciled_ratio_pct, 100);

    const recAction = await reconcileBackendSettlement(
      "tx_mock1234abcd",
      "acknowledged",
      "Matched",
      "Samyak"
    );
    assert.equal(recAction.ok, true);

    // Live observability telemetry snapshot
    const obs = await fetchLiveTelemetrySnapshot();
    assert.equal(obs.prometheusConnected, true);
    assert.equal(obs.lokiConnected, true);
    assert.equal(obs.tempoConnected, true);
    assert.equal(obs.activeSeries, 132);
    assert.equal(obs.logBytesPerSec, 11400);
    assert.equal(obs.liveAlerts.length, 1);
    assert.equal(obs.liveLogs.length, 1);
    assert.equal(obs.liveTraces.length, 1);
  } finally {
    globalThis.fetch = originalFetch;
    await new Promise((resolve) => server.close(resolve));
  }
});

test("API service handles unreachable backends cleanly without throwing", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => Promise.reject(new Error("ECONNREFUSED"));

  try {
    const failed = await submitPayment({
      user_id: "usr_1",
      amount_inr: 500,
      corridor: "upi_qr",
      merchant_tier: "retail",
      customer_email: "a@b.in",
      card_last4: "1111",
    });
    assert.equal(failed.statusCode, 0);
    assert.equal(failed.paymentStatus, "failed");
    assert.equal(failed.errorDetail, "ECONNREFUSED");

    const snap = await fetchLiveTelemetrySnapshot();
    assert.equal(snap.prometheusConnected, false);
    assert.equal(snap.lokiConnected, false);
    assert.equal(snap.tempoConnected, false);
    assert.equal(snap.activeSeries, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("submitPayment supports request cancellation via AbortController", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        const err = new Error("Aborted");
        err.name = "AbortError";
        reject(err);
      });
    });

  try {
    const controller = new AbortController();
    const promise = submitPayment(
      {
        user_id: "usr_cancel",
        amount_inr: 750,
        corridor: "upi_collect",
        merchant_tier: "retail",
        customer_email: "c@example.in",
        card_last4: "4242",
      },
      undefined,
      { signal: controller.signal, timeoutMs: 5000 }
    );
    controller.abort();
    const res = await promise;
    assert.equal(res.statusCode, 0);
    assert.equal(res.paymentStatus, "failed");
    assert.match(res.errorDetail ?? "", /timed out|cancelled/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
