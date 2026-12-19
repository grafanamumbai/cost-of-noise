import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Calculator,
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
  AlertItem,
  IncidentItem,
  PageKey,
  ServiceStatus,
  TransactionRecord,
  VolumePoint,
} from "../types/kuberpay";
import { DistributionChart } from "../components/charts/DistributionChart";
import { PaymentVolumeChart } from "../components/charts/PaymentVolumeChart";
import { TransactionTable } from "../components/tables/TransactionTable";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadingSkeleton } from "../components/ui/LoadingSkeleton";
import { MetricCard } from "../components/ui/MetricCard";
import { PageHeader } from "../components/ui/PageHeader";
import { StatusBadge } from "../components/ui/StatusBadge";

interface OverviewProps {
  transactions: TransactionRecord[];
  liveCount: number;
  services: ServiceStatus[];
  healthLoading: boolean;
  lastHealthUpdated: string;
  onRefreshHealth: () => void;
  volumeSeries: VolumePoint[];
  activities: ActivityEvent[];
  alerts: AlertItem[];
  incidents: IncidentItem[];
  showDemoBaseline: boolean;
  onSelectTx: (tx: TransactionRecord) => void;
  onNavigate: (page: PageKey) => void;
}

export function Overview({
  transactions,
  liveCount,
  services,
  healthLoading,
  lastHealthUpdated,
  onRefreshHealth,
  volumeSeries,
  activities,
  alerts,
  incidents,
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
  const successRateNum = totalTx > 0 ? (successTx / totalTx) * 100 : 0;
  const avgTxValue = totalTx > 0 ? totalVolume / totalTx : 0;

  const recentTx = transactions.slice(0, 6);
  const firingAlerts = alerts.filter((a) => a.state === "firing");

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Overview"
        subtitle={
          showDemoBaseline
            ? "Live payments made right now combined with sample demo payments for easy testing."
            : "Showing only live payments made in this browser session (sample demo payments turned off)."
        }
        badge={{
          tone: liveCount > 0 ? "success" : "primary",
          text: liveCount > 0 ? `${liveCount} LIVE PAYMENTS` : "DEMO + LIVE READY",
          dot: true,
        }}
        metaText={`Last checked: ${lastHealthUpdated}`}
        actions={
          <>
            <button
              type="button"
              onClick={onRefreshHealth}
              disabled={healthLoading}
              className="kp-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-xs font-medium text-[#1A2433] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${healthLoading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => onNavigate("payments")}
              className="kp-press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#88A5C3] hover:bg-[#7191B2] text-white text-xs font-medium"
            >
              <CreditCard className="h-3.5 w-3.5" />
              Make a Payment
            </button>
          </>
        }
      />

      {/* Primary KPI Hierarchy: 2 Featured + 4 Operational */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <MetricCard
          featured
          label="Total Money Paid"
          numericValue={totalVolume}
          formatValue={(n) => formatInr(n)}
          sublabel={
            varianceTx > 0
              ? `${totalTx} payments · ${varianceTx} hidden amount mismatch(es) found`
              : `From ${totalTx} payments (${liveCount} live now)`
          }
          tooltip="Total rupees paid by customers across live and sample payments."
          icon={<IndianRupee className="h-4 w-4" />}
          badge={{ tone: "primary", text: "TOTAL INR" }}
        />
        <MetricCard
          featured
          label="Payment Success Rate"
          numericValue={successRateNum}
          formatValue={(n) => `${n.toFixed(1)}%`}
          sublabel={`${successTx} paid · ${failedTx} failed · Avg bill ${formatInr(avgTxValue)}`}
          tooltip="Percent of payments that said 'Success' (even if the saved amount later differed)."
          icon={<TrendingUp className="h-4 w-4" />}
          badge={{
            tone: successRateNum >= 95 ? "success" : "warning",
            text: successRateNum >= 95 ? "Healthy" : "Needs Check",
            dot: true,
          }}
        />
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Successful Payments"
          numericValue={successTx}
          formatValue={(n) => `${Math.round(n)}`}
          sublabel="Completed at payment app"
          icon={<CheckCircle2 className="h-4 w-4 text-[#27845D]" />}
          badge={{ tone: "success", text: "PAID" }}
        />
        <MetricCard
          label="Failed Payments"
          numericValue={failedTx}
          formatValue={(n) => `${Math.round(n)}`}
          sublabel="Server errors or fraud timeouts"
          icon={<XCircle className="h-4 w-4 text-[#C65B55]" />}
          badge={failedTx > 0 ? { tone: "error", text: "FAILED" } : undefined}
        />
        <MetricCard
          label="Average Bill"
          numericValue={avgTxValue}
          formatValue={(n) => formatInr(n)}
          sublabel="Average size per payment"
          tooltip="Total Money Paid divided by Total Payments."
          icon={<Calculator className="h-4 w-4" />}
        />
        <MetricCard
          label="Total Payments"
          numericValue={totalTx}
          formatValue={(n) => `${Math.round(n)}`}
          sublabel={`${liveCount} live · ${Math.max(0, totalTx - liveCount)} demo examples`}
          icon={<Activity className="h-4 w-4" />}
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

      {/* Service Health Overview */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#1A2433]">Backend Services Status</h3>
            <p className="text-xs text-[#525E6D]">
              Live check on our 3 servers: Payment App, Bank Ledger, and Fraud Check
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("observability")}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#1C2E40] hover:text-[#88A5C3]"
          >
            Open System Health <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {healthLoading && services.every((s) => s.checkedAt === "—") ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <LoadingSkeleton />
            <LoadingSkeleton />
            <LoadingSkeleton />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {services.map((svc) => (
              <div
                key={svc.key}
                className="kp-card kp-card-interactive p-4 flex items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Server className="h-4 w-4 text-[#88A5C3] shrink-0" />
                    <span className="text-sm font-semibold font-mono text-[#1A2433] truncate">
                      {svc.label}
                    </span>
                    <span className="text-xs font-mono text-[#525E6D]">{svc.port}</span>
                  </div>
                  <div className="text-xs text-[#525E6D] truncate">
                    {svc.up ? svc.meta ?? "Working normally" : "Offline or server not started"}
                  </div>
                  <div className="text-[11px] font-mono text-[#525E6D]">
                    Checked {svc.checkedAt}
                    {svc.latencyMs !== null ? ` · ${svc.latencyMs} ms` : ""}
                  </div>
                </div>
                <StatusBadge tone={svc.up ? "success" : "error"} dot>
                  {svc.up ? "ONLINE" : "OFFLINE"}
                </StatusBadge>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Transactions + Recent Alerts/Incidents + Activity */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 kp-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#1A2433]">Latest Payments</h3>
              <p className="text-xs text-[#525E6D]">
                Click any payment to see its full journey and fraud check
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("transactions")}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1C2E40] hover:text-[#88A5C3]"
            >
              See All <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentTx.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<CreditCard className="h-5 w-5" />}
                title="No payments yet"
                description="Send a live payment or turn on Demo Examples in Settings to fill this list."
                action={
                  <button
                    type="button"
                    onClick={() => onNavigate("payments")}
                    className="kp-press px-3.5 py-2 rounded-md bg-[#88A5C3] text-white text-xs font-medium hover:bg-[#7191B2]"
                  >
                    Go to Make Payment
                  </button>
                }
              />
            </div>
          ) : (
            <TransactionTable rows={recentTx} compact showTier={false} onSelectRow={onSelectTx} />
          )}
        </div>

        <div className="xl:col-span-4 space-y-6">
          {/* Recent Alerts & Incidents */}
          <div className="kp-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#D0C4B6] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-[#C58B3C]" />
                <h3 className="text-sm font-semibold text-[#1A2433]">Active Alerts &amp; Problems</h3>
              </div>
              <StatusBadge tone={firingAlerts.length > 0 ? "error" : "success"} dot>
                {firingAlerts.length} Active
              </StatusBadge>
            </div>

            {alerts.length === 0 && incidents.length === 0 ? (
              <div className="p-5 text-xs text-[#525E6D] text-center">
                All clear — no alerts right now.
              </div>
            ) : (
              <ul className="divide-y divide-[#D0C4B6]/60">
                {alerts.slice(0, 2).map((a) => (
                  <li key={a.id} className="px-4 py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-semibold text-[#1A2433] truncate">
                        {a.name}
                      </span>
                      <StatusBadge
                        tone={a.state === "firing" ? "error" : "success"}
                        dot
                      >
                        {a.state.toUpperCase()}
                      </StatusBadge>
                    </div>
                    <p className="text-[11px] text-[#525E6D] leading-snug">{a.summary}</p>
                  </li>
                ))}
                {incidents.slice(0, 1).map((inc) => (
                  <li key={inc.id} className="px-4 py-3 bg-[#F0E4D2]/25 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1A2433] truncate">
                        {inc.title}
                      </span>
                      <StatusBadge tone={inc.status === "active" ? "warning" : "success"}>
                        {inc.status.toUpperCase()}
                      </StatusBadge>
                    </div>
                    <p className="text-[11px] text-[#525E6D] leading-snug">{inc.impact}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Recent Activity */}
          <div className="kp-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#D0C4B6]">
              <h3 className="text-sm font-semibold text-[#1A2433]">Latest Updates</h3>
              <p className="text-xs text-[#525E6D]">Real-time payment and health events</p>
            </div>

            {activities.length === 0 ? (
              <div className="p-5 text-xs text-[#525E6D] text-center">No recent updates.</div>
            ) : (
              <ul className="divide-y divide-[#D0C4B6]/60">
                {activities.slice(0, 5).map((act) => (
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
        </div>
      </section>
    </div>
  );
}
