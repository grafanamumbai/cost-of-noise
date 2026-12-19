import { FormEvent, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Layers,
  Lock,
  Search,
  Shuffle,
  XCircle,
} from "lucide-react";
import { CORRIDOR_OPTIONS, formatInr } from "../services/api";
import { INVOICE_ITEMS } from "../services/demoData";
import {
  Corridor,
  MerchantTier,
  PayPayload,
  PaymentStatus,
  TransactionRecord,
} from "../types/kuberpay";
import { TransactionTable } from "../components/tables/TransactionTable";
import { EmptyState } from "../components/ui/EmptyState";

interface PaymentsProps {
  transactions: TransactionRecord[];
  defaultCorridor: Corridor;
  defaultTier: MerchantTier;
  compactTables: boolean;
  globalSearch: string;
  submitting: boolean;
  batchRunning: boolean;
  onSubmitPayment: (payload: PayPayload, merchantOverride?: string) => Promise<TransactionRecord>;
  onRunBatch: (payload: PayPayload) => Promise<TransactionRecord[]>;
  onSelectTx: (tx: TransactionRecord) => void;
}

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
    setFormError(null);
    if (!form.user_id.trim()) {
      setFormError("Customer account ID is required.");
      return;
    }
    if (!Number.isFinite(form.amount_inr) || form.amount_inr <= 0) {
      setFormError("Charge amount must be greater than ₹0.00.");
      return;
    }
    const rec = await onSubmitPayment(
      {
        ...form,
        user_id: form.user_id.trim(),
        customer_email: form.customer_email.trim() || "user@example.in",
        card_last4: form.card_last4.trim() || "4242",
      },
      selectedMerchant
    );
    setLatestResult(rec);
  };

  const handleBatch = async () => {
    setFormError(null);
    if (!Number.isFinite(form.amount_inr) || form.amount_inr <= 0) {
      setFormError("Charge amount must be greater than ₹0.00.");
      return;
    }
    const results = await onRunBatch(form);
    if (results.length > 0) setLatestResult(results[0]);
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

  return (
    <div className="space-y-6">
      {/* Top Workspace: Live Checkout + Instant Clearing Receipt */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-[#D0C4B6] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#88A5C3]" />
              <h2 className="text-sm font-semibold text-[#1A2433]">
                Live Payment Authorization
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#525E6D]">
              <Lock className="h-3 w-3" /> POST /api/pay
            </span>
          </div>

          <form onSubmit={(e) => void handleAuthorize(e)} className="p-5 space-y-5">
            {/* Invoice Presets */}
            <div>
              <label className="block text-xs font-semibold text-[#1A2433] mb-2">
                1. Merchant Invoice Preset
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {INVOICE_ITEMS.map((item) => {
                  const active = selectedSku === item.sku;
                  return (
                    <button
                      key={item.sku}
                      type="button"
                      onClick={() => selectInvoice(item.sku)}
                      className={`text-left p-3 rounded-md border transition ${
                        active
                          ? "border-[#88A5C3] bg-[#AACDDC]/25"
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
                2. Payment Method / Corridor
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CORRIDOR_OPTIONS.map((opt) => {
                  const active = form.corridor === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, corridor: opt.id }))}
                      className={`p-2.5 rounded-md border text-left transition ${
                        active
                          ? "border-[#88A5C3] bg-[#AACDDC]/30 text-[#1A2433]"
                          : "border-[#D0C4B6] bg-[#F0E4D2]/25 text-[#525E6D] hover:bg-white"
                      }`}
                    >
                      <div className="text-xs font-semibold text-[#1A2433]">{opt.label}</div>
                      <div className="text-[11px] text-[#525E6D]">{opt.hint}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Customer & Billing Metadata */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="pay-user" className="block text-xs font-medium text-[#525E6D] mb-1">
                  Account ID
                </label>
                <div className="flex">
                  <input
                    id="pay-user"
                    type="text"
                    value={form.user_id}
                    onChange={(e) => setForm((p) => ({ ...p, user_id: e.target.value }))}
                    className="w-full rounded-l-md border border-[#D0C4B6] px-3 py-1.5 text-sm font-mono focus:outline-none focus:border-[#88A5C3]"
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
                    className="px-2.5 rounded-r-md border border-l-0 border-[#D0C4B6] bg-[#F0E4D2]/40 text-[#525E6D] hover:text-[#1A2433]"
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="pay-amount" className="block text-xs font-medium text-[#525E6D] mb-1">
                  Charge Amount (INR)
                </label>
                <input
                  id="pay-amount"
                  type="number"
                  min="1"
                  step="0.01"
                  value={form.amount_inr}
                  onChange={(e) => setForm((p) => ({ ...p, amount_inr: Number(e.target.value) }))}
                  className="w-full rounded-md border border-[#D0C4B6] px-3 py-1.5 text-sm font-mono tabular-nums focus:outline-none focus:border-[#88A5C3]"
                />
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
                  className="w-full rounded-md border border-[#D0C4B6] px-3 py-1.5 text-sm focus:outline-none focus:border-[#88A5C3]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="pay-tier" className="block text-xs font-medium text-[#525E6D] mb-1">
                    Merchant Tier
                  </label>
                  <select
                    id="pay-tier"
                    value={form.merchant_tier}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, merchant_tier: e.target.value as MerchantTier }))
                    }
                    className="w-full rounded-md border border-[#D0C4B6] bg-white px-2.5 py-1.5 text-sm focus:outline-none focus:border-[#88A5C3]"
                  >
                    <option value="retail">Retail</option>
                    <option value="enterprise">Enterprise</option>
                    <option value="smb">SMB</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="pay-last4" className="block text-xs font-medium text-[#525E6D] mb-1">
                    Card Last 4
                  </label>
                  <input
                    id="pay-last4"
                    type="text"
                    maxLength={4}
                    value={form.card_last4}
                    onChange={(e) => setForm((p) => ({ ...p, card_last4: e.target.value }))}
                    className="w-full rounded-md border border-[#D0C4B6] px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-[#88A5C3]"
                  />
                </div>
              </div>
            </div>

            {formError ? (
              <div className="rounded-md border border-[#C65B55]/40 bg-[#C65B55]/10 px-3 py-2 text-xs text-[#B04540]">
                {formError}
              </div>
            ) : null}

            <div className="pt-3 border-t border-[#D0C4B6]/70 flex flex-wrap items-center justify-between gap-3">
              <button
                type="submit"
                disabled={submitting || batchRunning}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#88A5C3] hover:bg-[#7191B2] text-white text-sm font-medium transition disabled:opacity-50"
              >
                <span>
                  {submitting
                    ? "Authorizing..."
                    : `Authorize & Pay ${formatInr(
                        Number.isFinite(form.amount_inr) ? form.amount_inr : 0
                      )}`}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => void handleBatch()}
                disabled={submitting || batchRunning}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/40 hover:bg-[#F0E4D2] text-xs font-medium text-[#1A2433] transition disabled:opacity-50"
              >
                <Layers className="h-3.5 w-3.5 text-[#88A5C3]" />
                {batchRunning ? "Running 5-Tx Batch..." : "Run 5-Tx Batch"}
              </button>
            </div>
          </form>
        </section>

        {/* Right: Latest Execution Outcome */}
        <section className="lg:col-span-5 bg-white border border-[#D0C4B6] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1A2433]">Clearing Receipt</h2>
            {latestResult ? (
              <span className="font-mono text-xs text-[#525E6D]">
                HTTP {latestResult.statusCode || "ERR"} · {latestResult.durationMs} ms
              </span>
            ) : null}
          </div>

          <div className="p-5">
            {!latestResult ? (
              <EmptyState
                icon={<CreditCard className="h-5 w-5" />}
                title="Ready for Live Authorization"
                description="Submit an invoice on the left to execute a real POST /api/pay call through payment-gateway, fraud-check, and ledger-service."
              />
            ) : latestResult.errorDetail ? (
              <div className="space-y-3">
                <div className="rounded-md border border-[#C65B55]/40 bg-[#C65B55]/10 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#B04540]">
                    <XCircle className="h-4 w-4" />
                    Authorization Declined
                  </div>
                  <p className="text-xs font-mono text-[#1A2433]">{latestResult.errorDetail}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectTx(latestResult)}
                  className="text-xs font-medium text-[#1C2E40] hover:underline"
                >
                  Open full details →
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/30 p-3">
                  <div className="text-[11px] uppercase tracking-wider text-[#525E6D]">
                    Transaction Reference
                  </div>
                  <div className="font-mono text-sm font-semibold text-[#1A2433] mt-0.5">
                    {latestResult.txId}
                  </div>
                </div>

                <div className="rounded-md border border-[#D0C4B6] divide-y divide-[#D0C4B6]/60 text-sm">
                  <div className="px-3.5 py-2 flex justify-between">
                    <span className="text-[#525E6D]">Charged</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatInr(latestResult.charged_inr)}
                    </span>
                  </div>
                  <div className="px-3.5 py-2 flex justify-between">
                    <span className="text-[#525E6D]">Settled</span>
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
                      Silent mismatch detected on HTTP 200. Inspect{" "}
                      <code className="font-mono">{latestResult.txId}</code> in Settlements.
                    </span>
                  </div>
                ) : (
                  <div className="rounded-md border border-[#27845D]/30 bg-[#27845D]/10 p-3 flex items-center gap-2 text-xs text-[#27845D]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    Double-entry ledger balanced with zero discrepancy.
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onSelectTx(latestResult)}
                  className="w-full py-2 rounded-md border border-[#D0C4B6] hover:border-[#88A5C3] text-xs font-medium text-[#1A2433] transition"
                >
                  Inspect Full Record Drawer
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Payment Records Table */}
      <section className="bg-white border border-[#D0C4B6] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D0C4B6] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#1A2433]">
              Payment Records ({filteredRecords.length})
            </h2>
            <p className="text-xs text-[#525E6D]">
              Click any payment row to open the transaction details drawer
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#525E6D] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Filter ref or merchant..."
                className="rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/25 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:bg-white focus:border-[#88A5C3]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "all" | PaymentStatus)}
              aria-label="Filter by payment status"
              className="rounded-md border border-[#D0C4B6] bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#88A5C3]"
            >
              <option value="all">All Statuses</option>
              <option value="success">Settled (200 OK)</option>
              <option value="variance">Variance (200)</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed (5xx)</option>
            </select>

            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as "all" | Corridor)}
              aria-label="Filter by payment method"
              className="rounded-md border border-[#D0C4B6] bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#88A5C3]"
            >
              <option value="all">All Methods</option>
              {CORRIDOR_OPTIONS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title="No matching payment records"
              description="Adjust your search query or clear active status/method filters."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setLocalSearch("");
                    setStatusFilter("all");
                    setMethodFilter("all");
                  }}
                  className="px-3 py-1.5 rounded-md border border-[#D0C4B6] text-xs font-medium hover:border-[#88A5C3]"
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
