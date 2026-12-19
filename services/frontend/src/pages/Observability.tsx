import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ExternalLink,
  FileText,
  Gauge,
  GitBranch,
  Link2,
  RefreshCw,
  Server,
  ShieldAlert,
  WifiOff,
} from "lucide-react";
import {
  AlertItem,
  GrafanaIntegrationConfig,
  IncidentItem,
  ServiceStatus,
  TransactionRecord,
} from "../types/kuberpay";
import { MetricCard } from "../components/ui/MetricCard";
import { StatusBadge } from "../components/ui/StatusBadge";

interface ObservabilityProps {
  services: ServiceStatus[];
  healthLoading: boolean;
  onRefreshHealth: () => void;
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

type SignalTab = "metrics" | "logs" | "traces";

export function Observability({
  services,
  healthLoading,
  onRefreshHealth,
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
  const [signalTab, setSignalTab] = useState<SignalTab>("metrics");
  const [activeDash, setActiveDash] = useState<"cost" | "fintech">("cost");

  const upCount = services.filter((s) => s.up).length;
  const overallStatus =
    upCount === services.length
      ? "ALL SYSTEMS OPERATIONAL"
      : upCount > 0
        ? "PARTIAL DEGRADATION"
        : "BACKEND UNREACHABLE";

  const liveTxs = transactions.filter((t) => t.source === "live");
  const sourcePool = liveTxs.length > 0 ? liveTxs : transactions;
  const isLiveMetricPool = liveTxs.length > 0;

  const errorCount = sourcePool.filter((t) => t.statusCode >= 500 || t.statusCode === 0).length;
  const errorRate =
    sourcePool.length > 0 ? ((errorCount / sourcePool.length) * 100).toFixed(1) : "0.0";

  const sortedLatencies = [...sourcePool].map((t) => t.durationMs).sort((a, b) => a - b);
  const p95Latency =
    sortedLatencies.length > 0
      ? sortedLatencies[Math.min(sortedLatencies.length - 1, Math.floor(sortedLatencies.length * 0.95))]
      : 0;

  const cleanBaseUrl = grafana.baseUrl.replace(/\/+$/, "");
  const selectedUid =
    activeDash === "cost" ? grafana.costDashboardUid : grafana.fintechDashboardUid;
  const embedSrc = `${cleanBaseUrl}/d/${encodeURIComponent(selectedUid)}?orgId=1&kiosk`;

  const gatewaySvc = services.find((s) => s.key === "gateway");
  const ledgerSvc = services.find((s) => s.key === "ledger");
  const fraudSvc = services.find((s) => s.key === "fraud");

  return (
    <div className="space-y-6">
      {/* Overall Service Health Banner */}
      <section className="bg-white border border-[#D0C4B6] rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className={`h-10 w-10 rounded-md flex items-center justify-center shrink-0 border ${
              upCount === services.length
                ? "bg-[#27845D]/10 border-[#27845D]/30 text-[#27845D]"
                : upCount > 0
                  ? "bg-[#C58B3C]/12 border-[#C58B3C]/35 text-[#C58B3C]"
                  : "bg-[#C65B55]/10 border-[#C65B55]/30 text-[#C65B55]"
            }`}
          >
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-[#1A2433]">{overallStatus}</h2>
              {activeFaultMode && activeFaultMode !== "normal" ? (
                <StatusBadge tone="error" dot mono>
                  FAULT: {activeFaultMode}
                </StatusBadge>
              ) : activeFaultMode === "normal" ? (
                <StatusBadge tone="success" dot mono>
                  MODE: normal
                </StatusBadge>
              ) : null}
            </div>
            <p className="text-xs text-[#525E6D] mt-0.5">
              Real-time health polling across{" "}
              <code className="font-mono">payment-gateway (:8011)</code>,{" "}
              <code className="font-mono">ledger-service (:8012)</code>, and{" "}
              <code className="font-mono">fraud-check (:8013)</code>.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRefreshHealth}
          disabled={healthLoading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-xs font-medium text-[#1A2433] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${healthLoading ? "animate-spin" : ""}`} />
          Probe Services
        </button>
      </section>

      {/* 3 Individual Service Status Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            title: "Payment Gateway",
            svc: gatewaySvc,
            endpoint: "/health/gateway → :8011",
          },
          {
            title: "Ledger Service",
            svc: ledgerSvc,
            endpoint: "/health/ledger → :8012",
          },
          {
            title: "Fraud Check Service",
            svc: fraudSvc,
            endpoint: "/health/fraud → :8013",
          },
        ].map(({ title, svc, endpoint }) => (
          <div
            key={title}
            className="bg-white border border-[#D0C4B6] rounded-lg p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Server className="h-4 w-4 text-[#88A5C3]" />
                <span className="text-sm font-semibold text-[#1A2433]">{title}</span>
              </div>
              <StatusBadge tone={svc?.up ? "success" : "error"} dot>
                {svc?.up ? "UP" : "DOWN"}
              </StatusBadge>
            </div>
            <div className="text-xs font-mono text-[#525E6D]">{endpoint}</div>
            <div className="pt-2 border-t border-[#D0C4B6]/60 flex items-center justify-between text-xs">
              <span className="text-[#525E6D]">
                {svc?.up ? svc.meta ?? "Healthy" : "No response"}
              </span>
              <span className="font-mono text-[#1A2433]">
                {svc?.latencyMs !== null && svc?.latencyMs !== undefined
                  ? `${svc.latencyMs} ms`
                  : "—"}
              </span>
            </div>
          </div>
        ))}
      </section>

      {/* Golden Signals Row (Honest Live Session vs Demo Baseline) */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MetricCard
          label="Request Throughput"
          value={isLiveMetricPool ? `${liveCount} session tx` : "~1.3 req/s"}
          sublabel={
            isLiveMetricPool
              ? "Measured from browser session calls; full cluster rate lives in Prometheus"
              : "Demo baseline (traffic-gen 0.75s interval); connect Grafana for live PromQL rate"
          }
          icon={<BarChart3 className="h-4 w-4" />}
          badge={{
            tone: isLiveMetricPool ? "primary" : "neutral",
            text: isLiveMetricPool ? "SESSION" : "DEMO",
          }}
        />
        <MetricCard
          label="Error Rate (5xx)"
          value={`${errorRate}%`}
          sublabel={
            isLiveMetricPool
              ? `${errorCount} failed out of ${sourcePool.length} live session calls`
              : "Demo sample calculation — live 5xx burn tracked in Grafana Alerting"
          }
          icon={<ShieldAlert className="h-4 w-4 text-[#C65B55]" />}
          badge={{
            tone: Number(errorRate) > 5 ? "error" : "success",
            text: isLiveMetricPool ? "SESSION" : "DEMO",
          }}
        />
        <MetricCard
          label="P95 Latency"
          value={`${p95Latency} ms`}
          sublabel="Target SLA ≤ 800 ms (slow_settlement fault threshold)"
          icon={<Gauge className="h-4 w-4" />}
          badge={{
            tone: p95Latency > 800 ? "warning" : "success",
            text: isLiveMetricPool ? "SESSION" : "DEMO",
          }}
        />
      </section>

      {/* Metrics / Logs / Traces Navigation Panel */}
      <section className="bg-white border border-[#D0C4B6] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#D0C4B6] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#1A2433]">
              Metrics, Logs &amp; Traces Navigation
            </h2>
            <p className="text-xs text-[#525E6D]">
              Direct entry points into Sanshrey&apos;s Alloy → Prometheus / Loki / Tempo pipeline
            </p>
          </div>

          <div className="flex items-center gap-1.5 bg-[#F0E4D2]/50 p-1 rounded-md border border-[#D0C4B6]">
            {(
              [
                { key: "metrics", label: "Metrics (Prom)", icon: BarChart3 },
                { key: "logs", label: "Logs (Loki)", icon: FileText },
                { key: "traces", label: "Traces (Tempo)", icon: GitBranch },
              ] as const
            ).map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => setSignalTab(key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition ${
                  signalTab === key
                    ? "bg-white text-[#1A2433] border border-[#D0C4B6]"
                    : "text-[#525E6D] hover:text-[#1A2433]"
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-[#88A5C3]" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          {signalTab === "metrics" ? (
            <div className="space-y-1.5 text-xs">
              <div className="font-semibold text-[#1A2433]">
                Prometheus TSDB &amp; Cardinality Pipeline (`:9090`)
              </div>
              <p className="text-[#525E6D]">
                Inspect <code className="font-mono text-[#1A2433]">prometheus_tsdb_head_series</code>{" "}
                and <code className="font-mono text-[#1A2433]">fintech_http_requests_total</code>{" "}
                after Alloy drops unbounded <code className="font-mono">user_id</code> /{" "}
                <code className="font-mono">tx_id</code> labels.
              </p>
            </div>
          ) : signalTab === "logs" ? (
            <div className="space-y-1.5 text-xs">
              <div className="font-semibold text-[#1A2433]">
                Loki Log Filtering &amp; PII Redaction (`:3100`)
              </div>
              <p className="text-[#525E6D]">
                Query{" "}
                <code className="font-mono text-[#1A2433]">
                  {"{service_name=~\".+\"} |= \"SILENT_SETTLEMENT_MISMATCH\""}
                </code>{" "}
                and verify <code className="font-mono">bytes_rate</code> savings + redacted emails.
              </p>
            </div>
          ) : (
            <div className="space-y-1.5 text-xs">
              <div className="font-semibold text-[#1A2433]">
                Tempo Tail-Sampled Distributed Traces (`:3200`)
              </div>
              <p className="text-[#525E6D]">
                Correlate <code className="font-mono text-[#1A2433]">payment.authorize</code> →{" "}
                <code className="font-mono">fraud.evaluate</code> →{" "}
                <code className="font-mono">ledger.commit</code> spans retained for 5xx, &gt;800ms,
                and <code className="font-mono">fintech.silent_mismatch=true</code>.
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-2 shrink-0">
            <a
              href={`${cleanBaseUrl}/explore`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#88A5C3] hover:bg-[#7191B2] text-white text-xs font-medium"
            >
              Grafana Explore <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href="http://localhost:9090"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-xs font-medium text-[#1A2433]"
            >
              Prometheus <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href="http://localhost:12345"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-xs font-medium text-[#1A2433]"
            >
              Alloy UI <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </section>

      {/* Dedicated Grafana Integration Container */}
      <section className="bg-white border border-[#D0C4B6] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D0C4B6] bg-[#F0E4D2]/40 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-[#1A2433]">
                Grafana Dashboard Integration Container
              </h2>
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
                  ? "EMBED ACTIVE"
                  : grafanaReachable
                    ? "HOST REACHABLE · EMBED OFF"
                    : "NOT CONNECTED"}
              </StatusBadge>
            </div>
            <p className="text-xs text-[#525E6D] mt-0.5">
              Prepared for Sanshrey&apos;s provisioned dashboards in{" "}
              <code className="font-mono">telemetry/grafana/provisioning/dashboards/</code> (no
              credentials stored in frontend).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onCheckGrafana}
              disabled={grafanaChecking}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-xs font-medium text-[#1A2433] disabled:opacity-50"
            >
              <Link2 className="h-3.5 w-3.5 text-[#88A5C3]" />
              {grafanaChecking ? "Checking..." : "Check Grafana URL"}
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateGrafana({ ...grafana, embedEnabled: !grafana.embedEnabled })
              }
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${
                grafana.embedEnabled
                  ? "bg-[#1A2433] text-white"
                  : "bg-[#88A5C3] hover:bg-[#7191B2] text-white"
              }`}
            >
              {grafana.embedEnabled ? "Disable Iframe Preview" : "Enable Iframe Preview"}
            </button>
          </div>
        </div>

        {/* Configuration Inputs (No Tokens/Secrets) */}
        <div className="p-5 border-b border-[#D0C4B6]/70 grid grid-cols-1 md:grid-cols-3 gap-3.5 bg-[#F0E4D2]/15">
          <div>
            <label htmlFor="gf-url" className="block text-[11px] font-medium text-[#525E6D] mb-1">
              Grafana Base URL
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
            <label htmlFor="gf-cost-uid" className="block text-[11px] font-medium text-[#525E6D] mb-1">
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
            <label htmlFor="gf-fin-uid" className="block text-[11px] font-medium text-[#525E6D] mb-1">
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
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveDash("cost")}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium border ${
                      activeDash === "cost"
                        ? "bg-[#AACDDC]/35 border-[#88A5C3] text-[#1A2433]"
                        : "bg-white border-[#D0C4B6] text-[#525E6D]"
                    }`}
                  >
                    Cost of Noise (Before vs After)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveDash("fintech")}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium border ${
                      activeDash === "fintech"
                        ? "bg-[#AACDDC]/35 border-[#88A5C3] text-[#1A2433]"
                        : "bg-white border-[#D0C4B6] text-[#525E6D]"
                    }`}
                  >
                    Fintech Golden Signals
                  </button>
                </div>
                <a
                  href={embedSrc}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1C2E40] hover:underline"
                >
                  Open in Grafana <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              <div className="rounded-lg border border-[#D0C4B6] overflow-hidden bg-[#F0E4D2]/25">
                <iframe
                  title={`Grafana Dashboard (${selectedUid})`}
                  src={embedSrc}
                  className="w-full h-[460px] bg-white"
                />
              </div>
              <p className="text-[11px] text-[#525E6D]">
                Note: Inline framing requires <code className="font-mono">GF_SECURITY_ALLOW_EMBEDDING=true</code>{" "}
                in <code className="font-mono">docker-compose.yml</code> and provisioned dashboard UID{" "}
                <code className="font-mono">{selectedUid}</code>.
              </p>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-[#D0C4B6] bg-[#F0E4D2]/30 p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="h-9 w-9 rounded-md bg-white border border-[#D0C4B6] flex items-center justify-center text-[#88A5C3] shrink-0">
                  <WifiOff className="h-4 w-4" />
                </div>
                <div className="space-y-1 text-xs">
                  <div className="font-semibold text-[#1A2433]">
                    Grafana Dashboard Embed Standby
                  </div>
                  <p className="text-[#525E6D] max-w-2xl leading-relaxed">
                    {grafanaReachable === true
                      ? "Grafana responded at the configured URL. Enable Iframe Preview once Sanshrey provisions dashboards and GF_SECURITY_ALLOW_EMBEDDING=true is coordinated."
                      : grafanaReachable === false
                        ? `Could not reach ${cleanBaseUrl}/api/health from this browser. Start the Docker observability stack or open Grafana directly.`
                        : "Not connected yet. Click Check Grafana URL to probe local Grafana, or enable Iframe Preview once Sanshrey's provisioned dashboard UIDs are ready."}
                  </p>
                </div>
              </div>
              <a
                href={cleanBaseUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-xs font-medium text-[#1A2433] shrink-0"
              >
                Open Grafana Console <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}
        </div>
      </section>

      {/* Active Alerts & Recent Incidents */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#D0C4B6] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#1A2433]">Active &amp; Recent Alerts</h2>
              <p className="text-xs text-[#525E6D]">
                Symptom-based Unified Alerting rules (noisy legacy pings omitted)
              </p>
            </div>
            <a
              href={`${cleanBaseUrl}/alerting/list`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1C2E40] hover:underline"
            >
              Grafana Alerting <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          {alerts.length === 0 ? (
            <div className="p-6 text-xs text-[#525E6D] flex items-center justify-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#27845D]" />
              Zero active firing alerts.
            </div>
          ) : (
            <ul className="divide-y divide-[#D0C4B6]/60">
              {alerts.map((a) => (
                <li key={a.id} className="px-5 py-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold font-mono text-[#1A2433]">{a.name}</span>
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
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white border border-[#D0C4B6] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6]">
            <h2 className="text-sm font-semibold text-[#1A2433]">Recent Incidents</h2>
            <p className="text-xs text-[#525E6D]">
              Fault-replay &amp; clearing anomaly timeline
            </p>
          </div>
          {incidents.length === 0 ? (
            <div className="p-6 text-xs text-[#525E6D] text-center">
              No incidents recorded in live-only mode.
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
    </div>
  );
}
