import {
  Corridor,
  FraudCaseRecord,
  FraudEvaluationRecord,
  FraudScorePayload,
  FraudScoreResponse,
  InvestigationStatus,
  MerchantTier,
  PayPayload,
  PaySuccessResponse,
  PaymentStatus,
  RiskLevel,
  ServiceStatus,
  SettlementStatus,
  SettlementSummary,
  TransactionRecord,
} from "../types/kuberpay";

export const CORRIDOR_OPTIONS: Array<{ id: Corridor; label: string; hint: string }> = [
  { id: "upi_collect", label: "UPI Request", hint: "Pay via UPI ID" },
  { id: "upi_qr", label: "UPI QR Code", hint: "Scan & Pay" },
  { id: "imps", label: "Bank Transfer", hint: "Instant IMPS" },
  { id: "card_3ds", label: "Card Payment", hint: "Debit / Credit Card" },
];

export const MERCHANT_BY_TIER: Record<MerchantTier, string[]> = {
  enterprise: ["Apollo Cloud Tech", "Apex Logistics", "SwiftShip India"],
  smb: ["Urban Brew Cafe", "BazaarDirect Supply", "QuickRide Cabs"],
  retail: ["FreshBasket Mart", "Metro Tea Corner", "CityBooks Store"],
};

function withTimeoutSignal(timeoutMs: number, externalSignal?: AbortSignal): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("Request timed out")), timeoutMs);

  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", onExternalAbort);
    },
  };
}

export function validatePayPayload(payload: PayPayload): string | null {
  if (!payload.user_id.trim()) {
    return "Please enter a customer account ID.";
  }
  if (!Number.isFinite(payload.amount_inr) || payload.amount_inr <= 0) {
    return "Amount must be greater than ₹0.00.";
  }
  if (!payload.customer_email.trim() || !payload.customer_email.includes("@")) {
    return "Please enter a valid customer email address.";
  }
  if (!/^\d{4}$/.test(payload.card_last4.trim())) {
    return "Card last 4 digits must be exactly 4 digits.";
  }
  return null;
}

function inferMerchant(tier: MerchantTier, userId: string): string {
  const options = MERCHANT_BY_TIER[tier];
  const hash = userId.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return options[hash % options.length];
}

export function classifyRisk(
  amount: number,
  statusCode: number,
  hasVariance: boolean,
  durationMs: number
): { score: number; level: RiskLevel; investigation: InvestigationStatus; reason: string } {
  if (statusCode === 502 || statusCode === 504) {
    return {
      score: 0.88,
      level: "critical",
      investigation: "escalated",
      reason: `Fraud check timed out before replying (Error ${statusCode})`,
    };
  }
  if (hasVariance) {
    return {
      score: 0.74,
      level: "high",
      investigation: "flagged",
      reason: "Payment said Success, but the saved amount did not match what was paid",
    };
  }
  if (statusCode >= 500 || statusCode === 0) {
    return {
      score: 0.56,
      level: "medium",
      investigation: "monitoring",
      reason:
        statusCode === 0
          ? "Could not reach the payment server (network offline)"
          : `Bank or gateway returned an error (Error ${statusCode})`,
    };
  }
  if (amount >= 5000 || durationMs > 800) {
    return {
      score: amount >= 10000 ? 0.34 : 0.24,
      level: "medium",
      investigation: "monitoring",
      reason:
        durationMs > 800
          ? `Payment worked, but took ${durationMs} ms (slower than 800 ms goal)`
          : "Large payment over ₹5,000 — marked for a routine look",
    };
  }
  return {
    score: 0.08,
    level: "low",
    investigation: "cleared",
    reason: "Passed automatic fraud safety checks",
  };
}

export async function submitPayment(
  payload: PayPayload,
  merchantOverride?: string,
  options?: { signal?: AbortSignal; timeoutMs?: number }
): Promise<TransactionRecord> {
  const started = performance.now();
  const now = new Date();
  const timestamp = now.toLocaleTimeString("en-IN", { hour12: false });
  const isoTime = now.toISOString();
  const merchant = merchantOverride ?? inferMerchant(payload.merchant_tier, payload.user_id);

  const { signal, cleanup } = withTimeoutSignal(options?.timeoutMs ?? 8000, options?.signal);

  try {
    const res = await fetch("/api/pay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, merchant }),
      signal,
    });
    const durationMs = Math.round(performance.now() - started);

    let data: Record<string, unknown> = {};
    try {
      data = (await res.json()) as Record<string, unknown>;
    } catch {
      data = {};
    }

    if (!res.ok) {
      const detail =
        typeof data.detail === "string"
          ? data.detail
          : `Payment server returned Error ${res.status}`;
      const risk = classifyRisk(payload.amount_inr, res.status, false, durationMs);
      return {
        id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        txId: `err_${Date.now().toString(36).slice(-8)}`,
        timestamp,
        isoTime,
        merchant,
        user_id: payload.user_id,
        corridor: payload.corridor,
        merchant_tier: payload.merchant_tier,
        charged_inr: payload.amount_inr,
        settled_inr: null,
        statusCode: res.status,
        paymentStatus: "failed",
        settlementStatus: "failed",
        durationMs,
        riskScore: risk.score,
        riskLevel: risk.level,
        investigationStatus: risk.investigation,
        riskReason: risk.reason,
        errorDetail: detail,
        source: "live",
      };
    }

    const ok = data as unknown as PaySuccessResponse;
    const charged = Number(ok.charged_inr ?? payload.amount_inr);
    const settled = Number(ok.settled_inr ?? payload.amount_inr);
    const hasVariance = Boolean(ok.mismatch) || Math.abs(charged - settled) > 0.01;
    const fallbackRisk = classifyRisk(charged, res.status, hasVariance, durationMs);

    const paymentStatus: PaymentStatus = hasVariance ? "variance" : "success";
    const settlementStatus: SettlementStatus = hasVariance ? "mismatch" : "settled";

    const riskScore =
      typeof ok.risk_score === "number" ? ok.risk_score : fallbackRisk.score;
    const riskLevel: RiskLevel =
      ok.risk_level ?? (hasVariance ? "high" : fallbackRisk.level);
    const investigationStatus: InvestigationStatus = hasVariance
      ? "flagged"
      : riskLevel === "critical"
        ? "escalated"
        : riskLevel === "high"
          ? "flagged"
          : riskLevel === "medium"
            ? "monitoring"
            : fallbackRisk.investigation;

    return {
      id: `live-${ok.tx_id ?? Date.now()}`,
      txId: ok.tx_id ?? `tx_${Date.now().toString(36)}`,
      timestamp,
      isoTime: ok.timestamp_iso ?? isoTime,
      merchant: ok.merchant ?? merchant,
      user_id: payload.user_id,
      corridor: payload.corridor,
      merchant_tier: ok.merchant_tier ?? payload.merchant_tier,
      charged_inr: charged,
      settled_inr: settled,
      statusCode: res.status,
      paymentStatus,
      settlementStatus,
      durationMs: typeof ok.duration_ms === "number" ? ok.duration_ms : durationMs,
      riskScore,
      riskLevel,
      investigationStatus,
      riskReason: hasVariance
        ? fallbackRisk.reason
        : riskLevel === "low"
          ? fallbackRisk.reason
          : `Fraud check scored ${riskScore.toFixed(3)} (${riskLevel.toUpperCase()})`,
      errorDetail: null,
      traceId: ok.trace_id,
      source: "live",
    };
  } catch (err) {
    const durationMs = Math.round(performance.now() - started);
    const msg =
      err instanceof Error && err.name === "AbortError"
        ? "Payment request timed out or was cancelled"
        : err instanceof Error
          ? err.message
          : "Network error";

    return {
      id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      txId: `net_${Date.now().toString(36).slice(-8)}`,
      timestamp,
      isoTime,
      merchant,
      user_id: payload.user_id,
      corridor: payload.corridor,
      merchant_tier: payload.merchant_tier,
      charged_inr: payload.amount_inr,
      settled_inr: null,
      statusCode: 0,
      paymentStatus: "failed",
      settlementStatus: "failed",
      durationMs,
      riskScore: 0.65,
      riskLevel: "high",
      investigationStatus: "flagged",
      riskReason: "Could not connect to the payment server",
      errorDetail: msg,
      source: "live",
    };
  } finally {
    cleanup();
  }
}

export async function scoreFraudTransaction(
  payload: FraudScorePayload,
  options?: { signal?: AbortSignal; timeoutMs?: number }
): Promise<FraudEvaluationRecord> {
  const started = performance.now();
  const timestamp = new Date().toLocaleTimeString("en-IN", { hour12: false });
  const { signal, cleanup } = withTimeoutSignal(options?.timeoutMs ?? 6000, options?.signal);

  try {
    const res = await fetch("/api/fraud/score", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    });
    const durationMs = Math.round(performance.now() - started);

    let data: Record<string, unknown> = {};
    try {
      data = (await res.json()) as Record<string, unknown>;
    } catch {
      data = {};
    }

    if (!res.ok) {
      const detail =
        typeof data.detail === "string"
          ? data.detail
          : `Fraud check server returned Error ${res.status}`;
      return {
        id: `frd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tx_id: payload.tx_id,
        user_id: payload.user_id,
        amount_inr: payload.amount_inr,
        simulate_timeout: payload.simulate_timeout,
        risk_score: null,
        decision: "ERROR",
        statusCode: res.status,
        durationMs,
        errorDetail: detail,
        timestamp,
        source: "live",
      };
    }

    const ok = data as unknown as FraudScoreResponse;
    return {
      id: `frd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tx_id: ok.tx_id ?? payload.tx_id,
      user_id: payload.user_id,
      amount_inr: payload.amount_inr,
      simulate_timeout: payload.simulate_timeout,
      risk_score: Number(ok.risk_score),
      decision: ok.decision ?? "ALLOW",
      statusCode: res.status,
      durationMs,
      errorDetail: null,
      timestamp,
      source: "live",
    };
  } catch (err) {
    const durationMs = Math.round(performance.now() - started);
    const msg =
      err instanceof Error && err.name === "AbortError"
        ? "Fraud check timed out"
        : err instanceof Error
          ? err.message
          : "Network error";
    return {
      id: `frd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tx_id: payload.tx_id,
      user_id: payload.user_id,
      amount_inr: payload.amount_inr,
      simulate_timeout: payload.simulate_timeout,
      risk_score: null,
      decision: "OFFLINE",
      statusCode: 0,
      durationMs,
      errorDetail: msg,
      timestamp,
      source: "live",
    };
  } finally {
    cleanup();
  }
}

export async function checkAllServicesHealth(externalSignal?: AbortSignal): Promise<ServiceStatus[]> {
  const targets: Array<{
    key: ServiceStatus["key"];
    label: string;
    port: string;
    url: string;
  }> = [
    { key: "gateway", label: "Payment Service", port: ":8011", url: "/health/gateway" },
    { key: "ledger", label: "Bank Ledger", port: ":8012", url: "/health/ledger" },
    { key: "fraud", label: "Fraud Check", port: ":8013", url: "/health/fraud" },
  ];

  return Promise.all(
    targets.map(async (target) => {
      const t0 = performance.now();
      const checkedAt = new Date().toLocaleTimeString("en-IN", { hour12: false });
      const { signal, cleanup } = withTimeoutSignal(3500, externalSignal);

      try {
        const res = await fetch(target.url, { cache: "no-store", signal });
        const latencyMs = Math.round(performance.now() - t0);
        if (!res.ok) {
          return {
            key: target.key,
            label: target.label,
            port: target.port,
            up: false,
            latencyMs,
            checkedAt,
          };
        }
        const json = (await res.json()) as {
          status?: string;
          entries?: number;
          mode?: string;
        };
        const up = json.status === "ok";
        const meta =
          target.key === "ledger" && typeof json.entries === "number"
            ? `${json.entries} saved records`
            : target.key === "gateway" && typeof json.mode === "string"
              ? `test mode: ${json.mode}`
              : "running smoothly";

        return {
          key: target.key,
          label: target.label,
          port: target.port,
          up,
          latencyMs,
          meta,
          faultMode: json.mode,
          checkedAt,
        };
      } catch {
        return {
          key: target.key,
          label: target.label,
          port: target.port,
          up: false,
          latencyMs: null,
          checkedAt,
        };
      } finally {
        cleanup();
      }
    })
  );
}

/**
 * Lightweight, credential-free probe to check whether the configured local Grafana URL responds.
 */
export async function probeGrafanaReachable(baseUrl: string): Promise<boolean> {
  const { signal, cleanup } = withTimeoutSignal(3500);
  try {
    const clean = baseUrl.replace(/\/+$/, "");
    await fetch(`${clean}/api/health`, { mode: "no-cors", cache: "no-store", signal });
    return true;
  } catch {
    return false;
  } finally {
    cleanup();
  }
}

export async function fetchBackendTransactions(
  externalSignal?: AbortSignal
): Promise<{ ok: boolean; transactions: TransactionRecord[] }> {
  const { signal, cleanup } = withTimeoutSignal(4000, externalSignal);
  try {
    const res = await fetch("/api/transactions?limit=200", { cache: "no-store", signal });
    if (!res.ok) return { ok: false, transactions: [] };
    const json = (await res.json()) as {
      transactions?: Array<{
        tx_id: string;
        user_id: string;
        merchant: string;
        merchant_tier: MerchantTier;
        corridor: Corridor;
        charged_inr: number;
        settled_inr: number | null;
        payment_status: PaymentStatus;
        settlement_status: SettlementStatus;
        mismatch?: boolean;
        status_code: number;
        duration_ms: number;
        risk_score: number;
        risk_level: RiskLevel;
        error_detail: string | null;
        trace_id?: string;
        timestamp_iso: string;
      }>;
    };
    const rows = Array.isArray(json.transactions) ? json.transactions : [];
    const mapped: TransactionRecord[] = rows.map((row) => {
      const iso = row.timestamp_iso || new Date().toISOString();
      const ts = new Date(iso).toLocaleTimeString("en-IN", { hour12: false });
      const hasVariance = Boolean(row.mismatch) || row.payment_status === "variance";
      const riskFallback = classifyRisk(
        row.charged_inr,
        row.status_code,
        hasVariance,
        row.duration_ms
      );
      return {
        id: `srv-${row.tx_id}`,
        txId: row.tx_id,
        timestamp: ts,
        isoTime: iso,
        merchant: row.merchant || "KuberPay Merchant",
        user_id: row.user_id,
        corridor: row.corridor,
        merchant_tier: row.merchant_tier || "retail",
        charged_inr: row.charged_inr,
        settled_inr: row.settled_inr,
        statusCode: row.status_code,
        paymentStatus: row.payment_status,
        settlementStatus: row.settlement_status,
        durationMs: row.duration_ms,
        riskScore: typeof row.risk_score === "number" ? row.risk_score : riskFallback.score,
        riskLevel: row.risk_level ?? riskFallback.level,
        investigationStatus: riskFallback.investigation,
        riskReason: riskFallback.reason,
        errorDetail: row.error_detail,
        traceId: row.trace_id,
        source: "live",
      };
    });
    return { ok: true, transactions: mapped };
  } catch {
    return { ok: false, transactions: [] };
  } finally {
    cleanup();
  }
}

export async function fetchFraudCases(
  externalSignal?: AbortSignal
): Promise<{ ok: boolean; cases: FraudCaseRecord[] }> {
  const { signal, cleanup } = withTimeoutSignal(4000, externalSignal);
  try {
    const res = await fetch("/api/fraud/cases?limit=200", { cache: "no-store", signal });
    if (!res.ok) return { ok: false, cases: [] };
    const json = (await res.json()) as { cases?: FraudCaseRecord[] };
    return { ok: true, cases: Array.isArray(json.cases) ? json.cases : [] };
  } catch {
    return { ok: false, cases: [] };
  } finally {
    cleanup();
  }
}

export async function updateFraudCaseStatus(
  txId: string,
  status: InvestigationStatus,
  note: string,
  updatedBy: string
): Promise<{ ok: boolean; caseRecord?: FraudCaseRecord; error?: string }> {
  const { signal, cleanup } = withTimeoutSignal(4000);
  try {
    const res = await fetch(`/api/fraud/cases/${encodeURIComponent(txId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, note, updated_by: updatedBy }),
      signal,
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }
    const json = (await res.json()) as { case?: FraudCaseRecord };
    return { ok: true, caseRecord: json.case };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Network error" };
  } finally {
    cleanup();
  }
}

export async function fetchBackendSettlements(externalSignal?: AbortSignal): Promise<{
  ok: boolean;
  summary: SettlementSummary | null;
  settlements: Array<{
    tx_id: string;
    reconciliation_status: string;
    reconciled_note: string | null;
    reconciled_resolution: "acknowledged" | "escalated" | "adjusted" | null;
  }>;
}> {
  const { signal, cleanup } = withTimeoutSignal(4000, externalSignal);
  try {
    const res = await fetch("/api/settlements?limit=200", { cache: "no-store", signal });
    if (!res.ok) return { ok: false, summary: null, settlements: [] };
    const json = (await res.json()) as {
      summary?: SettlementSummary;
      settlements?: Array<{
        tx_id: string;
        reconciliation_status: string;
        reconciled_note: string | null;
        reconciled_resolution: "acknowledged" | "escalated" | "adjusted" | null;
      }>;
    };
    return {
      ok: true,
      summary: json.summary ?? null,
      settlements: Array.isArray(json.settlements) ? json.settlements : [],
    };
  } catch {
    return { ok: false, summary: null, settlements: [] };
  } finally {
    cleanup();
  }
}

export async function reconcileBackendSettlement(
  txId: string,
  resolution: "acknowledged" | "escalated" | "adjusted",
  note: string,
  operator: string
): Promise<{ ok: boolean }> {
  const { signal, cleanup } = withTimeoutSignal(4000);
  try {
    const res = await fetch(`/api/settlements/${encodeURIComponent(txId)}/reconcile`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resolution, note, operator }),
      signal,
    });
    return { ok: res.ok };
  } catch {
    return { ok: false };
  } finally {
    cleanup();
  }
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}
