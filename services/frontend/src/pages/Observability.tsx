import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  CheckCircle2,
  Cpu,
  Database,
  ExternalLink,
  FileText,
  Gauge,
  GitBranch,
  Info,
  Link2,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  TrendingDown,
  WifiOff,
} from "lucide-react";
import {
  DEMO_LOG_SAMPLES,
  DEMO_TELEMETRY_BASELINE,
  DEMO_TRACE_POLICIES,
} from "../services/demoData";
import {
  AlertItem,
  GrafanaIntegrationConfig,
  IncidentItem,
  LiveTelemetrySnapshot,
  ServiceStatus,
  TransactionRecord,
} from "../types/kuberpay";
import { LoadingSkeleton } from "../components/ui/LoadingSkeleton";
import { MetricCard } from "../components/ui/MetricCard";
import { Modal } from "../components/ui/Modal";
import { PageHeader } from "../components/ui/PageHeader";
import { StatusBadge } from "../components/ui/StatusBadge";
import { Tabs } from "../components/ui/Tabs";

interface ObservabilityProps {
  services: ServiceStatus[];
  healthLoading: boolean;
  lastHealthUpdated: string;
  onRefreshHealth: () => void;
  telemetry: LiveTelemetrySnapshot;
  telemetryLoading: boolean;
  onRefreshTelemetry: () => void;
  transactions: TransactionRecord[];
  liveCount: number;
  activeFaultMode: string | null;
  alerts: AlertItem[];
  incidents: IncidentItem[];
  grafana: GrafanaIntegrationConfig;
  grafanaReachable: boolean | null;
  grafanaChecking: boolean;
  onCheckGrafana: () => void;
  onUpdateGrafana: (next: GrafanaIntegrationConfig) => void;
}

type ObsSectionKey = "all" | "metrics" | "logs" | "traces" | "alerts" | "grafana";

export function Observability({
  services,
  healthLoading,
  lastHealthUpdated,
  onRefreshHealth,
  telemetry,
  telemetryLoading,
  onRefreshTelemetry,
  transactions,
  liveCount,
  activeFaultMode,
  alerts,
  incidents,
  grafana,
  grafanaReachable,
  grafanaChecking,
  onCheckGrafana,
  onUpdateGrafana,
}: ObservabilityProps) {
  const [sectionView, setSectionView] = useState<ObsSectionKey>("all");
  const [logLevelFilter, setLogLevelFilter] = useState<"ALL" | "ERROR" | "WARN" | "INFO">("ALL");
  const [logSearch, setLogSearch] = useState("");
  const [activeDash, setActiveDash] = useState<"cost" | "fintech">("cost");
  const [guideOpen, setGuideOpen] = useState(false);

  const upCount = services.filter((s) => s.up).length;
  const overallStatus =
    upCount === services.length
      ? "ALL SERVERS WORKING"
      : upCount > 0
        ? "SOME SERVERS DOWN"
        : "SERVERS OFFLINE";

  const liveTxs = transactions.filter((t) => t.source === "live");
  const sourcePool = liveTxs.length > 0 ? liveTxs : transactions;
  const isLiveSessionPool = liveTxs.length > 0;

  const sessionErrorCount = sourcePool.filter((t) => t.statusCode >= 500 || t.statusCode === 0).length;
  const sessionErrorRate =
    sourcePool.length > 0 ? (sessionErrorCount / sourcePool.length) * 100 : 0;

  const sortedLatencies = [...sourcePool].map((t) => t.durationMs).sort((a, b) => a - b);
  const sessionP95Latency =
    sortedLatencies.length > 0
      ? sortedLatencies[
          Math.min(sortedLatencies.length - 1, Math.floor(sortedLatencies.length * 0.95))
        ]
      : 0;

  // Honest selection: Live Prometheus > Session > Demo
  const effectiveRequestRate =
    telemetry.prometheusConnected && telemetry.requestRatePerSec !== null
      ? `${telemetry.requestRatePerSec.toFixed(2)} req/s`
      : isLiveSessionPool
        ? `${liveCount} session tx`
        : "~1.33 req/s";

  const effectiveErrorRate =
    telemetry.prometheusConnected && telemetry.errorRatePct !== null
      ? telemetry.errorRatePct
      : sessionErrorRate;

  const effectiveP95 =
    telemetry.prometheusConnected && telemetry.p95LatencyMs !== null
      ? telemetry.p95LatencyMs
      : sessionP95Latency;

  const activeSeriesDisplay =
    telemetry.prometheusConnected && telemetry.activeSeries !== null
      ? `${Math.round(telemetry.activeSeries).toLocaleString()} live`
      : `${DEMO_TELEMETRY_BASELINE.activeSeriesTarget} target`;

  const logIngestionDisplay =
    telemetry.lokiConnected && telemetry.logBytesPerSec !== null
      ? `${(telemetry.logBytesPerSec / 1000).toFixed(2)} KB/s`
      : `${(DEMO_TELEMETRY_BASELINE.logBytesPerSecTarget / 1000).toFixed(1)} KB/s`;

  const savingsDisplay =
    telemetry.prometheusConnected && telemetry.activeSeries !== null
      ? `${Math.max(
          0,
          Math.round(
            ((DEMO_TELEMETRY_BASELINE.activeSeriesBefore - telemetry.activeSeries) /
              DEMO_TELEMETRY_BASELINE.activeSeriesBefore) *
              100
          )
        )}% bill cut`
      : `~${DEMO_TELEMETRY_BASELINE.estimatedCostReductionPct}%`;

  const logSource = telemetry.lokiConnected ? telemetry.liveLogs : DEMO_LOG_SAMPLES;
  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logSource.filter((l) => {
      if (logLevelFilter !== "ALL" && l.level !== logLevelFilter) return false;
      if (!q) return true;
      return (
        l.message.toLowerCase().includes(q) ||
        l.service.toLowerCase().includes(q) ||
        l.traceId.toLowerCase().includes(q)
      );
    });
  }, [logLevelFilter, logSearch, logSource]);

  const cleanBaseUrl = grafana.baseUrl.replace(/\/+$/, "");
  const selectedUid =
    activeDash === "cost" ? grafana.costDashboardUid : grafana.fintechDashboardUid;
  const embedSrc = `${cleanBaseUrl}/d/${encodeURIComponent(selectedUid)}?orgId=1&kiosk`;

  const gatewaySvc = services.find((s) => s.key === "gateway");
  const ledgerSvc = services.find((s) => s.key === "ledger");
  const fraudSvc = services.find((s) => s.key === "fraud");

  const showSection = (key: Exclude<ObsSectionKey, "all">) =>
    sectionView === "all" || sectionView === key;

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Health & Cost Savings"
        subtitle="See if our servers are healthy, how fast payments run, and how much monitoring cost we cut without missing bugs."
        badge={{
          tone: upCount === services.length ? "success" : upCount > 0 ? "warning" : "error",
          text: `${upCount}/${services.length} SERVERS ON`,
          dot: true,
        }}
        metaText={`Servers: ${lastHealthUpdated} · Monitoring: ${telemetry.fetchedAt}`}
        actions={
          <>
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="kp-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-xs font-medium text-[#1A2433]"
            >
              <Info className="h-3.5 w-3.5 text-[#88A5C3]" />
              How Grafana Connects
            </button>
            <button
              type="button"
              onClick={() => {
                onRefreshHealth();
                onRefreshTelemetry();
              }}
              disabled={healthLoading || telemetryLoading}
              className="kp-press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#88A5C3] hover:bg-[#7191B2] text-white text-xs font-medium disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${healthLoading || telemetryLoading ? "animate-spin" : ""}`}
              />
              Refresh Now
            </button>
          </>
        }
      />

      {/* Stack Connectivity Strip */}
      <section className="kp-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-[#1A2433] mr-1">Monitoring Tools:</span>
          <StatusBadge tone={telemetry.prometheusConnected ? "success" : "neutral"} dot>
            Metrics (Prometheus) {telemetry.prometheusConnected ? "LIVE" : "OFFLINE"}
          </StatusBadge>
          <StatusBadge tone={telemetry.lokiConnected ? "success" : "neutral"} dot>
            Logs (Loki) {telemetry.lokiConnected ? "LIVE" : "OFFLINE"}
          </StatusBadge>
          <StatusBadge tone={telemetry.tempoConnected ? "success" : "neutral"} dot>
            Traces (Tempo) {telemetry.tempoConnected ? "LIVE" : "OFFLINE"}
          </StatusBadge>
          <StatusBadge
            tone={grafanaReachable ? "success" : "neutral"}
            dot
          >
            Grafana {grafanaReachable ? "READY" : "WAITING"}
          </StatusBadge>
        </div>

        {activeFaultMode && activeFaultMode !== "normal" ? (
          <StatusBadge tone="error" dot mono>
            TEST PROBLEM ON: {activeFaultMode}
          </StatusBadge>
        ) : activeFaultMode === "normal" ? (
          <StatusBadge tone="success" dot mono>
            MODE: normal
          </StatusBadge>
        ) : null}
      </section>

      {/* Overall Health + 3 Live Service Health Cards */}
      <section className="space-y-4">
        <div className="kp-card p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`h-9 w-9 rounded-md border flex items-center justify-center shrink-0 ${
                upCount === services.length
                  ? "bg-[#27845D]/10 border-[#27845D]/30 text-[#27845D]"
                  : upCount > 0
                    ? "bg-[#C58B3C]/12 border-[#C58B3C]/35 text-[#C58B3C]"
                    : "bg-[#C65B55]/10 border-[#C65B55]/30 text-[#C65B55]"
              }`}
            >
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <span className="text-sm font-semibold text-[#1A2433]">{overallStatus}</span>
              <p className="text-xs text-[#525E6D]">
                Live check on our 3 servers: Payment App, Bank Ledger, and Fraud Check.
              </p>
            </div>
          </div>
          <StatusBadge tone="primary" mono>
            LIVE CHECK
          </StatusBadge>
        </div>

        {healthLoading && services.every((s) => s.checkedAt === "—") ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <LoadingSkeleton />
            <LoadingSkeleton />
            <LoadingSkeleton />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { title: "Payment App", svc: gatewaySvc, route: "Takes card/UPI payments (:8011)" },
              { title: "Bank Ledger", svc: ledgerSvc, route: "Saves money records (:8012)" },
              { title: "Fraud Check", svc: fraudSvc, route: "Checks risky payments (:8013)" },
            ].map(({ title, svc, route }) => (
              <div key={title} className="kp-card kp-card-interactive p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Server className="h-4 w-4 text-[#88A5C3]" />
                    <span className="text-sm font-semibold text-[#1A2433]">{title}</span>
                  </div>
                  <StatusBadge tone={svc?.up ? "success" : "error"} dot>
                    {svc?.up ? "ONLINE" : "OFFLINE"}
                  </StatusBadge>
                </div>
                <div className="text-xs text-[#525E6D]">{route}</div>
                <div className="pt-2 border-t border-[#D0C4B6]/60 flex items-center justify-between text-xs">
                  <span className="text-[#525E6D]">
                    {svc?.up ? svc.meta ?? "Working fine" : "Server not reachable"}
                  </span>
                  <span className="font-mono text-[#1A2433]">
                    {svc?.latencyMs !== null && svc?.latencyMs !== undefined
                      ? `${svc.latencyMs} ms`
                      : "—"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 6 Core Signal & Cost-of-Noise KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <MetricCard
          label="Payments Per Second"
          value={effectiveRequestRate}
          sublabel={
            telemetry.prometheusConnected
              ? "Live traffic speed measured by Prometheus"
              : isLiveSessionPool
                ? "Prometheus offline — showing your live payments in this tab"
                : "Prometheus offline — showing demo example (~1.3 payments/sec)"
          }
          icon={<BarChart3 className="h-4 w-4" />}
          badge={{
            tone: telemetry.prometheusConnected
              ? "success"
              : isLiveSessionPool
                ? "primary"
                : "neutral",
            text: telemetry.prometheusConnected
              ? "LIVE"
              : isLiveSessionPool
                ? "SESSION"
                : "DEMO",
          }}
        />
        <MetricCard
          label="Failed Payment Rate"
          numericValue={effectiveErrorRate}
          formatValue={(n) => `${n.toFixed(1)}%`}
          sublabel={
            telemetry.prometheusConnected
              ? "Live share of requests returning a server error"
              : `From ${sourcePool.length} ${isLiveSessionPool ? "live session" : "demo"} payments`
          }
          icon={<ShieldAlert className="h-4 w-4 text-[#C65B55]" />}
          badge={{
            tone: effectiveErrorRate > 5 ? "error" : "success",
            text: telemetry.prometheusConnected
              ? "LIVE"
              : isLiveSessionPool
                ? "SESSION"
                : "DEMO",
          }}
        />
        <MetricCard
          label="Slowest 5% Speed (P95)"
          numericValue={effectiveP95}
          formatValue={(n) => `${Math.round(n)} ms`}
          sublabel="Goal: under 800 ms (if over 800 ms, customers feel a lag)"
          icon={<Gauge className="h-4 w-4" />}
          badge={{
            tone: effectiveP95 > 800 ? "warning" : "success",
            text: telemetry.prometheusConnected
              ? "LIVE"
              : isLiveSessionPool
                ? "SESSION"
                : "DEMO",
          }}
        />
        <MetricCard
          label="Stored Metric Lines (Cardinality)"
          value={activeSeriesDisplay}
          sublabel={
            telemetry.prometheusConnected
              ? `Live count in Prometheus (was ${DEMO_TELEMETRY_BASELINE.activeSeriesBefore.toLocaleString()} noisy lines before cleanup)`
              : `Goal: cut 2,480 noisy lines down to ≤ 150 clean lines`
          }
          icon={<Database className="h-4 w-4" />}
          badge={{
            tone: telemetry.prometheusConnected ? "success" : "neutral",
            text: telemetry.prometheusConnected ? "LIVE" : "DEMO GOAL",
          }}
        />
        <MetricCard
          label="Log Data Speed"
          value={logIngestionDisplay}
          sublabel={
            telemetry.lokiConnected
              ? "Live log size saved per second in Loki"
              : `Goal: drop from ${(
                  DEMO_TELEMETRY_BASELINE.logBytesPerSecBefore / 1000
                ).toFixed(1)} KB/s junk logs down to ~4.8 KB/s`
          }
          icon={<FileText className="h-4 w-4" />}
          badge={{
            tone: telemetry.lokiConnected ? "success" : "neutral",
            text: telemetry.lokiConnected ? "LOKI LIVE" : "DEMO GOAL",
          }}
        />
        <MetricCard
          label="Monitoring Bill Savings"
          value={savingsDisplay}
          sublabel={
            telemetry.prometheusConnected
              ? "Measured live reduction vs. our 2,480 uncleaned starting baseline"
              : "Estimated ~80% cost drop across metrics, logs, and traces"
          }
          icon={<TrendingDown className="h-4 w-4 text-[#27845D]" />}
          badge={{
            tone: telemetry.prometheusConnected ? "success" : "neutral",
            text: telemetry.prometheusConnected ? "MEASURED" : "GOAL",
          }}
        />
      </section>

      {/* Section Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={sectionView}
          onChange={setSectionView}
          items={[
            { key: "all", label: "Show All" },
            { key: "metrics", label: "1. Metrics", icon: <BarChart3 className="h-3.5 w-3.5" /> },
            { key: "logs", label: "2. Logs", icon: <FileText className="h-3.5 w-3.5" /> },
            { key: "traces", label: "3. Traces", icon: <GitBranch className="h-3.5 w-3.5" /> },
            { key: "alerts", label: "4. Alerts", icon: <Bell className="h-3.5 w-3.5" /> },
            { key: "grafana", label: "5. Grafana", icon: <Cpu className="h-3.5 w-3.5" /> },
          ]}
        />

        <div className="flex flex-wrap gap-2">
          <a
            href="http://localhost:9090"
            target="_blank"
            rel="noreferrer"
            className="kp-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-xs font-medium text-[#1A2433]"
          >
            Prometheus <ExternalLink className="h-3 w-3 text-[#88A5C3]" />
          </a>
          <a
            href="http://localhost:12345"
            target="_blank"
            rel="noreferrer"
            className="kp-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-xs font-medium text-[#1A2433]"
          >
            Alloy UI <ExternalLink className="h-3 w-3 text-[#88A5C3]" />
          </a>
          <a
            href={`${cleanBaseUrl}/explore`}
            target="_blank"
            rel="noreferrer"
            className="kp-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#88A5C3] hover:bg-[#7191B2] text-white text-xs font-medium"
          >
            Grafana Explore <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* SECTION 1: METRICS */}
      {showSection("metrics") ? (
        <section className="kp-card overflow-hidden animate-kp-fade">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#88A5C3]" />
              <h3 className="text-sm font-semibold text-[#1A2433]">
                1. Cutting Metric Waste (Why Bills Explode &amp; How We Fix It)
              </h3>
            </div>
            <StatusBadge tone={telemetry.prometheusConnected ? "success" : "neutral"}>
              {telemetry.prometheusConnected ? "LIVE PROMETHEUS CONNECTED" : "DEMO EXAMPLE"}
            </StatusBadge>
          </div>

          <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-3">
              <div className="text-xs font-semibold text-[#1A2433]">
                Number of Stored Metric Lines (Before vs. After Cleanup)
              </div>
              <div className="space-y-2.5 text-xs">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-[#525E6D]">
                      Before: Storing a new chart line for every single user ID &amp; bill ID
                    </span>
                    <span className="font-mono font-semibold text-[#C65B55]">
                      {DEMO_TELEMETRY_BASELINE.activeSeriesBefore.toLocaleString()} lines
                    </span>
                  </div>
                  <div className="h-2.5 rounded bg-[#F0E4D2] overflow-hidden">
                    <div className="h-full bg-[#C65B55] w-full" />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-[#525E6D]">
                      {telemetry.prometheusConnected
                        ? "After (Live Now): Clean metrics grouped by service &amp; status"
                        : "After (Goal): Keep only useful labels like service, status &amp; shop size"}
                    </span>
                    <span className="font-mono font-semibold text-[#27845D]">
                      {telemetry.prometheusConnected && telemetry.activeSeries !== null
                        ? `${Math.round(telemetry.activeSeries).toLocaleString()} live`
                        : `${DEMO_TELEMETRY_BASELINE.activeSeriesTarget} lines (-94.7%)`}
                    </span>
                  </div>
                  <div className="h-2.5 rounded bg-[#F0E4D2] overflow-hidden">
                    <div
                      className="h-full bg-[#27845D]"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            4,
                            Math.round(
                              ((telemetry.activeSeries ??
                                DEMO_TELEMETRY_BASELINE.activeSeriesTarget) /
                                DEMO_TELEMETRY_BASELINE.activeSeriesBefore) *
                                100
                            )
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/25 p-4 text-xs space-y-2">
              <div className="font-semibold text-[#1A2433]">
                Example: What We Keep vs. What We Drop
              </div>
              <p className="text-[11px] text-[#525E6D] leading-snug">
                Dropping unique IDs stops Prometheus bills from blowing up with millions of lines.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {["service", "endpoint", "status", "corridor", "merchant_tier"].map((lbl) => (
                  <span
                    key={lbl}
                    className="px-2 py-0.5 rounded bg-[#27845D]/10 border border-[#27845D]/30 font-mono text-[11px] text-[#27845D]"
                  >
                    KEEP {lbl}
                  </span>
                ))}
                {["user_id", "tx_id", "request_id", "instance_ip"].map((lbl) => (
                  <span
                    key={lbl}
                    className="px-2 py-0.5 rounded bg-[#C65B55]/10 border border-[#C65B55]/30 font-mono text-[11px] text-[#B04540]"
                  >
                    DROP {lbl}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* SECTION 2: LOGS */}
      {showSection("logs") ? (
        <section className="kp-card overflow-hidden animate-kp-fade">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#88A5C3]" />
              <h3 className="text-sm font-semibold text-[#1A2433]">
                2. Clean Logs &amp; Privacy Masking (Drops Junk, Keeps Errors)
              </h3>
              <StatusBadge tone={telemetry.lokiConnected ? "success" : "neutral"}>
                {telemetry.lokiConnected ? "LIVE LOKI LOGS" : "DEMO LOG EXAMPLES"}
              </StatusBadge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[#525E6D] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search log text or trace ID..."
                  className="rounded-md border border-[#D0C4B6] bg-white pl-8 pr-2.5 py-1 text-xs focus:outline-none focus:border-[#88A5C3]"
                />
              </div>
              <Tabs
                value={logLevelFilter}
                onChange={setLogLevelFilter}
                items={[
                  { key: "ALL", label: "All" },
                  { key: "ERROR", label: "ERROR" },
                  { key: "WARN", label: "WARN" },
                  { key: "INFO", label: "INFO" },
                ]}
              />
            </div>
          </div>

          <div className="p-5 space-y-4">
            {filteredLogs.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#525E6D]">
                No logs match your filter.
              </div>
            ) : (
              <div className="rounded-md border border-[#D0C4B6] divide-y divide-[#D0C4B6]/60 bg-white max-h-80 overflow-y-auto">
                {filteredLogs.map((log) => (
                  <div key={log.id} className="p-3 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge
                          tone={
                            log.level === "ERROR"
                              ? "error"
                              : log.level === "WARN"
                                ? "warning"
                                : "primary"
                          }
                          mono
                        >
                          {log.level}
                        </StatusBadge>
                        <span className="font-mono font-semibold text-[#1A2433]">{log.service}</span>
                        <span className="font-mono text-[11px] text-[#525E6D]">
                          trace_id={log.traceId}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-[#525E6D]">{log.timestamp}</span>
                    </div>
                    <p className="font-mono text-[11px] text-[#525E6D] break-all">{log.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      ) : null}

      {/* SECTION 3: TRACES */}
      {showSection("traces") ? (
        <section className="kp-card overflow-hidden animate-kp-fade">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-[#88A5C3]" />
              <h3 className="text-sm font-semibold text-[#1A2433]">
                3. Smart Trace Sampling (Keep 100% of Problems, Sample Boring Successes)
              </h3>
            </div>
            <StatusBadge tone={telemetry.tempoConnected ? "success" : "neutral"} mono>
              {telemetry.tempoConnected
                ? `${telemetry.liveTraces.length} LIVE TRACES`
                : `GOAL: ~${DEMO_TELEMETRY_BASELINE.traceSpansPerSecTarget} spans/s`}
            </StatusBadge>
          </div>

          <div className="p-5 space-y-4">
            {telemetry.tempoConnected && telemetry.liveTraces.length > 0 ? (
              <div className="overflow-x-auto rounded-md border border-[#D0C4B6]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#D0C4B6] bg-[#F0E4D2]/40 text-[#525E6D] uppercase tracking-wider text-[11px]">
                      <th className="py-2 pl-4 pr-3 font-semibold">Trace ID</th>
                      <th className="py-2 px-3 font-semibold">Started At</th>
                      <th className="py-2 px-3 font-semibold">Action</th>
                      <th className="py-2 pl-3 pr-4 font-semibold text-right">Speed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D0C4B6]/60 bg-white">
                    {telemetry.liveTraces.map((tr) => (
                      <tr key={tr.traceID}>
                        <td className="py-2 pl-4 pr-3 font-mono text-[#1A2433]">{tr.traceID}</td>
                        <td className="py-2 px-3 font-mono">{tr.rootServiceName}</td>
                        <td className="py-2 px-3 font-mono text-[#525E6D]">{tr.rootTraceName}</td>
                        <td className="py-2 pl-3 pr-4 font-mono text-right">{tr.durationMs} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            <div className="overflow-x-auto rounded-md border border-[#D0C4B6]">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#D0C4B6] bg-[#F0E4D2]/40 text-[#525E6D] uppercase tracking-wider text-[11px]">
                    <th className="py-2 pl-4 pr-3 font-semibold">What Happened</th>
                    <th className="py-2 px-3 font-semibold">Real-Time Example</th>
                    <th className="py-2 pl-3 pr-4 font-semibold text-right">How Much We Save</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D0C4B6]/60 bg-white">
                  {DEMO_TRACE_POLICIES.map((pol) => (
                    <tr key={pol.policy}>
                      <td className="py-2.5 pl-4 pr-3 font-medium text-[#1A2433]">{pol.policy}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#525E6D]">
                        {pol.condition}
                      </td>
                      <td className="py-2.5 pl-3 pr-4 text-right">
                        <StatusBadge tone={pol.tone}>{pol.retentionRate}</StatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : null}

      {/* SECTION 4: ALERTS & INCIDENTS */}
      {showSection("alerts") ? (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-kp-fade">
          <div className="kp-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#88A5C3]" />
                <h3 className="text-sm font-semibold text-[#1A2433]">4. Smart Alerts (Real Problems Only)</h3>
              </div>
              <a
                href={`${cleanBaseUrl}/alerting/list`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1C2E40] hover:underline"
              >
                Open Grafana Alerts <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            {alerts.length === 0 ? (
              <div className="p-6 text-xs text-[#525E6D] flex items-center justify-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#27845D]" />
                Everything looks normal — zero alerts firing.
              </div>
            ) : (
              <ul className="divide-y divide-[#D0C4B6]/60">
                {alerts.map((a) => (
                  <li key={a.id} className="px-5 py-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold font-mono text-[#1A2433]">
                        {a.name}
                      </span>
                      <StatusBadge
                        tone={
                          a.state === "firing"
                            ? "error"
                            : a.state === "pending"
                              ? "warning"
                              : "success"
                        }
                        dot
                      >
                        {a.state.toUpperCase()}
                      </StatusBadge>
                    </div>
                    <p className="text-xs text-[#525E6D]">{a.summary}</p>
                    <div className="text-[11px] font-mono text-[#525E6D]">
                      {a.service} · updated {a.updatedAt}
                      {a.source ? ` · ${a.source.toUpperCase()}` : ""}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="kp-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35">
              <h3 className="text-sm font-semibold text-[#1A2433]">Recent Problems Timeline</h3>
              <p className="text-xs text-[#525E6D]">Real-time outages, slowdowns, and money mismatches</p>
            </div>
            {incidents.length === 0 ? (
              <div className="p-6 text-xs text-[#525E6D] text-center">
                No problems recorded right now.
              </div>
            ) : (
              <ul className="divide-y divide-[#D0C4B6]/60">
                {incidents.map((inc) => (
                  <li key={inc.id} className="px-5 py-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1A2433] flex items-center gap-1.5">
                        <AlertTriangle
                          className={`h-3.5 w-3.5 ${
                            inc.status === "active" ? "text-[#C58B3C]" : "text-[#88A5C3]"
                          }`}
                        />
                        {inc.title}
                      </span>
                      <StatusBadge tone={inc.status === "active" ? "warning" : "success"}>
                        {inc.status.toUpperCase()}
                      </StatusBadge>
                    </div>
                    <p className="text-xs text-[#525E6D]">{inc.impact}</p>
                    <div className="text-[11px] font-mono text-[#525E6D]">
                      {inc.service} · fault={inc.faultMode} · {inc.startedAt}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ) : null}

      {/* SECTION 5: GRAFANA DASHBOARDS */}
      {showSection("grafana") ? (
        <section className="kp-card overflow-hidden animate-kp-fade">
          <div className="px-5 py-4 border-b border-[#D0C4B6] bg-[#F0E4D2]/40 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-[#1A2433]">
                  5. Live Grafana Dashboards
                </h3>
                <StatusBadge
                  tone={
                    grafana.embedEnabled && grafanaReachable
                      ? "success"
                      : grafanaReachable === false
                        ? "error"
                        : "warning"
                  }
                  dot
                >
                  {grafana.embedEnabled && grafanaReachable
                    ? "SHOWING LIVE"
                    : grafanaReachable
                      ? "READY TO SHOW"
                      : "NOT CONNECTED"}
                </StatusBadge>
              </div>
              <p className="text-xs text-[#525E6D] mt-0.5">
                Connects to our team&apos;s Grafana dashboards when Docker is running (no passwords
                or secret tokens are ever stored here).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onCheckGrafana}
                disabled={grafanaChecking}
                className="kp-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-xs font-medium text-[#1A2433] disabled:opacity-50"
              >
                <Link2 className="h-3.5 w-3.5 text-[#88A5C3]" />
                {grafanaChecking ? "Checking..." : "Test Connection"}
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateGrafana({ ...grafana, embedEnabled: !grafana.embedEnabled })
                }
                className={`kp-press px-3 py-1.5 rounded-md text-xs font-medium transition ${
                  grafana.embedEnabled
                    ? "bg-[#1A2433] text-white"
                    : "bg-[#88A5C3] hover:bg-[#7191B2] text-white"
                }`}
              >
                {grafana.embedEnabled ? "Hide Dashboard Preview" : "Show Dashboard Here"}
              </button>
            </div>
          </div>

          <div className="p-5 border-b border-[#D0C4B6]/70 grid grid-cols-1 md:grid-cols-3 gap-3.5 bg-[#F0E4D2]/15">
            <div>
              <label htmlFor="gf-url" className="block text-[11px] font-medium text-[#525E6D] mb-1">
                Grafana Web Address
              </label>
              <input
                id="gf-url"
                type="url"
                value={grafana.baseUrl}
                onChange={(e) => onUpdateGrafana({ ...grafana, baseUrl: e.target.value })}
                className="w-full rounded-md border border-[#D0C4B6] bg-white px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:border-[#88A5C3]"
              />
            </div>
            <div>
              <label
                htmlFor="gf-cost-uid"
                className="block text-[11px] font-medium text-[#525E6D] mb-1"
              >
                Cost-of-Noise Dashboard UID
              </label>
              <input
                id="gf-cost-uid"
                type="text"
                value={grafana.costDashboardUid}
                onChange={(e) =>
                  onUpdateGrafana({ ...grafana, costDashboardUid: e.target.value })
                }
                className="w-full rounded-md border border-[#D0C4B6] bg-white px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:border-[#88A5C3]"
              />
            </div>
            <div>
              <label
                htmlFor="gf-fin-uid"
                className="block text-[11px] font-medium text-[#525E6D] mb-1"
              >
                Fintech Golden Signals UID
              </label>
              <input
                id="gf-fin-uid"
                type="text"
                value={grafana.fintechDashboardUid}
                onChange={(e) =>
                  onUpdateGrafana({ ...grafana, fintechDashboardUid: e.target.value })
                }
                className="w-full rounded-md border border-[#D0C4B6] bg-white px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:border-[#88A5C3]"
              />
            </div>
          </div>

          <div className="p-5">
            {grafana.embedEnabled ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Tabs
                    value={activeDash}
                    onChange={setActiveDash}
                    items={[
                      { key: "cost", label: "Cost of Noise (Before vs After)" },
                      { key: "fintech", label: "Fintech Golden Signals" },
                    ]}
                  />
                  <a
                    href={embedSrc}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1C2E40] hover:underline"
                  >
                    Open Fullscreen <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                <div className="rounded-lg border border-[#D0C4B6] overflow-hidden bg-[#F0E4D2]/25">
                  <iframe
                    title={`Grafana Dashboard (${selectedUid})`}
                    src={embedSrc}
                    className="w-full h-[480px] bg-white"
                  />
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-[#D0C4B6] bg-[#F0E4D2]/30 p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="h-9 w-9 rounded-md bg-white border border-[#D0C4B6] flex items-center justify-center text-[#88A5C3] shrink-0">
                    <WifiOff className="h-4 w-4" />
                  </div>
                  <div className="space-y-1 text-xs">
                    <div className="font-semibold text-[#1A2433]">
                      Grafana Preview Is Paused
                    </div>
                    <p className="text-[#525E6D] max-w-2xl leading-relaxed">
                      {grafanaReachable === true
                        ? "Grafana is online! Click 'Show Dashboard Here' above to view the live charts right inside KuberPay."
                        : grafanaReachable === false
                          ? `Grafana is not running at ${cleanBaseUrl} right now. Start Docker Compose to view live Grafana dashboards here.`
                          : "Click 'Test Connection' to check if Grafana is running on your laptop."}
                    </p>
                  </div>
                </div>
                <a
                  href={cleanBaseUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="kp-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-xs font-medium text-[#1A2433] shrink-0"
                >
                  Open Grafana <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            )}
          </div>
        </section>
      ) : null}

      {/* Grafana Integration Modal */}
      <Modal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        title="How Grafana Connects to KuberPay"
        subtitle="Simple setup checklist so embedded Grafana charts load smoothly"
        footer={
          <button
            type="button"
            onClick={() => setGuideOpen(false)}
            className="kp-press px-3.5 py-1.5 rounded-md bg-[#88A5C3] text-white text-xs font-medium hover:bg-[#7191B2]"
          >
            Got it
          </button>
        }
      >
        <div className="space-y-3 text-xs text-[#525E6D] leading-relaxed">
          <p>
            1. Add our Cost-of-Noise and Payment Health dashboards into Grafana (matching IDs:{" "}
            <code className="font-mono text-[#1A2433]">kuberpay-cost-of-noise</code> and{" "}
            <code className="font-mono text-[#1A2433]">kuberpay-fintech-signals</code>).
          </p>
          <p>
            2. Turn on <code className="font-mono text-[#1A2433]">GF_SECURITY_ALLOW_EMBEDDING=true</code>{" "}
            in Docker so Grafana charts can appear safely inside this page.
          </p>
          <p>
            3. Keep internal <code className="font-mono text-[#1A2433]">/admin/*</code> and{" "}
            <code className="font-mono text-[#1A2433]">/metrics</code> endpoints private (not
            exposed to regular users).
          </p>
        </div>
      </Modal>
    </div>
  );
}
