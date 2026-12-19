import { FormEvent, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Layers,
  Lock,
  Search,
  Shuffle,
  XCircle,
} from "lucide-react";
import {
  CORRIDOR_OPTIONS,
  formatInr,
  MERCHANT_BY_TIER,
  validatePayPayload,
} from "../services/api";
import { INVOICE_ITEMS } from "../services/demoData";
import {
  Corridor,
  MerchantTier,
  PayPayload,
  PaymentStatus,
  TransactionRecord,
} from "../types/kuberpay";
import { TransactionTable } from "../components/tables/TransactionTable";
import { Dropdown, DropdownOption } from "../components/ui/Dropdown";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadingSkeleton } from "../components/ui/LoadingSkeleton";
import { PageHeader } from "../components/ui/PageHeader";
import { StatusBadge } from "../components/ui/StatusBadge";

interface PaymentsProps {
  transactions: TransactionRecord[];
  defaultCorridor: Corridor;
  defaultTier: MerchantTier;
  compactTables: boolean;
  globalSearch: string;
  submitting: boolean;
  batchRunning: boolean;
  onSubmitPayment: (
    payload: PayPayload,
    merchantOverride?: string
  ) => Promise<TransactionRecord | null>;
  onRunBatch: (payload: PayPayload) => Promise<TransactionRecord[]>;
  onSelectTx: (tx: TransactionRecord) => void;
  onCopySuccess?: (txId: string) => void;
}

const ALL_MERCHANTS = Array.from(
  new Set([
    ...MERCHANT_BY_TIER.enterprise,
    ...MERCHANT_BY_TIER.smb,
    ...MERCHANT_BY_TIER.retail,
  ])
);

const QUICK_AMOUNTS = [499, 2450, 14500, 24000];

const STATUS_OPTIONS: Array<DropdownOption<"all" | PaymentStatus>> = [
  { value: "all", label: "All Results" },
  { value: "success", label: "Paid OK" },
  { value: "variance", label: "Amount Mismatch" },
  { value: "pending", label: "Waiting" },
  { value: "failed", label: "Failed" },
];

const METHOD_OPTIONS: Array<DropdownOption<"all" | Corridor>> = [
  { value: "all", label: "All Payment Methods" },
  ...CORRIDOR_OPTIONS.map((c) => ({ value: c.id as "all" | Corridor, label: c.label })),
];

const TIER_OPTIONS: Array<DropdownOption<MerchantTier>> = [
  { value: "retail", label: "Small Shop" },
  { value: "enterprise", label: "Large Company" },
  { value: "smb", label: "Growing Business" },
];

export function Payments({
  transactions,
  defaultCorridor,
  defaultTier,
  compactTables,
  globalSearch,
  submitting,
  batchRunning,
  onSubmitPayment,
  onRunBatch,
  onSelectTx,
  onCopySuccess,
}: PaymentsProps) {
  const [selectedSku, setSelectedSku] = useState<string>(INVOICE_ITEMS[0].sku);
  const [selectedMerchant, setSelectedMerchant] = useState<string>(INVOICE_ITEMS[0].merchant);
  const [form, setForm] = useState<PayPayload>({
    user_id: "usr_10420",
    amount_inr: INVOICE_ITEMS[0].amount_inr,
    corridor: defaultCorridor || INVOICE_ITEMS[0].corridor,
    merchant_tier: defaultTier || INVOICE_ITEMS[0].merchant_tier,
    customer_email: "aarav.mehta@example.in",
    card_last4: "4242",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<TransactionRecord | null>(null);
  const [batchResults, setBatchResults] = useState<TransactionRecord[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [localSearch, setLocalSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | PaymentStatus>("all");
  const [methodFilter, setMethodFilter] = useState<"all" | Corridor>("all");

  const selectInvoice = (sku: string) => {
    const item = INVOICE_ITEMS.find((entry) => entry.sku === sku);
    if (!item) return;
    setSelectedSku(item.sku);
    setSelectedMerchant(item.merchant);
    setForm((prev) => ({
      ...prev,
      amount_inr: item.amount_inr,
      corridor: item.corridor,
      merchant_tier: item.merchant_tier,
    }));
  };

  const handleAuthorize = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || batchRunning) return;
    setFormError(null);

    const normalized: PayPayload = {
      ...form,
      user_id: form.user_id.trim(),
      customer_email: form.customer_email.trim(),
      card_last4: form.card_last4.trim(),
    };
    const err = validatePayPayload(normalized);
    if (err) {
      setFormError(err);
      return;
    }

    const rec = await onSubmitPayment(normalized, selectedMerchant);
    if (rec) {
      setBatchResults([]);
      setLatestResult(rec);
    }
  };

  const handleBatch = async () => {
    if (submitting || batchRunning) return;
    setFormError(null);

    const normalized: PayPayload = {
      ...form,
      user_id: form.user_id.trim() || "usr_10420",
      customer_email: form.customer_email.trim() || "user@example.in",
      card_last4: form.card_last4.trim() || "4242",
    };
    const err = validatePayPayload(normalized);
    if (err) {
      setFormError(err);
      return;
    }

    const results = await onRunBatch(normalized);
    if (results.length > 0) {
      setBatchResults(results);
      setLatestResult(results[0]);
    }
  };

  const copyReceiptId = async (txId: string) => {
    try {
      await navigator.clipboard.writeText(txId);
      setCopiedId(txId);
      onCopySuccess?.(txId);
      window.setTimeout(() => setCopiedId((c) => (c === txId ? null : c)), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const filteredRecords = useMemo(() => {
    const q = (localSearch || globalSearch).trim().toLowerCase();
    return transactions.filter((tx) => {
      if (statusFilter !== "all" && tx.paymentStatus !== statusFilter) return false;
      if (methodFilter !== "all" && tx.corridor !== methodFilter) return false;
      if (!q) return true;
      return (
        tx.txId.toLowerCase().includes(q) ||
        tx.merchant.toLowerCase().includes(q) ||
        tx.user_id.toLowerCase().includes(q) ||
        tx.corridor.toLowerCase().includes(q)
      );
    });
  }, [globalSearch, localSearch, methodFilter, statusFilter, transactions]);

  const merchantOptions: Array<DropdownOption<string>> = ALL_MERCHANTS.map((m) => ({
    value: m,
    label: m,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Make a Payment"
        subtitle="Send a real payment right now, test 5 payments at once, and see the live receipt."
        badge={{ tone: "primary", text: "LIVE CHECKOUT", dot: true }}
      />

      {/* Top Workspace: Live Checkout + Instant Clearing Receipt */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 kp-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#88A5C3]" />
              <h3 className="text-sm font-semibold text-[#1A2433]">
                Pay a Shop
              </h3>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#525E6D]">
              <Lock className="h-3 w-3" /> Safe local connection
            </span>
          </div>

          <form onSubmit={(e) => void handleAuthorize(e)} className="p-5 space-y-5">
            {/* Invoice Presets */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-[#1A2433]">
                  1. Pick a Sample Bill
                </label>
                <span className="text-[11px] text-[#525E6D]">Fills in amount &amp; shop details</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {INVOICE_ITEMS.map((item) => {
                  const active = selectedSku === item.sku;
                  return (
                    <button
                      key={item.sku}
                      type="button"
                      onClick={() => selectInvoice(item.sku)}
                      className={`kp-press text-left p-3 rounded-md border transition ${
                        active
                          ? "border-[#88A5C3] bg-[#AACDDC]/25 ring-1 ring-[#88A5C3]/40"
                          : "border-[#D0C4B6] bg-white hover:border-[#88A5C3]"
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono text-[#525E6D]">{item.sku}</span>
                        <span className="font-mono font-semibold text-[#1A2433] tabular-nums">
                          {formatInr(item.amount_inr)}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-[#1A2433] mt-1">
                        {item.merchant}
                      </div>
                      <div className="text-[11px] text-[#525E6D]">{item.title}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Payment Method Tiles */}
            <div>
              <label className="block text-xs font-semibold text-[#1A2433] mb-2">
                2. Choose How to Pay
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CORRIDOR_OPTIONS.map((opt) => {
                  const active = form.corridor === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, corridor: opt.id }))}
                      className={`kp-press p-2.5 rounded-md border text-left transition ${
                        active
                          ? "border-[#88A5C3] bg-[#AACDDC]/30 text-[#1A2433] ring-1 ring-[#88A5C3]/35"
                          : "border-[#D0C4B6] bg-[#F0E4D2]/25 text-[#525E6D] hover:bg-white hover:border-[#88A5C3]"
                      }`}
                    >
                      <div className="text-xs font-semibold text-[#1A2433]">{opt.label}</div>
                      <div className="text-[11px] text-[#525E6D]">{opt.hint}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Merchant, Amount & Customer Details */}
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#525E6D] mb-1">
                    Shop Name
                  </label>
                  <Dropdown
                    size="md"
                    value={selectedMerchant}
                    options={merchantOptions}
                    onChange={setSelectedMerchant}
                    ariaLabel="Select shop"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="pay-amount" className="text-xs font-medium text-[#525E6D]">
                      Amount (INR)
                    </label>
                    <span className="text-[11px] font-mono text-[#1A2433]">
                      {formatInr(Number.isFinite(form.amount_inr) ? form.amount_inr : 0)}
                    </span>
                  </div>
                  <input
                    id="pay-amount"
                    type="number"
                    min="1"
                    step="0.01"
                    value={form.amount_inr}
                    onChange={(e) => setForm((p) => ({ ...p, amount_inr: Number(e.target.value) }))}
                    className="w-full rounded-md border border-[#D0C4B6] px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#88A5C3]"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {QUICK_AMOUNTS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, amount_inr: amt }))}
                        className={`kp-press px-2 py-0.5 rounded text-[10px] font-mono border ${
                          form.amount_inr === amt
                            ? "bg-[#AACDDC]/35 border-[#88A5C3] text-[#1A2433] font-semibold"
                            : "bg-[#F0E4D2]/35 border-[#D0C4B6] text-[#525E6D] hover:text-[#1A2433]"
                        }`}
                      >
                        ₹{amt.toLocaleString("en-IN")}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="pay-user" className="block text-xs font-medium text-[#525E6D] mb-1">
                    Customer ID
                  </label>
                  <div className="flex">
                    <input
                      id="pay-user"
                      type="text"
                      value={form.user_id}
                      onChange={(e) => setForm((p) => ({ ...p, user_id: e.target.value }))}
                      className="w-full rounded-l-md border border-[#D0C4B6] px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#88A5C3]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          user_id: `usr_${Math.floor(10000 + Math.random() * 89999)}`,
                        }))
                      }
                      title="Randomize account ID"
                      className="kp-press px-3 rounded-r-md border border-l-0 border-[#D0C4B6] bg-[#F0E4D2]/40 text-[#525E6D] hover:text-[#1A2433]"
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="pay-email" className="block text-xs font-medium text-[#525E6D] mb-1">
                    Customer Email
                  </label>
                  <input
                    id="pay-email"
                    type="email"
                    value={form.customer_email}
                    onChange={(e) => setForm((p) => ({ ...p, customer_email: e.target.value }))}
                    className="w-full rounded-md border border-[#D0C4B6] px-3 py-2 text-sm focus:outline-none focus:border-[#88A5C3]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#525E6D] mb-1">
                    Business Size
                  </label>
                  <Dropdown
                    size="md"
                    value={form.merchant_tier}
                    options={TIER_OPTIONS}
                    onChange={(next) => setForm((p) => ({ ...p, merchant_tier: next }))}
                    ariaLabel="Business size"
                  />
                </div>

                <div>
                  <label htmlFor="pay-last4" className="block text-xs font-medium text-[#525E6D] mb-1">
                    Last 4 Card Digits
                  </label>
                  <input
                    id="pay-last4"
                    type="text"
                    maxLength={4}
                    value={form.card_last4}
                    onChange={(e) => setForm((p) => ({ ...p, card_last4: e.target.value }))}
                    className="w-full rounded-md border border-[#D0C4B6] px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#88A5C3]"
                  />
                </div>
              </div>
            </div>

            {formError ? (
              <div className="animate-kp-fade rounded-md border border-[#C65B55]/45 bg-[#C65B55]/10 px-3.5 py-2.5 text-xs text-[#B04540] flex items-center gap-2">
                <XCircle className="h-4 w-4 shrink-0" />
                {formError}
              </div>
            ) : null}

            <div className="pt-3 border-t border-[#D0C4B6]/70 flex flex-wrap items-center justify-between gap-3">
              <button
                type="submit"
                disabled={submitting || batchRunning}
                className="kp-press inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#88A5C3] hover:bg-[#7191B2] text-white text-sm font-medium disabled:opacity-50"
              >
                <span>
                  {submitting
                    ? "Sending Payment..."
                    : `Pay Now ${formatInr(
                        Number.isFinite(form.amount_inr) ? form.amount_inr : 0
                      )}`}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => void handleBatch()}
                disabled={submitting || batchRunning}
                className="kp-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/45 hover:bg-[#F0E4D2] text-xs font-medium text-[#1A2433] disabled:opacity-50"
              >
                <Layers className="h-3.5 w-3.5 text-[#88A5C3]" />
                {batchRunning ? "Sending 5 Payments..." : "Send 5 Test Payments"}
              </button>
            </div>
          </form>
        </section>

        {/* Right: Latest Execution Receipt & Batch Breakdown */}
        <section className="lg:col-span-5 kp-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#1A2433]">
              {batchResults.length > 0 ? "5 Payment Results" : "Payment Receipt"}
            </h3>
            {latestResult ? (
              <StatusBadge
                tone={
                  latestResult.paymentStatus === "success"
                    ? "success"
                    : latestResult.paymentStatus === "variance"
                      ? "warning"
                      : "error"
                }
                mono
              >
                HTTP {latestResult.statusCode || "ERR"} · {latestResult.durationMs} ms
              </StatusBadge>
            ) : null}
          </div>

          <div className="p-5">
            {submitting || batchRunning ? (
              <LoadingSkeleton />
            ) : batchResults.length > 0 ? (
              <div className="space-y-3 animate-kp-fade">
                <div className="flex items-center justify-between text-xs text-[#525E6D]">
                  <span>
                    {batchResults.filter((r) => r.paymentStatus !== "failed").length}/
                    {batchResults.length} succeeded
                  </span>
                  <span>Click any payment to see details</span>
                </div>
                <div className="rounded-md border border-[#D0C4B6] divide-y divide-[#D0C4B6]/60">
                  {batchResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectTx(item)}
                      className="w-full px-3 py-2.5 text-left hover:bg-[#AACDDC]/15 flex items-center justify-between gap-2 text-xs transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-medium text-[#1A2433] truncate">
                          {item.txId}
                        </div>
                        <div className="text-[11px] font-mono text-[#525E6D]">
                          {item.corridor} · {item.durationMs} ms
                        </div>
                      </div>
                      <StatusBadge
                        tone={
                          item.paymentStatus === "success"
                            ? "success"
                            : item.paymentStatus === "variance"
                              ? "warning"
                              : "error"
                        }
                        mono
                      >
                        {item.statusCode || "ERR"}
                      </StatusBadge>
                    </button>
                  ))}
                </div>
              </div>
            ) : !latestResult ? (
              <EmptyState
                icon={<CreditCard className="h-5 w-5" />}
                title="Ready for Your First Payment"
                description="Pick a bill on the left and click Pay Now to test the full flow: Payment App → Fraud Check → Bank Ledger."
              />
            ) : latestResult.errorDetail ? (
              <div className="space-y-3 animate-kp-fade">
                <div className="rounded-md border border-[#C65B55]/40 bg-[#C65B55]/10 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#B04540]">
                    <XCircle className="h-4 w-4" />
                    Payment Failed (Code {latestResult.statusCode || "ERR"})
                  </div>
                  <p className="text-xs font-mono text-[#1A2433]">{latestResult.errorDetail}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectTx(latestResult)}
                  className="text-xs font-medium text-[#1C2E40] hover:underline"
                >
                  See what happened →
                </button>
              </div>
            ) : (
              <div className="space-y-4 animate-kp-fade">
                <div className="rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/30 p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] uppercase tracking-wider text-[#525E6D]">
                      Payment ID
                    </div>
                    <div className="font-mono text-sm font-semibold text-[#1A2433] truncate mt-0.5">
                      {latestResult.txId}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyReceiptId(latestResult.txId)}
                    className="kp-press inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#D0C4B6] bg-white text-xs text-[#1A2433] hover:border-[#88A5C3]"
                  >
                    {copiedId === latestResult.txId ? (
                      <>
                        <Check className="h-3 w-3 text-[#27845D]" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3 text-[#525E6D]" /> Copy
                      </>
                    )}
                  </button>
                </div>

                <div className="rounded-md border border-[#D0C4B6] divide-y divide-[#D0C4B6]/60 text-sm">
                  <div className="px-3.5 py-2 flex justify-between">
                    <span className="text-[#525E6D]">Shop</span>
                    <span className="font-medium text-[#1A2433]">{latestResult.merchant}</span>
                  </div>
                  <div className="px-3.5 py-2 flex justify-between">
                    <span className="text-[#525E6D]">Paid by Customer</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatInr(latestResult.charged_inr)}
                    </span>
                  </div>
                  <div className="px-3.5 py-2 flex justify-between">
                    <span className="text-[#525E6D]">Saved in Ledger</span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        latestResult.paymentStatus === "variance"
                          ? "text-[#C58B3C]"
                          : "text-[#27845D]"
                      }`}
                    >
                      {latestResult.settled_inr !== null
                        ? formatInr(latestResult.settled_inr)
                        : "—"}
                    </span>
                  </div>
                </div>

                {latestResult.paymentStatus === "variance" ? (
                  <div className="rounded-md border border-[#C58B3C]/45 bg-[#C58B3C]/10 p-3 flex items-start gap-2 text-xs text-[#1A2433]">
                    <AlertTriangle className="h-4 w-4 text-[#C58B3C] shrink-0 mt-0.5" />
                    <span>
                      Hidden amount mismatch! Payment said Success, but the saved amount differs.
                      Check <code className="font-mono">{latestResult.txId}</code> in Money Check.
                    </span>
                  </div>
                ) : (
                  <div className="rounded-md border border-[#27845D]/30 bg-[#27845D]/10 p-3 flex items-center gap-2 text-xs text-[#27845D]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    Amounts match! Paid amount equals what was saved in the ledger.
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onSelectTx(latestResult)}
                  className="kp-press w-full py-2 rounded-md border border-[#D0C4B6] hover:border-[#88A5C3] text-xs font-medium text-[#1A2433]"
                >
                  See Full Payment Details
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Payment Records Table */}
      <section className="kp-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D0C4B6] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#1A2433]">
              Recent Payments ({filteredRecords.length})
            </h3>
            <p className="text-xs text-[#525E6D]">
              Click any payment to see its full breakdown and fraud score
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
                className="rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/25 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:bg-white focus:border-[#88A5C3]"
              />
            </div>

            <Dropdown
              value={statusFilter}
              options={STATUS_OPTIONS}
              onChange={setStatusFilter}
              ariaLabel="Filter by payment status"
              className="min-w-[148px]"
            />

            <Dropdown
              value={methodFilter}
              options={METHOD_OPTIONS}
              onChange={setMethodFilter}
              ariaLabel="Filter by payment corridor"
              className="min-w-[140px]"
            />
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title="No payments found"
              description="Clear the search box or filters above to see your payments."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setLocalSearch("");
                    setStatusFilter("all");
                    setMethodFilter("all");
                  }}
                  className="kp-press px-3 py-1.5 rounded-md border border-[#D0C4B6] text-xs font-medium hover:border-[#88A5C3]"
                >
                  Reset Filters
                </button>
              }
            />
          </div>
        ) : (
          <TransactionTable
            rows={filteredRecords}
            compact={compactTables}
            showSettled
            onSelectRow={onSelectTx}
          />
        )}
      </section>
    </div>
  );
}
