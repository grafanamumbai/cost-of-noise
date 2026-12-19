import {
  Corridor,
  InvestigationStatus,
  MerchantTier,
  PayPayload,
  PaySuccessResponse,
  PaymentStatus,
  RiskLevel,
  ServiceStatus,
  SettlementStatus,
  TransactionRecord,
} from "../types/kuberpay";

export const CORRIDOR_OPTIONS: Array<{ id: Corridor; label: string; hint: string }> = [
  { id: "upi_collect", label: "UPI Collect", hint: "VPA / Handle" },
  { id: "upi_qr", label: "UPI QR", hint: "Scan & Pay" },
  { id: "imps", label: "IMPS Transfer", hint: "Bank Rail" },
  { id: "card_3ds", label: "Card 3DS", hint: "Visa / Mastercard" },
];

export const MERCHANT_BY_TIER: Record<MerchantTier, string[]> = {
  enterprise: ["RazorEdge Enterprise", "Apex Treasury Ops", "Nova Logistics Pay"],
  smb: ["PineRetail Systems", "BazaarDirect Wholesale", "ZestPay Mobility"],
  retail: ["Verve Commerce India", "Kiran Fresh Mart", "UrbanCart Express"],
};

function inferMerchant(tier: MerchantTier, userId: string): string {
  const options = MERCHANT_BY_TIER[tier];
  const hash = userId.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return options[hash % options.length];
}

function classifyRisk(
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
      reason: "Fraud scoring timeout / upstream fault (HTTP " + statusCode + ")",
    };
  }
  if (hasVariance) {
    return {
      score: 0.74,
      level: "high",
      investigation: "flagged",
      reason: "Silent HTTP 200 settlement divergence detected",
    };
  }
  if (statusCode >= 500) {
    return {
      score: 0.56,
      level: "medium",
      investigation: "monitoring",
      reason: "Acquiring gateway rejection (HTTP " + statusCode + ")",
    };
  }
  if (amount >= 5000 || durationMs > 800) {
    return {
      score: amount >= 10000 ? 0.34 : 0.24,
      level: "medium",
      investigation: "monitoring",
      reason:
        durationMs > 800
          ? `Elevated clearing latency (${durationMs} ms > 800 ms SLA)`
          : "High-value INR payment (> ₹5,000 review band)",
    };
  }
  return {
    score: 0.08,
    level: "low",
    investigation: "cleared",
    reason: "Automated fraud score within ALLOW threshold",
  };
}

export async function submitPayment(
  payload: PayPayload,
  merchantOverride?: string
): Promise<TransactionRecord> {
  const started = performance.now();
  const now = new Date();
  const timestamp = now.toLocaleTimeString("en-IN", { hour12: false });
  const isoTime = now.toISOString();
  const merchant = merchantOverride ?? inferMerchant(payload.merchant_tier, payload.user_id);

  try {
    const res = await fetch("/api/pay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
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
          : `Gateway returned HTTP ${res.status}`;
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
    const hasVariance = Math.abs(charged - settled) > 0.01;
    const risk = classifyRisk(charged, res.status, hasVariance, durationMs);

    const paymentStatus: PaymentStatus = hasVariance ? "variance" : "success";
    const settlementStatus: SettlementStatus = hasVariance ? "mismatch" : "settled";

    return {
      id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      txId: ok.tx_id ?? `tx_${Date.now().toString(36)}`,
      timestamp,
      isoTime,
      merchant,
      user_id: payload.user_id,
      corridor: payload.corridor,
      merchant_tier: payload.merchant_tier,
      charged_inr: charged,
      settled_inr: settled,
      statusCode: res.status,
      paymentStatus,
      settlementStatus,
      durationMs,
      riskScore: risk.score,
      riskLevel: risk.level,
      investigationStatus: risk.investigation,
      riskReason: risk.reason,
      errorDetail: null,
      source: "live",
    };
  } catch (err) {
    const durationMs = Math.round(performance.now() - started);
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
      riskReason: "Network connection to payment-gateway failed",
      errorDetail: err instanceof Error ? err.message : "Network error",
      source: "live",
    };
  }
}

export async function checkAllServicesHealth(): Promise<ServiceStatus[]> {
  const targets: Array<{
    key: ServiceStatus["key"];
    label: string;
    port: string;
    url: string;
  }> = [
    { key: "gateway", label: "payment-gateway", port: ":8011", url: "/health/gateway" },
    { key: "ledger", label: "ledger-service", port: ":8012", url: "/health/ledger" },
    { key: "fraud", label: "fraud-check", port: ":8013", url: "/health/fraud" },
  ];

  return Promise.all(
    targets.map(async (target) => {
      const t0 = performance.now();
      const checkedAt = new Date().toLocaleTimeString("en-IN", { hour12: false });
      try {
        const res = await fetch(target.url, { cache: "no-store" });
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
            ? `${json.entries} ledger entries`
            : target.key === "gateway" && typeof json.mode === "string"
              ? `mode: ${json.mode}`
              : "healthy";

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
      }
    })
  );
}

/**
 * Lightweight, credential-free probe to check whether the configured local Grafana URL responds.
 * Uses mode: 'no-cors' so browser CORS never throws false errors; opaque responses still prove port reachability.
 */
export async function probeGrafanaReachable(baseUrl: string): Promise<boolean> {
  try {
    const clean = baseUrl.replace(/\/+$/, "");
    await fetch(`${clean}/api/health`, { mode: "no-cors", cache: "no-store" });
    return true;
  } catch {
    return false;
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
