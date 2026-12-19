import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Scale,
  XCircle,
} from "lucide-react";
import { formatInr } from "../services/api";
import { SettlementStatus, TransactionRecord } from "../types/kuberpay";
import { EmptyState } from "../components/ui/EmptyState";
import { MetricCard } from "../components/ui/MetricCard";
import { StatusBadge } from "../components/ui/StatusBadge";

interface SettlementsProps {
  transactions: TransactionRecord[];
  globalSearch: string;
  compactTables: boolean;
  onSelectTx: (tx: TransactionRecord) => void;
}

export function Settlements({
  transactions,
  globalSearch,
  compactTables,
  onSelectTx,
}: SettlementsProps) {
  const [statusFilter, setStatusFilter] = useState<"all" | SettlementStatus>("all");

  const totalSettledInr = transactions
    .filter((t) => t.settlementStatus === "settled")
    .reduce((acc, t) => acc + (t.settled_inr ?? 0), 0);
  const pendingCount = transactions.filter((t) => t.settlementStatus === "pending").length;
  const failedCount = transactions.filter((t) => t.settlementStatus === "failed").length;
  const mismatchRows = transactions.filter((t) => t.settlementStatus === "mismatch");
  const totalDeltaInr = mismatchRows.reduce(
    (acc, t) => acc + ((t.settled_inr ?? 0) - t.charged_inr),
    0
  );

  const filtered = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return transactions.filter((t) => {
      if (statusFilter !== "all" && t.settlementStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        t.txId.toLowerCase().includes(q) ||
        t.merchant.toLowerCase().includes(q) ||
        t.corridor.toLowerCase().includes(q)
      );
    });
  }, [globalSearch, statusFilter, transactions]);

  const cellPad = compactTables ? "py-2" : "py-3";

  return (
    <div className="space-y-6">
      {/* KPI Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Total Settled"
          value={formatInr(totalSettledInr)}
          sublabel="Balanced double-entry postings"
          icon={<CheckCircle2 className="h-4 w-4 text-[#27845D]" />}
          badge={{ tone: "success", text: "Balanced" }}
        />
        <MetricCard
          label="Pending Settlements"
          value={String(pendingCount)}
          sublabel="Awaiting bank rail clearing window"
          icon={<Clock className="h-4 w-4 text-[#88A5C3]" />}
        />
        <MetricCard
          label="Failed Settlements"
          value={String(failedCount)}
          sublabel="Aborted before ledger commit"
          icon={<XCircle className="h-4 w-4 text-[#C65B55]" />}
        />
        <MetricCard
          label="Reconciliation Mismatches"
          value={String(mismatchRows.length)}
          sublabel={
            mismatchRows.length > 0
              ? `Net variance: ${formatInr(totalDeltaInr)}`
              : "Zero charged vs settled divergence"
          }
          icon={<AlertTriangle className="h-4 w-4 text-[#C58B3C]" />}
          badge={
            mismatchRows.length > 0
              ? { tone: "warning", text: "Silent HTTP 200" }
              : { tone: "success", text: "0 Delta" }
          }
        />
      </section>

      {/* Silent Mismatch Alert Banner */}
      {mismatchRows.length > 0 ? (
        <section className="bg-white border border-[#C58B3C]/60 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-8 w-8 rounded-md bg-[#C58B3C]/15 flex items-center justify-center text-[#C58B3C] shrink-0">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#1A2433]">
                Silent Settlement Mismatch Alert ({mismatchRows.length})
              </h2>
              <p className="text-xs text-[#525E6D] mt-0.5">
                Gateway returned <code className="font-mono">HTTP 200</code> while{" "}
                <code className="font-mono">ledger-service</code> posted a lower amount than charged.
                Select a mismatch row below to inspect its <code className="font-mono">tx_id</code>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setStatusFilter("mismatch")}
            className="px-3 py-1.5 rounded-md bg-[#C58B3C] text-white text-xs font-medium hover:opacity-95"
          >
            Filter Mismatches Only
          </button>
        </section>
      ) : null}

      {/* Settlement History Table */}
      <section className="bg-white border border-[#D0C4B6] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#D0C4B6] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#1A2433]">
              Double-Entry Settlement Ledger ({filtered.length})
            </h2>
            <p className="text-xs text-[#525E6D]">
              Comparison of authorized charge vs <code className="font-mono">ledger-service</code>{" "}
              committed amount
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(["all", "settled", "mismatch", "pending", "failed"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded text-xs font-medium capitalize border transition ${
                  statusFilter === st
                    ? "bg-[#88A5C3] text-white border-[#88A5C3]"
                    : "bg-white text-[#525E6D] border-[#D0C4B6] hover:border-[#88A5C3]"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<Scale className="h-5 w-5" />}
              title="No settlement records match this filter"
              description="Switch back to All settlements or submit a payment to inspect double-entry reconciliation."
              action={
                <button
                  type="button"
                  onClick={() => setStatusFilter("all")}
                  className="px-3.5 py-1.5 rounded-md border border-[#D0C4B6] text-xs font-medium hover:border-[#88A5C3]"
                >
                  Show All Settlements
                </button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#D0C4B6] bg-[#F0E4D2]/40 text-[#525E6D] uppercase tracking-wider text-[11px]">
                  <th className={`${cellPad} pl-4 pr-3 font-semibold`}>Transaction ID</th>
                  <th className={`${cellPad} px-3 font-semibold`}>Merchant · Rail</th>
                  <th className={`${cellPad} px-3 font-semibold text-right`}>Charged</th>
                  <th className={`${cellPad} px-3 font-semibold text-right`}>Settled</th>
                  <th className={`${cellPad} px-3 font-semibold text-right`}>Clearing Delta</th>
                  <th className={`${cellPad} px-3 font-semibold`}>Status</th>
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
                      className="hover:bg-[#AACDDC]/15 cursor-pointer transition-colors"
                    >
                      <td className={`${cellPad} pl-4 pr-3 font-mono text-[#1A2433]`}>
                        {row.txId}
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
                        <StatusBadge tone={tone} dot>
                          {row.settlementStatus.toUpperCase()}
                        </StatusBadge>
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
