import { useState } from "react";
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
}

export function TransactionDetailDrawer({
  transaction,
  onClose,
  onUpdateInvestigation,
}: TransactionDetailDrawerProps) {
  const [copied, setCopied] = useState(false);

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
    >
      <div className="w-full max-w-lg bg-white h-full border-l border-[#D0C4B6] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#D0C4B6] bg-[#F0E4D2]/45 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#525E6D]">
                Clearing Record
              </span>
              <StatusBadge tone={transaction.source === "live" ? "primary" : "neutral"}>
                {transaction.source.toUpperCase()}
              </StatusBadge>
            </div>
            <h2 className="text-base font-semibold text-[#1A2433] mt-0.5">
              {transaction.merchant}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close transaction drawer"
            className="p-1.5 rounded-md border border-[#D0C4B6] bg-white text-[#525E6D] hover:text-[#1A2433] hover:border-[#88A5C3] transition"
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
                Transaction Reference (tx_id)
              </div>
              <div className="font-mono text-sm font-semibold text-[#1A2433] truncate mt-0.5">
                {transaction.txId}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void copyId()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#D0C4B6] bg-white text-xs font-medium text-[#1A2433] hover:border-[#88A5C3] shrink-0"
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

          {/* Variance or Error Banner */}
          {hasVariance ? (
            <div className="rounded-lg border border-[#C58B3C]/45 bg-[#C58B3C]/10 p-3.5 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-[#C58B3C] shrink-0 mt-0.5" />
              <div className="text-xs text-[#1A2433] leading-relaxed">
                <span className="font-semibold">Silent Settlement Mismatch:</span> Gateway returned{" "}
                <code className="font-mono">HTTP 200</code>, while{" "}
                <code className="font-mono">ledger-service</code> posted{" "}
                <span className="font-mono font-semibold">
                  {formatInr(transaction.settled_inr ?? 0)}
                </span>{" "}
                against{" "}
                <span className="font-mono font-semibold">
                  {formatInr(transaction.charged_inr)}
                </span>{" "}
                charged.
              </div>
            </div>
          ) : null}

          {transaction.errorDetail ? (
            <div className="rounded-lg border border-[#C65B55]/40 bg-[#C65B55]/10 p-3.5 text-xs text-[#1A2433]">
              <div className="font-semibold text-[#B04540] mb-1">
                Authorization Error (HTTP {transaction.statusCode || "ERR"})
              </div>
              <p className="font-mono text-[#525E6D]">{transaction.errorDetail}</p>
            </div>
          ) : null}

          {/* Double-entry Breakdown */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#525E6D] mb-2">
              Double-Entry Settlement Breakdown
            </h3>
            <div className="rounded-lg border border-[#D0C4B6] divide-y divide-[#D0C4B6]/70 text-sm">
              <div className="px-4 py-2.5 flex justify-between">
                <span className="text-[#525E6D]">Authorized Charge</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatInr(transaction.charged_inr)}
                </span>
              </div>
              <div className="px-4 py-2.5 flex justify-between">
                <span className="text-[#525E6D]">Ledger Settled</span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    hasVariance
                      ? "text-[#C58B3C]"
                      : transaction.settled_inr !== null
                        ? "text-[#27845D]"
                        : "text-[#525E6D]"
                  }`}
                >
                  {transaction.settled_inr !== null ? formatInr(transaction.settled_inr) : "—"}
                </span>
              </div>
              <div className="px-4 py-2.5 flex justify-between bg-[#F0E4D2]/30">
                <span className="text-xs font-medium text-[#525E6D]">Clearing Delta</span>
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
              Payment Metadata
            </h3>
            <dl className="grid grid-cols-2 gap-3 rounded-lg border border-[#D0C4B6] p-4 text-xs">
              <div>
                <dt className="text-[#525E6D]">Account ID</dt>
                <dd className="font-mono font-medium text-[#1A2433] mt-0.5">{transaction.user_id}</dd>
              </div>
              <div>
                <dt className="text-[#525E6D]">Corridor</dt>
                <dd className="font-mono font-medium text-[#1A2433] mt-0.5">{transaction.corridor}</dd>
              </div>
              <div>
                <dt className="text-[#525E6D]">Merchant Tier</dt>
                <dd className="capitalize font-medium text-[#1A2433] mt-0.5">
                  {transaction.merchant_tier}
                </dd>
              </div>
              <div>
                <dt className="text-[#525E6D]">Latency / HTTP</dt>
                <dd className="font-mono font-medium text-[#1A2433] mt-0.5">
                  {transaction.durationMs} ms · HTTP {transaction.statusCode || "ERR"}
                </dd>
              </div>
              <div>
                <dt className="text-[#525E6D]">Timestamp</dt>
                <dd className="font-mono font-medium text-[#1A2433] mt-0.5">
                  {transaction.timestamp}
                </dd>
              </div>
              <div>
                <dt className="text-[#525E6D]">Fraud Risk Score</dt>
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
                Fraud &amp; Investigation State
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
                    className={`px-2.5 py-1 rounded text-[11px] font-medium border capitalize transition ${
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
              <div className="font-semibold">Loki &amp; Tempo Correlation</div>
              <p className="text-[#525E6D] mt-0.5">
                Query <code className="font-mono text-[#1A2433]">{transaction.txId}</code> in
                Grafana Explore to inspect the correlated <code className="font-mono">trace_id</code>{" "}
                and downstream spans across <code className="font-mono">payment-gateway</code>,{" "}
                <code className="font-mono">fraud-check</code>, and{" "}
                <code className="font-mono">ledger-service</code>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
