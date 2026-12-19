import { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  Info,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { CORRIDOR_OPTIONS, formatInr } from "../services/api";
import {
  buildTransactionsCsv,
  filterTransactions,
  sortTransactions,
} from "../services/transactionUtils";
import {
  Corridor,
  DateRangePreset,
  MerchantTier,
  PaymentStatus,
  SortDirection,
  SortField,
  TransactionRecord,
} from "../types/kuberpay";
import { TransactionTable } from "../components/tables/TransactionTable";
import { DateRangeFilter } from "../components/ui/DateRangeFilter";
import { Dropdown, DropdownOption } from "../components/ui/Dropdown";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";

interface TransactionsProps {
  transactions: TransactionRecord[];
  backendSynced?: boolean;
  compactTables: boolean;
  globalSearch: string;
  onSelectTx: (tx: TransactionRecord) => void;
  onExportToast?: (count: number) => void;
}

const STATUS_OPTIONS: Array<DropdownOption<"all" | PaymentStatus>> = [
  { value: "all", label: "All Results" },
  { value: "success", label: "Paid OK" },
  { value: "variance", label: "Amount Mismatch" },
  { value: "pending", label: "Waiting" },
  { value: "failed", label: "Failed" },
];

const CORRIDOR_FILTER_OPTIONS: Array<DropdownOption<"all" | Corridor>> = [
  { value: "all", label: "All Payment Methods" },
  ...CORRIDOR_OPTIONS.map((c) => ({ value: c.id as "all" | Corridor, label: c.label })),
];

const TIER_OPTIONS: Array<DropdownOption<"all" | MerchantTier>> = [
  { value: "all", label: "All Shop Sizes" },
  { value: "enterprise", label: "Large Company" },
  { value: "smb", label: "Growing Business" },
  { value: "retail", label: "Small Shop" },
];

const SOURCE_OPTIONS: Array<DropdownOption<"all" | "live" | "demo">> = [
  { value: "all", label: "Live + Demo" },
  { value: "live", label: "Live Only" },
  { value: "demo", label: "Demo Examples" },
];

const PAGE_SIZE_OPTIONS: Array<DropdownOption<string>> = [
  { value: "10", label: "10 / page" },
  { value: "25", label: "25 / page" },
  { value: "50", label: "50 / page" },
];

export function Transactions({
  transactions,
  backendSynced = false,
  compactTables,
  globalSearch,
  onSelectTx,
  onExportToast,
}: TransactionsProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | PaymentStatus>("all");
  const [merchantFilter, setMerchantFilter] = useState<string>("all");
  const [corridorFilter, setCorridorFilter] = useState<"all" | Corridor>("all");
  const [tierFilter, setTierFilter] = useState<"all" | MerchantTier>("all");
  const [sourceFilter, setSourceFilter] = useState<"all" | "live" | "demo">("all");
  const [datePreset, setDatePreset] = useState<DateRangePreset>("all");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");

  const [sortField, setSortField] = useState<SortField>("timestamp");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const merchantOptions = useMemo<Array<DropdownOption<string>>>(() => {
    const unique = Array.from(new Set(transactions.map((t) => t.merchant))).sort();
    return [{ value: "all", label: "All Shops" }, ...unique.map((m) => ({ value: m, label: m }))];
  }, [transactions]);

  const filteredAndSorted = useMemo(() => {
    const filtered = filterTransactions(transactions, {
      query: query || globalSearch,
      status: statusFilter,
      merchant: merchantFilter,
      corridor: corridorFilter,
      tier: tierFilter,
      source: sourceFilter,
      datePreset,
      fromDate,
      toDate,
    });
    return sortTransactions(filtered, sortField, sortDirection);
  }, [
    corridorFilter,
    datePreset,
    fromDate,
    globalSearch,
    merchantFilter,
    query,
    sortDirection,
    sortField,
    sourceFilter,
    statusFilter,
    tierFilter,
    toDate,
    transactions,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredAndSorted.slice(start, start + pageSize);
  }, [filteredAndSorted, pageSize, safePage]);

  const filteredVolume = filteredAndSorted.reduce((acc, t) => acc + t.charged_inr, 0);

  const handleSortChange = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("desc");
    }
    setPage(1);
  };

  const exportCsv = () => {
    const csv = buildTransactionsCsv(filteredAndSorted);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `kuberpay-transactions-${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    onExportToast?.(filteredAndSorted.length);
  };

  const resetAll = () => {
    setQuery("");
    setStatusFilter("all");
    setMerchantFilter("all");
    setCorridorFilter("all");
    setTierFilter("all");
    setSourceFilter("all");
    setDatePreset("all");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  const activeFilterChips: Array<{ label: string; clear: () => void }> = [];
  if (statusFilter !== "all") {
    activeFilterChips.push({
      label: `Status: ${statusFilter}`,
      clear: () => {
        setStatusFilter("all");
        setPage(1);
      },
    });
  }
  if (merchantFilter !== "all") {
    activeFilterChips.push({
      label: `Merchant: ${merchantFilter}`,
      clear: () => {
        setMerchantFilter("all");
        setPage(1);
      },
    });
  }
  if (corridorFilter !== "all") {
    activeFilterChips.push({
      label: `Corridor: ${corridorFilter}`,
      clear: () => {
        setCorridorFilter("all");
        setPage(1);
      },
    });
  }
  if (tierFilter !== "all") {
    activeFilterChips.push({
      label: `Tier: ${tierFilter}`,
      clear: () => {
        setTierFilter("all");
        setPage(1);
      },
    });
  }
  if (sourceFilter !== "all") {
    activeFilterChips.push({
      label: `Source: ${sourceFilter}`,
      clear: () => {
        setSourceFilter("all");
        setPage(1);
      },
    });
  }
  if (datePreset !== "all") {
    activeFilterChips.push({
      label: `Window: ${datePreset}`,
      clear: () => {
        setDatePreset("all");
        setPage(1);
      },
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="All Payments"
        subtitle="Search, filter, and download all live payments from this session plus sample examples."
        metaText={`${filteredAndSorted.length} shown · ${formatInr(filteredVolume)}`}
        actions={
          <button
            type="button"
            onClick={exportCsv}
            disabled={filteredAndSorted.length === 0}
            className="kp-press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-xs font-medium text-[#1A2433] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 text-[#88A5C3]" />
            Download CSV
          </button>
        }
      />

      {/* Honest Backend Capability Notice */}
      <div className="kp-card px-4 py-2.5 flex items-start gap-2.5 text-xs text-[#525E6D] bg-white">
        <Info className="h-4 w-4 text-[#88A5C3] shrink-0 mt-0.5" />
        <span>
          <strong className="text-[#1A2433]">
            {backendSynced ? "Live Server History Connected:" : "How History Works:"}
          </strong>{" "}
          {backendSynced
            ? "Synced with GET /api/transactions from payment-gateway and ledger-service (holds up to 500 recent attempts in server memory; resets on container restart)."
            : "Backend servers are offline right now, so only sample Demo rows or browser session payments are visible."}
        </span>
      </div>

      {/* Advanced Filter Toolbar */}
      <section className="kp-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#1A2433]">
            <Filter className="h-3.5 w-3.5 text-[#88A5C3]" />
            Search &amp; Filters
          </div>
          <DateRangeFilter
            preset={datePreset}
            onPresetChange={(p) => {
              setDatePreset(p);
              setPage(1);
            }}
            fromDate={fromDate}
            toDate={toDate}
            onFromDateChange={(v) => {
              setFromDate(v);
              setPage(1);
            }}
            onToDateChange={(v) => {
              setToDate(v);
              setPage(1);
            }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[#525E6D] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search ID, shop, or user..."
              className="w-full rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/25 pl-8 pr-2.5 py-1.5 text-xs focus:outline-none focus:bg-white focus:border-[#88A5C3]"
            />
          </div>

          <Dropdown
            value={statusFilter}
            options={STATUS_OPTIONS}
            onChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
            ariaLabel="Filter by status"
          />

          <Dropdown
            value={merchantFilter}
            options={merchantOptions}
            onChange={(v) => {
              setMerchantFilter(v);
              setPage(1);
            }}
            ariaLabel="Filter by merchant"
          />

          <Dropdown
            value={corridorFilter}
            options={CORRIDOR_FILTER_OPTIONS}
            onChange={(v) => {
              setCorridorFilter(v);
              setPage(1);
            }}
            ariaLabel="Filter by payment corridor"
          />

          <Dropdown
            value={tierFilter}
            options={TIER_OPTIONS}
            onChange={(v) => {
              setTierFilter(v);
              setPage(1);
            }}
            ariaLabel="Filter by merchant tier"
          />

          <div className="flex gap-2">
            <Dropdown
              value={sourceFilter}
              options={SOURCE_OPTIONS}
              onChange={(v) => {
                setSourceFilter(v);
                setPage(1);
              }}
              ariaLabel="Filter by source"
              className="flex-1"
            />
            <button
              type="button"
              onClick={resetAll}
              title="Reset all filters"
              className="kp-press px-2.5 rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/40 hover:bg-[#F0E4D2] text-[#1A2433]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {activeFilterChips.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {activeFilterChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={chip.clear}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#AACDDC]/30 border border-[#88A5C3]/45 text-[11px] font-medium text-[#1C2E40] hover:bg-[#AACDDC]/50"
              >
                {chip.label}
                <X className="h-3 w-3" />
              </button>
            ))}
          </div>
        ) : null}
      </section>

      {/* Transactions Table + Pagination */}
      <section className="kp-card overflow-hidden">
        {pageRows.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<ArrowLeftRight className="h-5 w-5" />}
              title="No payments match your filters"
              description="Try clearing the search box or filters, or send a real test payment on the Make Payment page."
              action={
                <button
                  type="button"
                  onClick={resetAll}
                  className="kp-press px-3.5 py-1.5 rounded-md bg-[#88A5C3] text-white text-xs font-medium hover:bg-[#7191B2]"
                >
                  Clear All Filters
                </button>
              }
            />
          </div>
        ) : (
          <>
            <TransactionTable
              rows={pageRows}
              compact={compactTables}
              showTier
              showSettled={false}
              sortField={sortField}
              sortDirection={sortDirection}
              onSortChange={handleSortChange}
              onSelectRow={onSelectTx}
            />

            <div className="px-4 py-3 border-t border-[#D0C4B6] bg-[#F0E4D2]/25 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="text-[#525E6D] font-mono">
                Showing {(safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, filteredAndSorted.length)} of{" "}
                {filteredAndSorted.length}
              </div>

              <div className="flex items-center gap-2">
                <Dropdown
                  value={String(pageSize)}
                  options={PAGE_SIZE_OPTIONS}
                  onChange={(val) => {
                    setPageSize(Number(val));
                    setPage(1);
                  }}
                  ariaLabel="Rows per page"
                  className="w-28"
                />
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                  className="kp-press p-1.5 rounded border border-[#D0C4B6] bg-white hover:border-[#88A5C3] disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="font-mono text-[#1A2433] px-1">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Next page"
                  className="kp-press p-1.5 rounded border border-[#D0C4B6] bg-white hover:border-[#88A5C3] disabled:opacity-40"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
