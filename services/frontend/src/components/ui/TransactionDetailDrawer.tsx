import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  ShieldAlert,
  Terminal,
  X,
} from "lucide-react";
import { formatInr } from "../../services/api";
import { InvestigationStatus, TransactionRecord } from "../../types/kuberpay";
import { StatusBadge } from "./StatusBadge";

interface TransactionDetailDrawerProps {
  transaction: TransactionRecord | null;
  onClose: () => void;
  onUpdateInvestigation: (id: string, status: InvestigationStatus) => void;
  onCopySuccess?: (txId: string) => void;
}

export function TransactionDetailDrawer({
  transaction,
  onClose,
  onUpdateInvestigation,
  onCopySuccess,
}: TransactionDetailDrawerProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!transaction) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, transaction]);

  if (!transaction) return null;

  const hasVariance =
    transaction.settled_inr !== null &&
    Math.abs(transaction.charged_inr - transaction.settled_inr) > 0.01;
  const delta =
    transaction.settled_inr !== null
      ? transaction.settled_inr - transaction.charged_inr
      : 0;

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(transaction.txId);
      setCopied(true);
      onCopySuccess?.(transaction.txId);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#1A2433]/35"
      role="dialog"
      aria-modal="true"
      aria-label="Transaction details"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-kp-drawer w-full sm:max-w-lg bg-white h-full border-l border-[#D0C4B6] flex flex-col overflow-hidden shadow-xl"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#D0C4B6] bg-[#F0E4D2]/45 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#525E6D]">
                Payment Summary
              </span>
              <StatusBadge tone={transaction.source === "live" ? "primary" : "neutral"} dot>
                {transaction.source === "live" ? "LIVE" : "DEMO"}
              </StatusBadge>
            </div>
            <h2 className="text-base font-semibold text-[#1A2433] mt-0.5 truncate">
              {transaction.merchant}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close transaction drawer"
            className="kp-press p-1.5 rounded-md border border-[#D0C4B6] bg-white text-[#525E6D] hover:text-[#1A2433] hover:border-[#88A5C3]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Reference & Copy */}
          <div className="rounded-lg border border-[#D0C4B6] bg-[#F0E4D2]/30 p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-[#525E6D] font-medium">
                Payment Reference ID
              </div>
              <div className="font-mono text-sm font-semibold text-[#1A2433] truncate mt-0.5">
                {transaction.txId}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void copyId()}
              className="kp-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#D0C4B6] bg-white text-xs font-medium text-[#1A2433] hover:border-[#88A5C3] shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#27845D]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#525E6D]" />
                  Copy
                </>
              )}
            </button>
          </div>

          {/* 3-Hop Path Visualization */}
          <div className="rounded-lg border border-[#D0C4B6] bg-white p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#525E6D] mb-2">
              How This Payment Traveled (3 Steps)
            </div>
            <div className="flex items-center justify-between gap-1 text-[11px] font-mono">
              <span className="px-2 py-1 rounded bg-[#F0E4D2]/50 border border-[#D0C4B6] text-[#1A2433]">
                1. Payment App
              </span>
              <span className="text-[#88A5C3]">→</span>
              <span
                className={`px-2 py-1 rounded border ${
                  transaction.statusCode === 502 || transaction.statusCode === 504
                    ? "bg-[#C65B55]/10 border-[#C65B55]/40 text-[#B04540]"
                    : "bg-[#F0E4D2]/50 border-[#D0C4B6] text-[#1A2433]"
                }`}
              >
                2. Fraud Check
              </span>
              <span className="text-[#88A5C3]">→</span>
              <span
                className={`px-2 py-1 rounded border ${
                  hasVariance
                    ? "bg-[#C58B3C]/12 border-[#C58B3C]/45 text-[#966522]"
                    : "bg-[#F0E4D2]/50 border-[#D0C4B6] text-[#1A2433]"
                }`}
              >
                3. Bank Ledger
              </span>
            </div>
          </div>

          {/* Variance or Error Banner */}
          {hasVariance ? (
            <div className="rounded-lg border border-[#C58B3C]/45 bg-[#C58B3C]/10 p-3.5 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-[#C58B3C] shrink-0 mt-0.5" />
              <div className="text-xs text-[#1A2433] leading-relaxed">
                <span className="font-semibold">Hidden Money Mismatch:</span> The app told the
                customer &ldquo;Success&rdquo; (<code className="font-mono">HTTP 200</code>), but the
                bank ledger only saved{" "}
                <span className="font-mono font-semibold">
                  {formatInr(transaction.settled_inr ?? 0)}
                </span>{" "}
                out of{" "}
                <span className="font-mono font-semibold">
                  {formatInr(transaction.charged_inr)}
                </span>{" "}
                paid.
              </div>
            </div>
          ) : null}

          {transaction.errorDetail ? (
            <div className="rounded-lg border border-[#C65B55]/40 bg-[#C65B55]/10 p-3.5 text-xs text-[#1A2433]">
              <div className="font-semibold text-[#B04540] mb-1">
                Payment Failed (Error {transaction.statusCode || "Network"})
              </div>
              <p className="font-mono text-[#525E6D]">{transaction.errorDetail}</p>
            </div>
          ) : null}

          {/* Double-entry Breakdown */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#525E6D] mb-2">
              Paid vs. Saved Money Check
            </h3>
            <div className="rounded-lg border border-[#D0C4B6] divide-y divide-[#D0C4B6]/70 text-sm">
              <div className="px-4 py-2.5 flex justify-between">
                <span className="text-[#525E6D]">Paid by Customer</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatInr(transaction.charged_inr)}
                </span>
              </div>
              <div className="px-4 py-2.5 flex justify-between">
                <span className="text-[#525E6D]">Saved in Bank Ledger</span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    hasVariance
                      ? "text-[#C58B3C]"
                      : transaction.settled_inr !== null
                        ? "text-[#27845D]"
                        : "text-[#525E6D]"
                  }`}
                >
                  {transaction.settled_inr !== null ? formatInr(transaction.settled_inr) : "Not saved"}
                </span>
              </div>
              <div className="px-4 py-2.5 flex justify-between bg-[#F0E4D2]/30">
                <span className="text-xs font-medium text-[#525E6D]">Difference (Gap)</span>
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    hasVariance ? "text-[#C58B3C]" : "text-[#27845D]"
                  }`}
                >
                  {transaction.settled_inr !== null ? formatInr(delta) : "—"}
                </span>
              </div>
            </div>
          </div>

          {/* Metadata Grid */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#525E6D] mb-2">
              Payment Details
            </h3>
            <dl className="grid grid-cols-2 gap-3 rounded-lg border border-[#D0C4B6] p-4 text-xs">
              <div>
                <dt className="text-[#525E6D]">Customer ID</dt>
                <dd className="font-mono font-medium text-[#1A2433] mt-0.5">{transaction.user_id}</dd>
              </div>
              <div>
                <dt className="text-[#525E6D]">Paid Via</dt>
                <dd className="font-mono font-medium text-[#1A2433] mt-0.5">{transaction.corridor}</dd>
              </div>
              <div>
                <dt className="text-[#525E6D]">Business Size</dt>
                <dd className="capitalize font-medium text-[#1A2433] mt-0.5">
                  {transaction.merchant_tier}
                </dd>
              </div>
              <div>
                <dt className="text-[#525E6D]">Speed &amp; Status</dt>
                <dd className="font-mono font-medium text-[#1A2433] mt-0.5">
                  {transaction.durationMs} ms · Code {transaction.statusCode || "ERR"}
                </dd>
              </div>
              <div>
                <dt className="text-[#525E6D]">Time Paid</dt>
                <dd className="font-mono font-medium text-[#1A2433] mt-0.5">
                  {transaction.timestamp}
                </dd>
              </div>
              <div>
                <dt className="text-[#525E6D]">Risk Score (0 to 1)</dt>
                <dd className="font-mono font-medium text-[#1A2433] mt-0.5">
                  {transaction.riskScore.toFixed(3)} ({transaction.riskLevel.toUpperCase()})
                </dd>
              </div>
            </dl>
          </div>

          {/* Fraud Investigation Controls */}
          <div className="rounded-lg border border-[#D0C4B6] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1A2433]">
                <ShieldAlert className="h-4 w-4 text-[#88A5C3]" />
                Fraud &amp; Review Status ({transaction.source === "live" ? "Server Memory" : "Browser Saved"})
              </div>
              <StatusBadge
                tone={
                  transaction.investigationStatus === "cleared"
                    ? "success"
                    : transaction.investigationStatus === "escalated"
                      ? "error"
                      : transaction.investigationStatus === "flagged"
                        ? "warning"
                        : "primary"
                }
              >
                {transaction.investigationStatus.toUpperCase()}
              </StatusBadge>
            </div>
            <p className="text-xs text-[#525E6D]">{transaction.riskReason}</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {(["cleared", "monitoring", "flagged", "escalated"] as InvestigationStatus[]).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onUpdateInvestigation(transaction.id, st)}
                    className={`kp-press px-2.5 py-1 rounded text-[11px] font-medium border capitalize transition ${
                      transaction.investigationStatus === st
                        ? "bg-[#88A5C3] text-white border-[#88A5C3]"
                        : "bg-white text-[#525E6D] border-[#D0C4B6] hover:border-[#88A5C3] hover:text-[#1A2433]"
                    }`}
                  >
                    {st}
                  </button>
                )
              )}
            </div>
          </div>

          {/* Observability Correlation Hint */}
          <div className="rounded-lg border border-[#D0C4B6] bg-[#AACDDC]/20 p-3.5 text-xs text-[#1A2433] flex items-start gap-2.5">
            <Terminal className="h-4 w-4 text-[#1C2E40] shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">How to Find This in Grafana</div>
              <p className="text-[#525E6D] mt-0.5">
                Search <code className="font-mono text-[#1A2433]">{transaction.txId}</code>
                {transaction.traceId ? (
                  <>
                    {" "}
                    or trace ID <code className="font-mono text-[#1A2433]">{transaction.traceId}</code>
                  </>
                ) : null}{" "}
                in Grafana Explore to see its logs and exact step-by-step timing across Payment
                Gateway, Fraud Check, and Bank Ledger.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
