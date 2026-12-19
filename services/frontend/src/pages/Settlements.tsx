import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Scale,
  Search,
  XCircle,
} from "lucide-react";
import { formatInr } from "../services/api";
import { SettlementStatus, TransactionRecord } from "../types/kuberpay";
import { EmptyState } from "../components/ui/EmptyState";
import { MetricCard } from "../components/ui/MetricCard";
import { PageHeader } from "../components/ui/PageHeader";
import { StatusBadge } from "../components/ui/StatusBadge";
import { Tabs } from "../components/ui/Tabs";

interface SettlementsProps {
  transactions: TransactionRecord[];
  backendSynced?: boolean;
  globalSearch: string;
  compactTables: boolean;
  onSelectTx: (tx: TransactionRecord) => void;
  onReconcile?: (
    txId: string,
    resolution: "acknowledged" | "escalated" | "adjusted",
    note: string
  ) => void;
}

export function Settlements({
  transactions,
  backendSynced = false,
  globalSearch,
  compactTables,
  onSelectTx,
  onReconcile,
}: SettlementsProps) {
  const [statusFilter, setStatusFilter] = useState<"all" | SettlementStatus>("all");
  const [localSearch, setLocalSearch] = useState("");

  const totalChargedForHttp200 = transactions
    .filter((t) => t.statusCode === 200)
    .reduce((acc, t) => acc + t.charged_inr, 0);
  const totalSettledAll = transactions
    .filter((t) => t.settled_inr !== null)
    .reduce((acc, t) => acc + (t.settled_inr ?? 0), 0);

  const pendingCount = transactions.filter((t) => t.settlementStatus === "pending").length;
  const failedCount = transactions.filter((t) => t.settlementStatus === "failed").length;
  const mismatchRows = transactions.filter((t) => t.settlementStatus === "mismatch");
  const totalDeltaInr = mismatchRows.reduce(
    (acc, t) => acc + ((t.settled_inr ?? 0) - t.charged_inr),
    0
  );

  const settledRatio =
    totalChargedForHttp200 > 0
      ? Math.min(100, Math.round((totalSettledAll / totalChargedForHttp200) * 100))
      : 100;

  const filtered = useMemo(() => {
    const q = (localSearch || globalSearch).trim().toLowerCase();
    return transactions.filter((t) => {
      if (statusFilter !== "all" && t.settlementStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        t.txId.toLowerCase().includes(q) ||
        t.merchant.toLowerCase().includes(q) ||
        t.corridor.toLowerCase().includes(q)
      );
    });
  }, [globalSearch, localSearch, statusFilter, transactions]);

  const cellPad = compactTables ? "py-2" : "py-3";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Money Check (Settlements)"
        subtitle="Compare what customers paid with what our bank ledger actually saved so no rupee gets lost silently."
        badge={{
          tone: mismatchRows.length > 0 ? "warning" : "success",
          text:
            mismatchRows.length > 0
              ? `${mismatchRows.length} Amount Mismatch`
              : "All Matched",
          dot: true,
        }}
      />

      {/* Backend Ledger API Disclosure */}
      <div className="kp-card px-4 py-2.5 flex items-start gap-2.5 text-xs text-[#525E6D] bg-white">
        <Info className="h-4 w-4 text-[#88A5C3] shrink-0 mt-0.5" />
        <span>
          <strong className="text-[#1A2433]">Where This Data Comes From:</strong>{" "}
          {backendSynced
            ? "Connected to GET /api/settlements in ledger-service (holds up to 500 recent records in server memory; resets if containers restart)."
            : "Live server not reachable right now — showing clearly tagged DEMO examples."}
        </span>
      </div>

      {/* KPI Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          featured
          label="Total Money Saved"
          numericValue={totalSettledAll}
          formatValue={(n) => formatInr(n)}
          sublabel={`Out of ${formatInr(totalChargedForHttp200)} paid by customers`}
          icon={<CheckCircle2 className="h-4 w-4 text-[#27845D]" />}
          badge={{ tone: "success", text: `${settledRatio}% Matched` }}
        />
        <MetricCard
          label="Waiting for Bank"
          numericValue={pendingCount}
          formatValue={(n) => `${Math.round(n)}`}
          sublabel="Payments still clearing"
          icon={<Clock className="h-4 w-4 text-[#88A5C3]" />}
        />
        <MetricCard
          label="Failed Before Saving"
          numericValue={failedCount}
          formatValue={(n) => `${Math.round(n)}`}
          sublabel="Stopped before entering ledger"
          icon={<XCircle className="h-4 w-4 text-[#C65B55]" />}
        />
        <MetricCard
          label="Hidden Mismatches"
          numericValue={mismatchRows.length}
          formatValue={(n) => `${Math.round(n)}`}
          sublabel={
            mismatchRows.length > 0
              ? `Money gap: ${formatInr(totalDeltaInr)}`
              : "Zero missing rupees"
          }
          icon={<AlertTriangle className="h-4 w-4 text-[#C58B3C]" />}
          badge={
            mismatchRows.length > 0
              ? { tone: "warning", text: "Needs Check" }
              : { tone: "success", text: "0 Gap" }
          }
        />
      </section>

      {/* Charged vs Settled Visual + Refined Silent Mismatch Notice */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 kp-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#1A2433]">
                Paid vs. Saved Money Check
              </h3>
              <p className="text-xs text-[#525E6D]">
                Makes sure the rupees paid at checkout match the rupees saved in the bank ledger
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-[#1A2433]">
              {settledRatio}% Matched
            </span>
          </div>

          <div className="h-3 rounded bg-[#F0E4D2] border border-[#D0C4B6]/70 overflow-hidden flex">
            <div
              className="h-full bg-[#27845D] transition-all duration-300"
              style={{ width: `${settledRatio}%` }}
            />
            {settledRatio < 100 ? (
              <div
                className="h-full bg-[#C58B3C] transition-all duration-300"
                style={{ width: `${100 - settledRatio}%` }}
              />
            ) : null}
          </div>

          <div className="flex flex-wrap justify-between gap-4 text-xs pt-1">
            <span className="text-[#525E6D]">
              Paid by Customers:{" "}
              <strong className="font-mono text-[#1A2433]">
                {formatInr(totalChargedForHttp200)}
              </strong>
            </span>
            <span className="text-[#525E6D]">
              Saved in Ledger:{" "}
              <strong className="font-mono text-[#27845D]">
                {formatInr(totalSettledAll)}
              </strong>
            </span>
            <span className="text-[#525E6D]">
              Difference (Gap):{" "}
              <strong
                className={`font-mono ${
                  Math.abs(totalDeltaInr) > 0.01 ? "text-[#C58B3C]" : "text-[#27845D]"
                }`}
              >
                {formatInr(totalDeltaInr)}
              </strong>
            </span>
          </div>
        </div>

        <div className="lg:col-span-5 kp-card p-5 flex flex-col justify-between gap-3 border-l-4 border-l-[#C58B3C]">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-4 w-4 text-[#C58B3C] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-[#1A2433]">
                Hidden Mismatch Catch ({mismatchRows.length})
              </h3>
              <p className="text-xs text-[#525E6D] leading-relaxed">
                Catches silent bugs where a customer pays ₹12,000 and sees &ldquo;Success&rdquo;,
                but our ledger only saves ₹1,200.
              </p>
            </div>
          </div>
          {mismatchRows.length > 0 ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setStatusFilter(statusFilter === "mismatch" ? "all" : "mismatch")}
                className="kp-press px-3 py-1.5 rounded-md border border-[#C58B3C]/50 bg-[#C58B3C]/10 hover:bg-[#C58B3C]/20 text-xs font-medium text-[#966522]"
              >
                {statusFilter === "mismatch" ? "Show All Payments" : "Show Only Mismatches"}
              </button>
            </div>
          ) : null}
        </div>
      </section>

      {/* Transaction-Level Reconciliation Table */}
      <section className="kp-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#D0C4B6] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#1A2433]">
              Payment-by-Payment Money Check ({filtered.length})
            </h3>
            <p className="text-xs text-[#525E6D]">
              Click any row to see the exact difference between paid and saved money
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#525E6D] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Search ID or shop..."
                className="rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/25 pl-8 pr-2.5 py-1.5 text-xs focus:outline-none focus:bg-white focus:border-[#88A5C3]"
              />
            </div>

            <Tabs
              value={statusFilter}
              onChange={setStatusFilter}
              items={[
                { key: "all", label: "All" },
                { key: "settled", label: "Matched" },
                { key: "mismatch", label: "Mismatch", badge: mismatchRows.length },
                { key: "pending", label: "Waiting" },
                { key: "failed", label: "Failed" },
              ]}
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<Scale className="h-5 w-5" />}
              title="No matching payments here"
              description="Click 'All' above or clear the search box to see every payment."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter("all");
                    setLocalSearch("");
                  }}
                  className="kp-press px-3.5 py-1.5 rounded-md border border-[#D0C4B6] text-xs font-medium hover:border-[#88A5C3]"
                >
                  Clear Filters
                </button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#D0C4B6] bg-[#F0E4D2]/40 text-[#525E6D] uppercase tracking-wider text-[11px]">
                  <th className={`${cellPad} pl-4 pr-3 font-semibold`}>Payment ID</th>
                  <th className={`${cellPad} px-3 font-semibold`}>Shop &amp; Paid Via</th>
                  <th className={`${cellPad} px-3 font-semibold text-right`}>Paid</th>
                  <th className={`${cellPad} px-3 font-semibold text-right`}>Saved</th>
                  <th className={`${cellPad} px-3 font-semibold text-right`}>Difference</th>
                  <th className={`${cellPad} px-3 font-semibold`}>Check Result</th>
                  <th className={`${cellPad} pl-3 pr-4 font-semibold text-right`}>Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D0C4B6]/60">
                {filtered.map((row) => {
                  const delta =
                    row.settled_inr !== null ? row.settled_inr - row.charged_inr : null;
                  const tone =
                    row.settlementStatus === "settled"
                      ? "success"
                      : row.settlementStatus === "mismatch"
                        ? "warning"
                        : row.settlementStatus === "pending"
                          ? "secondary"
                          : "error";

                  return (
                    <tr
                      key={row.id}
                      onClick={() => onSelectTx(row)}
                      className={`cursor-pointer transition-colors ${
                        row.settlementStatus === "mismatch"
                          ? "bg-[#C58B3C]/5 hover:bg-[#C58B3C]/12"
                          : "hover:bg-[#AACDDC]/15"
                      }`}
                    >
                      <td className={`${cellPad} pl-4 pr-3 font-mono text-[#1A2433]`}>
                        <div className="flex items-center gap-1.5">
                          <span>{row.txId}</span>
                          <span className="text-[9px] px-1 rounded border border-[#D0C4B6] text-[#525E6D]">
                            {row.source.toUpperCase()}
                          </span>
                        </div>
                      </td>
                      <td className={`${cellPad} px-3`}>
                        <div className="font-medium text-[#1A2433]">{row.merchant}</div>
                        <div className="text-[11px] font-mono text-[#525E6D]">{row.corridor}</div>
                      </td>
                      <td
                        className={`${cellPad} px-3 font-mono tabular-nums text-right text-[#1A2433]`}
                      >
                        {formatInr(row.charged_inr)}
                      </td>
                      <td
                        className={`${cellPad} px-3 font-mono font-semibold tabular-nums text-right ${
                          row.settlementStatus === "mismatch"
                            ? "text-[#C58B3C]"
                            : row.settled_inr !== null
                              ? "text-[#27845D]"
                              : "text-[#525E6D]"
                        }`}
                      >
                        {row.settled_inr !== null ? formatInr(row.settled_inr) : "—"}
                      </td>
                      <td
                        className={`${cellPad} px-3 font-mono font-semibold tabular-nums text-right ${
                          delta !== null && Math.abs(delta) > 0.01
                            ? "text-[#C58B3C]"
                            : "text-[#525E6D]"
                        }`}
                      >
                        {delta !== null ? formatInr(delta) : "—"}
                      </td>
                      <td className={`${cellPad} px-3`}>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge tone={tone} dot>
                            {row.reconciledResolution
                              ? `REVIEWED (${row.reconciledResolution.toUpperCase()})`
                              : row.settlementStatus.toUpperCase()}
                          </StatusBadge>
                          {row.source === "live" &&
                          row.settlementStatus === "mismatch" &&
                          !row.reconciledResolution &&
                          onReconcile ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onReconcile(
                                  row.txId,
                                  "acknowledged",
                                  "Mismatch confirmed in Settlements console"
                                );
                              }}
                              className="kp-press px-2 py-0.5 rounded border border-[#C58B3C]/50 bg-white hover:bg-[#C58B3C]/15 text-[10px] font-medium text-[#966522]"
                            >
                              Acknowledge
                            </button>
                          ) : null}
                        </div>
                      </td>
                      <td
                        className={`${cellPad} pl-3 pr-4 font-mono tabular-nums text-right text-[#525E6D]`}
                      >
                        {row.timestamp}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
