import { FormEvent, useMemo, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Eye,
  Play,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { formatInr } from "../services/api";
import {
  FraudCaseRecord,
  FraudEvaluationRecord,
  FraudScorePayload,
  InvestigationStatus,
  RiskLevel,
  ServiceStatus,
  TransactionRecord,
} from "../types/kuberpay";
import { Dropdown, DropdownOption } from "../components/ui/Dropdown";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadingSkeleton } from "../components/ui/LoadingSkeleton";
import { MetricCard } from "../components/ui/MetricCard";
import { PageHeader } from "../components/ui/PageHeader";
import { StatusBadge } from "../components/ui/StatusBadge";
import { Tabs } from "../components/ui/Tabs";

interface FraudDetectionProps {
  transactions: TransactionRecord[];
  fraudService?: ServiceStatus;
  fraudCases?: FraudCaseRecord[];
  fraudEvaluations: FraudEvaluationRecord[];
  fraudScoring: boolean;
  onScoreFraud: (payload: FraudScorePayload) => Promise<FraudEvaluationRecord>;
  globalSearch: string;
  onSelectTx: (tx: TransactionRecord) => void;
  onUpdateInvestigation: (id: string, status: InvestigationStatus, note?: string) => void;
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

const INV_OPTIONS: Array<DropdownOption<"all" | InvestigationStatus>> = [
  { value: "all", label: "All Review States" },
  { value: "flagged", label: "Needs Review" },
  { value: "escalated", label: "Urgent Check" },
  { value: "monitoring", label: "Watching" },
  { value: "cleared", label: "Marked Safe" },
];

export function FraudDetection({
  transactions,
  fraudService,
  fraudCases = [],
  fraudEvaluations,
  fraudScoring,
  onScoreFraud,
  globalSearch,
  onSelectTx,
  onUpdateInvestigation,
}: FraudDetectionProps) {
  const [riskFilter, setRiskFilter] = useState<"all" | RiskLevel>("all");
  const [invFilter, setInvFilter] = useState<"all" | InvestigationStatus>("all");
  const [localSearch, setLocalSearch] = useState("");
  const [focusedAlertId, setFocusedAlertId] = useState<string | null>(null);

  // Live POST /fraud/score form state
  const [scoreForm, setScoreForm] = useState<FraudScorePayload>({
    tx_id: `tx_eval_${Math.floor(1000 + Math.random() * 8999)}`,
    user_id: "usr_40912",
    amount_inr: 12500,
    simulate_timeout: false,
  });
  const [scoreError, setScoreError] = useState<string | null>(null);

  const handleScoreSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setScoreError(null);
    if (!scoreForm.tx_id.trim() || !scoreForm.user_id.trim()) {
      setScoreError("Transaction ID and User ID are required.");
      return;
    }
    if (!Number.isFinite(scoreForm.amount_inr) || scoreForm.amount_inr <= 0) {
      setScoreError("Amount must be greater than ₹0.00.");
      return;
    }
    await onScoreFraud({
      ...scoreForm,
      tx_id: scoreForm.tx_id.trim(),
      user_id: scoreForm.user_id.trim(),
    });
    setScoreForm((prev) => ({
      ...prev,
      tx_id: `tx_eval_${Math.floor(1000 + Math.random() * 8999)}`,
    }));
  };

  const suspicious = useMemo(() => {
    const q = (localSearch || globalSearch).trim().toLowerCase();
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
  }, [globalSearch, invFilter, localSearch, riskFilter, transactions]);

  const highCritCount = transactions.filter(
    (t) => t.riskLevel === "high" || t.riskLevel === "critical"
  ).length;
  const exposedVolume = suspicious.reduce((s, t) => s + t.charged_inr, 0);
  const avgScore =
    transactions.length > 0
      ? transactions.reduce((s, t) => s + t.riskScore, 0) / transactions.length
      : 0;

  const riskCounts = (["low", "medium", "high", "critical"] as RiskLevel[]).map((level) => ({
    level,
    count: transactions.filter((t) => t.riskLevel === level).length,
  }));
  const totalTx = Math.max(transactions.length, 1);

  const scoreBuckets = [
    { label: "0.00–0.25", count: transactions.filter((t) => t.riskScore < 0.25).length, color: "#27845D" },
    {
      label: "0.25–0.50",
      count: transactions.filter((t) => t.riskScore >= 0.25 && t.riskScore < 0.5).length,
      color: "#88A5C3",
    },
    {
      label: "0.50–0.75",
      count: transactions.filter((t) => t.riskScore >= 0.5 && t.riskScore < 0.75).length,
      color: "#C58B3C",
    },
    { label: "0.75–1.00", count: transactions.filter((t) => t.riskScore >= 0.75).length, color: "#C65B55" },
  ];
  const maxBucket = Math.max(...scoreBuckets.map((b) => b.count), 1);

  const focusedAlert =
    suspicious.find((t) => t.id === focusedAlertId) ?? suspicious[0] ?? null;
  const focusedServerCase = focusedAlert
    ? fraudCases.find((c) => c.tx_id === focusedAlert.txId) ?? null
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fraud Check & Risk Alerts"
        subtitle="Test real-time fraud scoring and mark suspicious payments after checking them."
        badge={{
          tone: fraudService?.up ? "success" : "error",
          text: fraudService?.up ? "Fraud Server ONLINE" : "Fraud Server OFFLINE",
          dot: true,
        }}
      />

      {/* KPI Overview */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Fraud Server Status"
          value={fraudService?.up ? "ONLINE" : "OFFLINE"}
          sublabel={
            fraudService?.up
              ? `Responded in ${fraudService.latencyMs ?? 0} ms`
              : "Server not reachable right now"
          }
          icon={<ShieldCheck className="h-4 w-4" />}
          badge={{
            tone: fraudService?.up ? "success" : "error",
            text: fraudService?.up ? "ON" : "OFF",
            dot: true,
          }}
        />
        <MetricCard
          label="Risky Payments"
          numericValue={highCritCount}
          formatValue={(n) => `${Math.round(n)}`}
          sublabel={`${suspicious.length} payments in review list`}
          icon={<AlertOctagon className="h-4 w-4 text-[#C65B55]" />}
          badge={highCritCount > 0 ? { tone: "warning", text: "Check" } : undefined}
        />
        <MetricCard
          label="Money Under Review"
          numericValue={exposedVolume}
          formatValue={(n) => formatInr(n)}
          sublabel="Total INR value of flagged bills"
          icon={<AlertTriangle className="h-4 w-4 text-[#C58B3C]" />}
        />
        <MetricCard
          label="Average Risk Score"
          numericValue={avgScore}
          formatValue={(n) => n.toFixed(3)}
          sublabel="0.00 = Very Safe · 1.00 = High Risk"
          icon={<ShieldAlert className="h-4 w-4" />}
        />
      </section>

      {/* Live POST /fraud/score Evaluation Workbench */}
      <section className="kp-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#1A2433]">
              Test a Live Fraud Check
            </h3>
            <p className="text-xs text-[#525E6D]">
              Sends a sample bill to our live fraud server and gets a real score (for example:
              ₹12,500 returns ~0.18 SAFE, unless we force a timeout error).
            </p>
          </div>
          <StatusBadge tone="primary" mono>
            LIVE TEST
          </StatusBadge>
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleScoreSubmit(e)}
            className="lg:col-span-5 space-y-3.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="fr-tx" className="block text-xs font-medium text-[#525E6D] mb-1">
                  Payment ID
                </label>
                <input
                  id="fr-tx"
                  type="text"
                  value={scoreForm.tx_id}
                  onChange={(e) => setScoreForm((p) => ({ ...p, tx_id: e.target.value }))}
                  className="w-full rounded-md border border-[#D0C4B6] px-3 py-1.5 text-xs font-mono focus:outline-none focus:border-[#88A5C3]"
                />
              </div>
              <div>
                <label htmlFor="fr-uid" className="block text-xs font-medium text-[#525E6D] mb-1">
                  Customer ID
                </label>
                <input
                  id="fr-uid"
                  type="text"
                  value={scoreForm.user_id}
                  onChange={(e) => setScoreForm((p) => ({ ...p, user_id: e.target.value }))}
                  className="w-full rounded-md border border-[#D0C4B6] px-3 py-1.5 text-xs font-mono focus:outline-none focus:border-[#88A5C3]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="fr-amt" className="block text-xs font-medium text-[#525E6D] mb-1">
                Bill Amount (INR)
              </label>
              <input
                id="fr-amt"
                type="number"
                min="1"
                step="0.01"
                value={scoreForm.amount_inr}
                onChange={(e) =>
                  setScoreForm((p) => ({ ...p, amount_inr: Number(e.target.value) }))
                }
                className="w-full rounded-md border border-[#D0C4B6] px-3 py-1.5 text-xs font-mono focus:outline-none focus:border-[#88A5C3]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[#525E6D] cursor-pointer">
              <input
                type="checkbox"
                checked={scoreForm.simulate_timeout}
                onChange={(e) =>
                  setScoreForm((p) => ({ ...p, simulate_timeout: e.target.checked }))
                }
                className="h-4 w-4 accent-[#88A5C3]"
              />
              <span>Pretend the fraud server is stuck (tests timeout error)</span>
            </label>

            {scoreError ? (
              <div className="text-xs text-[#B04540] font-medium">{scoreError}</div>
            ) : null}

            <button
              type="submit"
              disabled={fraudScoring}
              className="kp-press inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#88A5C3] hover:bg-[#7191B2] text-white text-xs font-medium disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {fraudScoring ? "Checking..." : "Check Risk Now"}
            </button>
          </form>

          <div className="lg:col-span-7">
            {fraudScoring ? (
              <LoadingSkeleton variant="table" rows={2} />
            ) : fraudEvaluations.length === 0 ? (
              <EmptyState
                icon={<ShieldAlert className="h-5 w-5" />}
                title="No live risk checks run yet"
                description="Click 'Check Risk Now' to ask the fraud server to score this payment."
              />
            ) : (
              <div className="overflow-x-auto rounded-md border border-[#D0C4B6]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#D0C4B6] bg-[#F0E4D2]/40 text-[#525E6D] uppercase tracking-wider text-[11px]">
                      <th className="py-2 pl-3 pr-2 font-semibold">Payment ID</th>
                      <th className="py-2 px-2 font-semibold text-right">Amount</th>
                      <th className="py-2 px-2 font-semibold text-right">Risk Score</th>
                      <th className="py-2 px-2 font-semibold">Result</th>
                      <th className="py-2 pl-2 pr-3 font-semibold text-right">Speed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D0C4B6]/60 bg-white">
                    {fraudEvaluations.slice(0, 5).map((ev) => (
                      <tr key={ev.id}>
                        <td className="py-2 pl-3 pr-2 font-mono text-[#1A2433]">{ev.tx_id}</td>
                        <td className="py-2 px-2 font-mono text-right">
                          {formatInr(ev.amount_inr)}
                        </td>
                        <td className="py-2 px-2 font-mono text-right font-semibold">
                          {ev.risk_score !== null ? ev.risk_score.toFixed(3) : "—"}
                        </td>
                        <td className="py-2 px-2">
                          <StatusBadge
                            tone={ev.errorDetail ? "error" : "success"}
                            mono
                          >
                            {ev.errorDetail ? `HTTP ${ev.statusCode || "ERR"}` : ev.decision}
                          </StatusBadge>
                        </td>
                        <td className="py-2 pl-2 pr-3 font-mono text-right text-[#525E6D]">
                          {ev.durationMs} ms
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Risk Distribution + Risk Score Histogram */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 kp-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#1A2433]">Payments by Risk Level</h3>
              <p className="text-xs text-[#525E6D]">Click a tab to filter the review list below</p>
            </div>
            <Tabs
              value={riskFilter}
              onChange={setRiskFilter}
              items={[
                { key: "all", label: "All" },
                { key: "low", label: "Low" },
                { key: "medium", label: "Medium" },
                { key: "high", label: "High" },
                { key: "critical", label: "Critical" },
              ]}
            />
          </div>

          <div className="h-3 rounded bg-[#F0E4D2] overflow-hidden flex border border-[#D0C4B6]/70">
            {riskCounts.map((item) => {
              const pct = Math.round((item.count / totalTx) * 100);
              const color =
                item.level === "low"
                  ? "#27845D"
                  : item.level === "medium"
                    ? "#88A5C3"
                    : item.level === "high"
                      ? "#C58B3C"
                      : "#C65B55";
              return item.count > 0 ? (
                <div
                  key={item.level}
                  style={{ width: `${pct}%`, backgroundColor: color }}
                  title={`${item.level.toUpperCase()}: ${item.count} (${pct}%)`}
                  className="h-full transition-all"
                />
              ) : null;
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {riskCounts.map((item) => (
              <div
                key={item.level}
                className="rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/30 p-3 flex items-center justify-between"
              >
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-[#525E6D] font-semibold">
                    {item.level}
                  </div>
                  <div className="font-mono text-lg font-semibold text-[#1A2433] mt-0.5">
                    {item.count}
                  </div>
                </div>
                <StatusBadge tone={RISK_TONE[item.level]} dot>
                  {Math.round((item.count / totalTx) * 100)}%
                </StatusBadge>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 kp-card p-5 flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-[#1A2433]">Risk Score Spread</h3>
            <p className="text-xs text-[#525E6D]">How many payments fall into each score range (0 = safest, 1 = riskiest)</p>
          </div>
          <div className="space-y-2.5">
            {scoreBuckets.map((b) => {
              const widthPct = Math.round((b.count / maxBucket) * 100);
              return (
                <div key={b.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-mono text-[#1A2433]">{b.label}</span>
                    <span className="font-mono text-[#525E6D]">{b.count} tx</span>
                  </div>
                  <div className="h-2.5 rounded bg-[#F0E4D2] border border-[#D0C4B6]/60 overflow-hidden">
                    <div
                      className="h-full rounded transition-all duration-300"
                      style={{ width: `${widthPct}%`, backgroundColor: b.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Suspicious Transactions + Investigation Detail View */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 kp-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#1A2433]">
                Payments Needing Review ({suspicious.length})
              </h3>
              <p className="text-xs text-[#525E6D]">
                Live payment cases sync with <code className="font-mono">PATCH /api/fraud/cases</code>{" "}
                in fraud-check memory; demo samples save in browser storage.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[#525E6D] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  placeholder="Search ID or reason..."
                  className="rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/25 pl-8 pr-2.5 py-1.5 text-xs focus:outline-none focus:bg-white focus:border-[#88A5C3]"
                />
              </div>
              <Dropdown
                value={invFilter}
                options={INV_OPTIONS}
                onChange={setInvFilter}
                ariaLabel="Filter by review status"
                className="min-w-[170px]"
              />
            </div>
          </div>

          {suspicious.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<ShieldCheck className="h-5 w-5" />}
                title="No risky payments found"
                description="All payments in this view look safe and normal."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#D0C4B6] bg-[#F0E4D2]/40 text-[#525E6D] uppercase tracking-wider text-[11px]">
                    <th className="py-2.5 pl-4 pr-3 font-semibold">Payment ID</th>
                    <th className="py-2.5 px-3 font-semibold">Shop &amp; Why Flagged</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                    <th className="py-2.5 px-3 font-semibold">Risk</th>
                    <th className="py-2.5 px-3 font-semibold">Review Status</th>
                    <th className="py-2.5 pl-3 pr-4 font-semibold text-right">Details</th>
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
                          isFocused ? "bg-[#AACDDC]/24" : "hover:bg-[#F0E4D2]/35"
                        }`}
                      >
                        <td className="py-2.5 pl-4 pr-3 font-mono text-[#1A2433]">
                          <div className="font-medium">{tx.txId}</div>
                          <div className="text-[10px] text-[#525E6D]">
                            score {tx.riskScore.toFixed(3)} · {tx.source.toUpperCase()}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-[#1A2433]">{tx.merchant}</div>
                          <div className="text-[11px] text-[#525E6D] truncate max-w-[220px]">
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
                            className="kp-press inline-flex items-center gap-1 px-2 py-1 rounded border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-[11px] font-medium text-[#1A2433]"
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

        {/* Investigation Detail View */}
        <div className="xl:col-span-4 kp-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#1A2433]">Selected Case Details</h3>
              <p className="text-xs text-[#525E6D]">
                {focusedServerCase
                  ? `Case ${focusedServerCase.case_id} · Server memory`
                  : "Saved in your browser"}
              </p>
            </div>
            <StatusBadge tone={focusedServerCase ? "primary" : "neutral"}>
              {focusedServerCase ? "SERVER CASE" : "BROWSER SAVED"}
            </StatusBadge>
          </div>

          {!focusedAlert ? (
            <div className="p-5 text-xs text-[#525E6D] text-center">
              Click any payment row to see why it was flagged.
            </div>
          ) : (
            <div className="p-5 space-y-4 animate-kp-fade">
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
                  <span className="text-[#525E6D]">Risk Meter</span>
                  <span className="font-mono font-semibold">
                    {focusedAlert.riskScore.toFixed(3)} / 1.000
                  </span>
                </div>
                <div className="h-2.5 rounded bg-[#F0E4D2] overflow-hidden border border-[#D0C4B6]/60">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.round(focusedAlert.riskScore * 100))}%`,
                      backgroundColor:
                        focusedAlert.riskScore >= 0.7
                          ? "#C65B55"
                          : focusedAlert.riskScore >= 0.3
                            ? "#C58B3C"
                            : "#88A5C3",
                    }}
                  />
                </div>
              </div>

              <div className="rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/30 p-3 text-xs space-y-1">
                <div className="font-semibold text-[#1A2433]">Why It Was Flagged</div>
                <p className="text-[#525E6D] leading-relaxed">{focusedAlert.riskReason}</p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#1A2433]">
                  Mark Review Status
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    ["monitoring", "flagged", "escalated", "cleared"] as InvestigationStatus[]
                  ).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => onUpdateInvestigation(focusedAlert.id, st)}
                      className={`kp-press py-1.5 px-2.5 rounded-md border text-xs font-medium capitalize transition ${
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

              {focusedServerCase && focusedServerCase.history.length > 0 ? (
                <div className="rounded-md border border-[#D0C4B6] bg-white p-3 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#525E6D]">
                    Investigation Audit Trail ({focusedServerCase.history.length})
                  </div>
                  <ul className="space-y-1.5 max-h-32 overflow-y-auto text-[11px]">
                    {focusedServerCase.history
                      .slice()
                      .reverse()
                      .map((entry, idx) => (
                        <li
                          key={`${entry.timestamp}-${idx}`}
                          className="border-l-2 border-[#88A5C3] pl-2 text-[#525E6D]"
                        >
                          <span className="font-mono font-semibold text-[#1A2433]">
                            {entry.to_status.toUpperCase()}
                          </span>{" "}
                          by {entry.actor}
                          <div className="text-[10px] text-[#525E6D] truncate">{entry.note}</div>
                        </li>
                      ))}
                  </ul>
                </div>
              ) : null}

              <button
                type="button"
                onClick={() => onSelectTx(focusedAlert)}
                className="kp-press w-full py-2 rounded-md border border-[#D0C4B6] hover:border-[#88A5C3] text-xs font-medium text-[#1A2433]"
              >
                See Full Payment Details
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
