import { useMemo, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Eye,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { formatInr } from "../services/api";
import {
  InvestigationStatus,
  RiskLevel,
  ServiceStatus,
  TransactionRecord,
} from "../types/kuberpay";
import { EmptyState } from "../components/ui/EmptyState";
import { MetricCard } from "../components/ui/MetricCard";
import { StatusBadge } from "../components/ui/StatusBadge";

interface FraudDetectionProps {
  transactions: TransactionRecord[];
  fraudService?: ServiceStatus;
  globalSearch: string;
  onSelectTx: (tx: TransactionRecord) => void;
  onUpdateInvestigation: (id: string, status: InvestigationStatus) => void;
}

const RISK_TONE: Record<RiskLevel, "success" | "primary" | "warning" | "error"> = {
  low: "success",
  medium: "primary",
  high: "warning",
  critical: "error",
};

const INV_TONE: Record<InvestigationStatus, "success" | "primary" | "warning" | "error"> = {
  cleared: "success",
  monitoring: "primary",
  flagged: "warning",
  escalated: "error",
};

export function FraudDetection({
  transactions,
  fraudService,
  globalSearch,
  onSelectTx,
  onUpdateInvestigation,
}: FraudDetectionProps) {
  const [riskFilter, setRiskFilter] = useState<"all" | RiskLevel>("all");
  const [invFilter, setInvFilter] = useState<"all" | InvestigationStatus>("all");
  const [focusedAlertId, setFocusedAlertId] = useState<string | null>(null);

  const suspicious = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return transactions.filter((tx) => {
      const isSuspicious =
        tx.riskLevel !== "low" || tx.investigationStatus !== "cleared";
      if (!isSuspicious) return false;
      if (riskFilter !== "all" && tx.riskLevel !== riskFilter) return false;
      if (invFilter !== "all" && tx.investigationStatus !== invFilter) return false;
      if (!q) return true;
      return (
        tx.txId.toLowerCase().includes(q) ||
        tx.merchant.toLowerCase().includes(q) ||
        tx.riskReason.toLowerCase().includes(q)
      );
    });
  }, [globalSearch, invFilter, riskFilter, transactions]);

  const highCritCount = transactions.filter(
    (t) => t.riskLevel === "high" || t.riskLevel === "critical"
  ).length;
  const exposedVolume = suspicious.reduce((s, t) => s + t.charged_inr, 0);
  const avgScore =
    transactions.length > 0
      ? (transactions.reduce((s, t) => s + t.riskScore, 0) / transactions.length).toFixed(3)
      : "0.000";

  const riskCounts = (["low", "medium", "high", "critical"] as RiskLevel[]).map((level) => ({
    level,
    count: transactions.filter((t) => t.riskLevel === level).length,
  }));

  const focusedAlert =
    suspicious.find((t) => t.id === focusedAlertId) ?? suspicious[0] ?? null;

  return (
    <div className="space-y-6">
      {/* KPI Overview */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Fraud-Check Service"
          value={fraudService?.up ? "ONLINE" : "OFFLINE"}
          sublabel={
            fraudService?.up
              ? `Port :8013 · ${fraudService.latencyMs ?? 0} ms probe`
              : "Check fraud-check container"
          }
          icon={<ShieldCheck className="h-4 w-4" />}
          badge={{
            tone: fraudService?.up ? "success" : "error",
            text: fraudService?.up ? "UP" : "DOWN",
          }}
        />
        <MetricCard
          label="High / Critical Alerts"
          value={String(highCritCount)}
          sublabel={`${suspicious.length} suspicious records total`}
          icon={<AlertOctagon className="h-4 w-4 text-[#C65B55]" />}
          badge={highCritCount > 0 ? { tone: "warning", text: "Review" } : undefined}
        />
        <MetricCard
          label="Monitored Exposure"
          value={formatInr(exposedVolume)}
          sublabel="Volume under risk review"
          icon={<AlertTriangle className="h-4 w-4 text-[#C58B3C]" />}
        />
        <MetricCard
          label="Mean Risk Score"
          value={avgScore}
          sublabel="xgb-risk-v3 scoring band (0.00–1.00)"
          icon={<ShieldAlert className="h-4 w-4" />}
        />
      </section>

      {/* Risk Classification Strip */}
      <section className="bg-white border border-[#D0C4B6] rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#1A2433]">
              Risk Classification Distribution
            </h2>
            <p className="text-xs text-[#525E6D]">
              Transactions scored via <code className="font-mono">POST /fraud/score</code> and
              clearing anomaly rules
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(["all", "low", "medium", "high", "critical"] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setRiskFilter(lvl)}
                className={`px-2.5 py-1 rounded text-xs font-medium capitalize border transition ${
                  riskFilter === lvl
                    ? "bg-[#88A5C3] text-white border-[#88A5C3]"
                    : "bg-white text-[#525E6D] border-[#D0C4B6] hover:border-[#88A5C3]"
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {riskCounts.map((item) => (
            <div
              key={item.level}
              className="rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/30 p-3 flex items-center justify-between"
            >
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#525E6D] font-semibold">
                  {item.level} Risk
                </div>
                <div className="font-mono text-lg font-semibold text-[#1A2433] mt-0.5">
                  {item.count}
                </div>
              </div>
              <StatusBadge tone={RISK_TONE[item.level]} dot>
                {item.level.toUpperCase()}
              </StatusBadge>
            </div>
          ))}
        </div>
      </section>

      {/* Suspicious Transactions + Alert Details Panel */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 bg-white border border-[#D0C4B6] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#1A2433]">
                Suspicious &amp; Flagged Transactions ({suspicious.length})
              </h2>
              <p className="text-xs text-[#525E6D]">
                Select a row to inspect alert evidence or update investigation status
              </p>
            </div>
            <select
              value={invFilter}
              onChange={(e) => setInvFilter(e.target.value as "all" | InvestigationStatus)}
              aria-label="Filter by investigation status"
              className="rounded-md border border-[#D0C4B6] bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#88A5C3]"
            >
              <option value="all">All Investigation States</option>
              <option value="flagged">Flagged</option>
              <option value="escalated">Escalated</option>
              <option value="monitoring">Monitoring</option>
              <option value="cleared">Cleared</option>
            </select>
          </div>

          {suspicious.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<ShieldCheck className="h-5 w-5" />}
                title="No suspicious alerts matching filters"
                description="All transactions in the current view fall under low-risk automated ALLOW thresholds."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#D0C4B6] bg-[#F0E4D2]/40 text-[#525E6D] uppercase tracking-wider text-[11px]">
                    <th className="py-2.5 pl-4 pr-3 font-semibold">Transaction</th>
                    <th className="py-2.5 px-3 font-semibold">Merchant</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                    <th className="py-2.5 px-3 font-semibold">Risk</th>
                    <th className="py-2.5 px-3 font-semibold">Investigation</th>
                    <th className="py-2.5 pl-3 pr-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D0C4B6]/60">
                  {suspicious.map((tx) => {
                    const isFocused = focusedAlert?.id === tx.id;
                    return (
                      <tr
                        key={tx.id}
                        onClick={() => setFocusedAlertId(tx.id)}
                        className={`cursor-pointer transition-colors ${
                          isFocused ? "bg-[#AACDDC]/22" : "hover:bg-[#F0E4D2]/30"
                        }`}
                      >
                        <td className="py-2.5 pl-4 pr-3 font-mono text-[#1A2433]">
                          <div>{tx.txId}</div>
                          <div className="text-[10px] text-[#525E6D]">
                            score {tx.riskScore.toFixed(3)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-[#1A2433]">{tx.merchant}</div>
                          <div className="text-[11px] text-[#525E6D] truncate max-w-[200px]">
                            {tx.riskReason}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold tabular-nums text-right">
                          {formatInr(tx.charged_inr)}
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusBadge tone={RISK_TONE[tx.riskLevel]} dot>
                            {tx.riskLevel.toUpperCase()}
                          </StatusBadge>
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusBadge tone={INV_TONE[tx.investigationStatus]}>
                            {tx.investigationStatus.toUpperCase()}
                          </StatusBadge>
                        </td>
                        <td className="py-2.5 pl-3 pr-4 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectTx(tx);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-[11px] font-medium text-[#1A2433]"
                          >
                            <Eye className="h-3 w-3" /> Inspect
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Alert Details Panel */}
        <div className="xl:col-span-4 bg-white border border-[#D0C4B6] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35">
            <h2 className="text-sm font-semibold text-[#1A2433]">Alert Details</h2>
            <p className="text-xs text-[#525E6D]">Risk indicator evidence &amp; case disposition</p>
          </div>

          {!focusedAlert ? (
            <div className="p-5 text-xs text-[#525E6D] text-center">
              Select a flagged transaction to review alert evidence.
            </div>
          ) : (
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-[#1A2433]">
                  {focusedAlert.txId}
                </span>
                <StatusBadge tone={RISK_TONE[focusedAlert.riskLevel]} dot>
                  {focusedAlert.riskLevel.toUpperCase()}
                </StatusBadge>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[#525E6D]">Risk Score</span>
                  <span className="font-mono font-semibold">
                    {focusedAlert.riskScore.toFixed(3)} / 1.000
                  </span>
                </div>
                <div className="h-2 rounded bg-[#F0E4D2] overflow-hidden border border-[#D0C4B6]/60">
                  <div
                    className={`h-full ${
                      focusedAlert.riskScore >= 0.7
                        ? "bg-[#C65B55]"
                        : focusedAlert.riskScore >= 0.3
                          ? "bg-[#C58B3C]"
                          : "bg-[#88A5C3]"
                    }`}
                    style={{ width: `${Math.min(100, Math.round(focusedAlert.riskScore * 100))}%` }}
                  />
                </div>
              </div>

              <div className="rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/30 p-3 text-xs space-y-1">
                <div className="font-semibold text-[#1A2433]">Trigger Reason</div>
                <p className="text-[#525E6D] leading-relaxed">{focusedAlert.riskReason}</p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#1A2433]">Update Disposition</div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    ["monitoring", "flagged", "escalated", "cleared"] as InvestigationStatus[]
                  ).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => onUpdateInvestigation(focusedAlert.id, st)}
                      className={`py-1.5 px-2.5 rounded-md border text-xs font-medium capitalize transition ${
                        focusedAlert.investigationStatus === st
                          ? "bg-[#88A5C3] text-white border-[#88A5C3]"
                          : "bg-white text-[#525E6D] border-[#D0C4B6] hover:border-[#88A5C3] hover:text-[#1A2433]"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectTx(focusedAlert)}
                className="w-full py-2 rounded-md border border-[#D0C4B6] hover:border-[#88A5C3] text-xs font-medium text-[#1A2433]"
              >
                Open Full Clearing Drawer
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
