import { useMemo, useState } from "react";
import { ArrowLeftRight, Download, Filter, RotateCcw, Search } from "lucide-react";
import { CORRIDOR_OPTIONS, formatInr } from "../services/api";
import {
  Corridor,
  MerchantTier,
  PaymentStatus,
  TransactionRecord,
} from "../types/kuberpay";
import { TransactionTable } from "../components/tables/TransactionTable";
import { EmptyState } from "../components/ui/EmptyState";

interface TransactionsProps {
  transactions: TransactionRecord[];
  compactTables: boolean;
  globalSearch: string;
  onSelectTx: (tx: TransactionRecord) => void;
}

export function Transactions({
  transactions,
  compactTables,
  globalSearch,
  onSelectTx,
}: TransactionsProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | PaymentStatus>("all");
  const [corridorFilter, setCorridorFilter] = useState<"all" | Corridor>("all");
  const [tierFilter, setTierFilter] = useState<"all" | MerchantTier>("all");
  const [sourceFilter, setSourceFilter] = useState<"all" | "live" | "demo">("all");

  const filtered = useMemo(() => {
    const q = (query || globalSearch).trim().toLowerCase();
    return transactions.filter((tx) => {
      if (statusFilter !== "all" && tx.paymentStatus !== statusFilter) return false;
      if (corridorFilter !== "all" && tx.corridor !== corridorFilter) return false;
      if (tierFilter !== "all" && tx.merchant_tier !== tierFilter) return false;
      if (sourceFilter !== "all" && tx.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        tx.txId.toLowerCase().includes(q) ||
        tx.merchant.toLowerCase().includes(q) ||
        tx.user_id.toLowerCase().includes(q) ||
        tx.corridor.toLowerCase().includes(q)
      );
    });
  }, [corridorFilter, globalSearch, query, sourceFilter, statusFilter, tierFilter, transactions]);

  const filteredVolume = filtered.reduce((acc, t) => acc + t.charged_inr, 0);

  const exportCsv = () => {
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
    const lines = filtered.map((r) =>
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
    const blob = new Blob([[header.join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `kuberpay-transactions-${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const resetAll = () => {
    setQuery("");
    setStatusFilter("all");
    setCorridorFilter("all");
    setTierFilter("all");
    setSourceFilter("all");
  };

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <section className="bg-white border border-[#D0C4B6] rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-[#88A5C3]" />
            <h2 className="text-sm font-semibold text-[#1A2433]">
              Transaction History &amp; Corridor Ledger
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-[#525E6D]">
              {filtered.length} records · {formatInr(filteredVolume)}
            </span>
            <button
              type="button"
              onClick={exportCsv}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-xs font-medium text-[#1A2433] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-[#88A5C3]" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-1">
            <Search className="h-3.5 w-3.5 text-[#525E6D] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Transaction ID, merchant..."
              className="w-full rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/25 pl-8 pr-2.5 py-1.5 text-xs focus:outline-none focus:bg-white focus:border-[#88A5C3]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | PaymentStatus)}
            aria-label="Filter by status"
            className="rounded-md border border-[#D0C4B6] bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#88A5C3]"
          >
            <option value="all">All Statuses</option>
            <option value="success">200 OK (Settled)</option>
            <option value="variance">200 VARIANCE</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed (5xx)</option>
          </select>

          <select
            value={corridorFilter}
            onChange={(e) => setCorridorFilter(e.target.value as "all" | Corridor)}
            aria-label="Filter by payment corridor"
            className="rounded-md border border-[#D0C4B6] bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#88A5C3]"
          >
            <option value="all">All Corridors</option>
            {CORRIDOR_OPTIONS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value as "all" | MerchantTier)}
            aria-label="Filter by merchant tier"
            className="rounded-md border border-[#D0C4B6] bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#88A5C3]"
          >
            <option value="all">All Merchant Tiers</option>
            <option value="enterprise">Enterprise</option>
            <option value="smb">SMB</option>
            <option value="retail">Retail</option>
          </select>

          <div className="flex gap-2">
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as "all" | "live" | "demo")}
              aria-label="Filter by data source"
              className="flex-1 rounded-md border border-[#D0C4B6] bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#88A5C3]"
            >
              <option value="all">Live + Demo</option>
              <option value="live">Live API Only</option>
              <option value="demo">Demo Baseline</option>
            </select>

            <button
              type="button"
              onClick={resetAll}
              title="Reset all filters"
              className="px-2.5 rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/40 hover:bg-[#F0E4D2] text-[#1A2433]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Transactions Table */}
      <section className="bg-white border border-[#D0C4B6] rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<ArrowLeftRight className="h-5 w-5" />}
              title="No transactions match current filters"
              description="Clear search or corridor/tier filters, or trigger a live authorization in Payments."
              action={
                <button
                  type="button"
                  onClick={resetAll}
                  className="px-3.5 py-1.5 rounded-md bg-[#88A5C3] text-white text-xs font-medium hover:bg-[#7191B2]"
                >
                  Clear All Filters
                </button>
              }
            />
          </div>
        ) : (
          <TransactionTable
            rows={filtered}
            compact={compactTables}
            showTier
            showSettled={false}
            onSelectRow={onSelectTx}
          />
        )}
      </section>
    </div>
  );
}
