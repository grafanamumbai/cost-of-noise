import {
  Corridor,
  DateRangePreset,
  MerchantTier,
  PaymentStatus,
  SortDirection,
  SortField,
  TransactionRecord,
} from "../types/kuberpay";

export interface TransactionFilterCriteria {
  query: string;
  status: "all" | PaymentStatus;
  merchant: string;
  corridor: "all" | Corridor;
  tier: "all" | MerchantTier;
  source: "all" | "live" | "demo";
  datePreset: DateRangePreset;
  fromDate: string;
  toDate: string;
  nowMs?: number;
}

export function filterTransactions(
  transactions: TransactionRecord[],
  criteria: TransactionFilterCriteria
): TransactionRecord[] {
  const q = criteria.query.trim().toLowerCase();
  const nowMs = criteria.nowMs ?? Date.now();
  const startOfToday = new Date(nowMs);
  startOfToday.setHours(0, 0, 0, 0);

  return transactions.filter((tx) => {
    if (criteria.status !== "all" && tx.paymentStatus !== criteria.status) return false;
    if (criteria.merchant !== "all" && tx.merchant !== criteria.merchant) return false;
    if (criteria.corridor !== "all" && tx.corridor !== criteria.corridor) return false;
    if (criteria.tier !== "all" && tx.merchant_tier !== criteria.tier) return false;
    if (criteria.source !== "all" && tx.source !== criteria.source) return false;

    if (criteria.datePreset !== "all") {
      const txMs = Date.parse(tx.isoTime);
      if (!Number.isNaN(txMs)) {
        if (criteria.datePreset === "15m" && nowMs - txMs > 15 * 60_000) return false;
        if (criteria.datePreset === "1h" && nowMs - txMs > 60 * 60_000) return false;
        if (criteria.datePreset === "today" && txMs < startOfToday.getTime()) return false;
        if (criteria.datePreset === "custom") {
          if (criteria.fromDate && txMs < Date.parse(criteria.fromDate)) return false;
          if (criteria.toDate && txMs > Date.parse(criteria.toDate)) return false;
        }
      }
    }

    if (!q) return true;
    return (
      tx.txId.toLowerCase().includes(q) ||
      tx.merchant.toLowerCase().includes(q) ||
      tx.user_id.toLowerCase().includes(q) ||
      tx.corridor.toLowerCase().includes(q)
    );
  });
}

export function sortTransactions(
  rows: TransactionRecord[],
  field: SortField,
  direction: SortDirection
): TransactionRecord[] {
  const factor = direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (field === "charged_inr") return (a.charged_inr - b.charged_inr) * factor;
    if (field === "durationMs") return (a.durationMs - b.durationMs) * factor;
    if (field === "paymentStatus") return a.paymentStatus.localeCompare(b.paymentStatus) * factor;
    return (Date.parse(a.isoTime) - Date.parse(b.isoTime)) * factor;
  });
}

export function buildTransactionsCsv(rows: TransactionRecord[]): string {
  const header = [
    "tx_id",
    "timestamp",
    "merchant",
    "user_id",
    "corridor",
    "merchant_tier",
    "charged_inr",
    "settled_inr",
    "status_code",
    "payment_status",
    "duration_ms",
    "source",
  ];
  const lines = rows.map((r) =>
    [
      r.txId,
      r.timestamp,
      `"${r.merchant.replace(/"/g, '""')}"`,
      r.user_id,
      r.corridor,
      r.merchant_tier,
      r.charged_inr,
      r.settled_inr ?? "",
      r.statusCode,
      r.paymentStatus,
      r.durationMs,
      r.source,
    ].join(",")
  );
  return [header.join(","), ...lines].join("\n");
}
