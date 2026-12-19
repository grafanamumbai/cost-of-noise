import {
  Activity,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  IndianRupee,
  RefreshCw,
  Server,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { formatInr } from "../services/api";
import {
  ActivityEvent,
  PageKey,
  ServiceStatus,
  TransactionRecord,
  VolumePoint,
} from "../types/kuberpay";
import { DistributionChart } from "../components/charts/DistributionChart";
import { PaymentVolumeChart } from "../components/charts/PaymentVolumeChart";
import { TransactionTable } from "../components/tables/TransactionTable";
import { EmptyState } from "../components/ui/EmptyState";
import { MetricCard } from "../components/ui/MetricCard";
import { StatusBadge } from "../components/ui/StatusBadge";

interface OverviewProps {
  transactions: TransactionRecord[];
  liveCount: number;
  services: ServiceStatus[];
  healthLoading: boolean;
  onRefreshHealth: () => void;
  volumeSeries: VolumePoint[];
  activities: ActivityEvent[];
  showDemoBaseline: boolean;
  onSelectTx: (tx: TransactionRecord) => void;
  onNavigate: (page: PageKey) => void;
}

export function Overview({
  transactions,
  liveCount,
  services,
  healthLoading,
  onRefreshHealth,
  volumeSeries,
  activities,
  showDemoBaseline,
  onSelectTx,
  onNavigate,
}: OverviewProps) {
  const totalVolume = transactions.reduce((sum, tx) => sum + tx.charged_inr, 0);
  const totalTx = transactions.length;
  const successTx = transactions.filter(
    (tx) => tx.paymentStatus === "success" || tx.paymentStatus === "variance"
  ).length;
  const failedTx = transactions.filter((tx) => tx.paymentStatus === "failed").length;
  const varianceTx = transactions.filter((tx) => tx.paymentStatus === "variance").length;
  const successRate = totalTx > 0 ? ((successTx / totalTx) * 100).toFixed(1) : "0.0";

  const recentTx = transactions.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Honest Data Provenance Strip */}
      <div className="bg-white border border-[#D0C4B6] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs">
          <StatusBadge tone={liveCount > 0 ? "success" : "primary"} dot>
            {liveCount > 0 ? `${liveCount} Live Session Tx` : "Awaiting Live Tx"}
          </StatusBadge>
          <span className="text-[#525E6D]">
            {showDemoBaseline
              ? "Displaying live POST /api/pay executions merged with clearly tagged DEMO baseline records."
              : "Showing live session transactions only (demo baseline hidden in Settings)."}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate("payments")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#88A5C3] hover:bg-[#7191B2] text-white text-xs font-medium transition"
          >
            <CreditCard className="h-3.5 w-3.5" />
            New Live Payment
          </button>
          <button
            type="button"
            onClick={() => onNavigate("observability")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-xs font-medium text-[#1A2433] transition"
          >
            <Activity className="h-3.5 w-3.5 text-[#88A5C3]" />
            Observability
          </button>
        </div>
      </div>

      {/* KPI Row (5 metrics required) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <MetricCard
          label="Total Payment Volume"
          value={formatInr(totalVolume)}
          sublabel={
            varianceTx > 0
              ? `${varianceTx} silent settlement variance(s)`
              : "Authorized INR volume"
          }
          icon={<IndianRupee className="h-4 w-4" />}
          badge={{ tone: "primary", text: "INR" }}
        />
        <MetricCard
          label="Total Transactions"
          value={String(totalTx)}
          sublabel={`${liveCount} live · ${totalTx - liveCount} demo`}
          icon={<Activity className="h-4 w-4" />}
        />
        <MetricCard
          label="Successful Payments"
          value={String(successTx)}
          sublabel="HTTP 200 authorizations"
          icon={<CheckCircle2 className="h-4 w-4 text-[#27845D]" />}
          badge={{ tone: "success", text: "200 OK" }}
        />
        <MetricCard
          label="Failed Payments"
          value={String(failedTx)}
          sublabel="5xx gateway / fraud rejections"
          icon={<XCircle className="h-4 w-4 text-[#C65B55]" />}
          badge={failedTx > 0 ? { tone: "error", text: "Attention" } : undefined}
        />
        <MetricCard
          label="Success Rate"
          value={`${successRate}%`}
          sublabel="Target SLA: ≥ 99.0%"
          icon={<TrendingUp className="h-4 w-4" />}
          badge={{
            tone: Number(successRate) >= 95 ? "success" : "warning",
            text: Number(successRate) >= 95 ? "Healthy" : "Degraded",
          }}
        />
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <PaymentVolumeChart data={volumeSeries} hasLiveData={liveCount > 0} />
        </div>
        <div className="lg:col-span-5">
          <DistributionChart transactions={transactions} />
        </div>
      </section>

      {/* Service Health Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#1A2433]">Microservice Health Mesh</h2>
            <p className="text-xs text-[#525E6D]">
              Live probes against <code className="font-mono">/health/gateway</code>,{" "}
              <code className="font-mono">/health/ledger</code>, and{" "}
              <code className="font-mono">/health/fraud</code>
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshHealth}
            disabled={healthLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-xs font-medium text-[#1A2433] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${healthLoading ? "animate-spin" : ""}`} />
            Refresh Health
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {services.map((svc) => (
            <div
              key={svc.key}
              className="bg-white border border-[#D0C4B6] rounded-lg p-4 flex items-start justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Server className="h-4 w-4 text-[#88A5C3]" />
                  <span className="text-sm font-semibold font-mono text-[#1A2433]">
                    {svc.label}
                  </span>
                  <span className="text-xs font-mono text-[#525E6D]">{svc.port}</span>
                </div>
                <div className="text-xs text-[#525E6D]">
                  {svc.up ? svc.meta ?? "Healthy" : "Unreachable from frontend proxy"}
                </div>
                <div className="text-[11px] font-mono text-[#525E6D]">
                  Last check: {svc.checkedAt}
                  {svc.latencyMs !== null ? ` · ${svc.latencyMs} ms` : ""}
                </div>
              </div>
              <StatusBadge tone={svc.up ? "success" : "error"} dot>
                {svc.up ? "UP" : "DOWN"}
              </StatusBadge>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Transactions + Recent Activity */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 bg-white border border-[#D0C4B6] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#1A2433]">Recent Transactions</h2>
              <p className="text-xs text-[#525E6D]">
                Click any row to inspect double-entry clearing &amp; risk details
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("transactions")}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1C2E40] hover:text-[#88A5C3]"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentTx.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<CreditCard className="h-5 w-5" />}
                title="No transactions recorded yet"
                description="Execute a live payment or enable the demo baseline in Settings to populate recent activity."
                action={
                  <button
                    type="button"
                    onClick={() => onNavigate("payments")}
                    className="px-3.5 py-2 rounded-md bg-[#88A5C3] text-white text-xs font-medium hover:bg-[#7191B2]"
                  >
                    Go to Payments
                  </button>
                }
              />
            </div>
          ) : (
            <TransactionTable rows={recentTx} compact showTier={false} onSelectRow={onSelectTx} />
          )}
        </div>

        <div className="xl:col-span-4 bg-white border border-[#D0C4B6] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6]">
            <h2 className="text-sm font-semibold text-[#1A2433]">Recent Activity</h2>
            <p className="text-xs text-[#525E6D]">Clearing events &amp; fault notifications</p>
          </div>

          {activities.length === 0 ? (
            <div className="p-5 text-xs text-[#525E6D] text-center">No recent activity events.</div>
          ) : (
            <ul className="divide-y divide-[#D0C4B6]/60">
              {activities.slice(0, 6).map((act) => (
                <li key={act.id} className="px-4 py-3 flex items-start gap-3">
                  <span
                    className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${
                      act.severity === "success"
                        ? "bg-[#27845D]"
                        : act.severity === "warning"
                          ? "bg-[#C58B3C]"
                          : act.severity === "error"
                            ? "bg-[#C65B55]"
                            : "bg-[#88A5C3]"
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1A2433] truncate">
                        {act.title}
                      </span>
                      <span className="text-[10px] font-mono text-[#525E6D] shrink-0">
                        {act.timestamp}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#525E6D] mt-0.5 leading-snug break-all">
                      {act.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
