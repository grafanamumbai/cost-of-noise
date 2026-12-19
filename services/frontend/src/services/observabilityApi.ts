import {
  AlertItem,
  DemoLogSample,
  LiveTelemetrySnapshot,
  LiveTempoTraceSummary,
} from "../types/kuberpay";

async function fetchJsonSafe<T>(url: string, timeoutMs = 3000, signal?: AbortSignal): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const res = await fetch(url, { cache: "no-store", signal: controller.signal });
    if (!res.ok) return null;
    const ct = res.headers.get("content-type") ?? "";
    if (!ct.includes("application/json")) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

interface PromInstantResponse {
  status: string;
  data?: {
    result?: Array<{
      value?: [number, string];
    }>;
  };
}

interface PromAlertsResponse {
  status: string;
  data?: {
    alerts?: Array<{
      labels?: Record<string, string>;
      annotations?: Record<string, string>;
      state?: string;
      activeAt?: string;
    }>;
  };
}

interface LokiRangeResponse {
  status: string;
  data?: {
    result?: Array<{
      stream?: Record<string, string>;
      values?: Array<[string, string]>;
    }>;
  };
}

interface TempoSearchResponse {
  traces?: Array<{
    traceID: string;
    rootServiceName?: string;
    rootTraceName?: string;
    durationMs?: number;
    startTimeUnixNano?: string;
  }>;
}

async function queryPromScalar(expr: string, signal?: AbortSignal): Promise<{ ok: boolean; value: number | null }> {
  const encoded = encodeURIComponent(expr);
  const json = await fetchJsonSafe<PromInstantResponse>(
    `/obs/prometheus/api/v1/query?query=${encoded}`,
    3000,
    signal
  );
  if (!json || json.status !== "success") return { ok: false, value: null };
  const raw = json.data?.result?.[0]?.value?.[1];
  if (raw === undefined) return { ok: true, value: 0 };
  const parsed = Number(raw);
  return { ok: true, value: Number.isFinite(parsed) ? parsed : null };
}

function inferLogLevel(line: string, stream: Record<string, string>): DemoLogSample["level"] {
  const raw = (stream.severity_text || stream.level || "").toUpperCase();
  if (raw === "ERROR" || line.includes(" ERROR ")) return "ERROR";
  if (raw === "WARN" || raw === "WARNING" || line.includes(" WARN")) return "WARN";
  if (raw === "DEBUG" || line.includes(" DEBUG ")) return "DEBUG";
  return "INFO";
}

function extractTraceId(line: string, stream: Record<string, string>): string {
  if (stream.trace_id) return stream.trace_id;
  const match = line.match(/trace_?id[=:"\s]+([a-f0-9]{16,32})/i);
  return match ? match[1] : "—";
}

export async function fetchLiveTelemetrySnapshot(
  signal?: AbortSignal
): Promise<LiveTelemetrySnapshot> {
  const fetchedAt = new Date().toLocaleTimeString("en-IN", { hour12: false });

  // Query Prometheus, Loki, and Tempo in parallel cleanly
  const [
    promSeriesRes,
    promRateRes,
    promErrRes,
    promP95Res,
    promAlertsJson,
    lokiRateJson,
    lokiLogsJson,
    tempoJson,
  ] = await Promise.all([
    queryPromScalar("prometheus_tsdb_head_series", signal),
    queryPromScalar("sum(rate(fintech_http_requests_total[1m]))", signal),
    queryPromScalar(
      '100 * (sum(rate(fintech_http_requests_total{status_code=~"5.."}[1m])) / clamp_min(sum(rate(fintech_http_requests_total[1m])), 1e-9))',
      signal
    ),
    queryPromScalar(
      "histogram_quantile(0.95, sum by (le) (rate(fintech_request_duration_seconds_bucket[1m]))) * 1000",
      signal
    ),
    fetchJsonSafe<PromAlertsResponse>("/obs/prometheus/api/v1/alerts", 3000, signal),
    fetchJsonSafe<PromInstantResponse | LokiRangeResponse>(
      `/obs/loki/loki/api/v1/query?query=${encodeURIComponent(
        'sum(bytes_rate({service_name=~".+"}[1m]))'
      )}`,
      3000,
      signal
    ),
    fetchJsonSafe<LokiRangeResponse>(
      `/obs/loki/loki/api/v1/query_range?query=${encodeURIComponent(
        '{service_name=~".+"}'
      )}&limit=35&direction=BACKWARD`,
      3000,
      signal
    ),
    fetchJsonSafe<TempoSearchResponse>("/obs/tempo/api/search?limit=20", 3000, signal),
  ]);

  const prometheusConnected = promSeriesRes.ok;

  const liveAlerts: AlertItem[] = [];
  if (promAlertsJson?.status === "success" && Array.isArray(promAlertsJson.data?.alerts)) {
    promAlertsJson.data.alerts.forEach((a, idx) => {
      const state =
        a.state === "firing" ? "firing" : a.state === "pending" ? "pending" : "resolved";
      liveAlerts.push({
        id: `prom-alert-${idx}`,
        name: a.labels?.alertname ?? "PrometheusAlert",
        severity:
          a.labels?.severity === "critical"
            ? "critical"
            : a.labels?.severity === "warning"
              ? "warning"
              : "info",
        state,
        service: a.labels?.service ?? "cluster",
        summary: a.annotations?.summary ?? "Live Prometheus alert rule",
        updatedAt: a.activeAt ? new Date(a.activeAt).toLocaleTimeString("en-IN", { hour12: false }) : fetchedAt,
        source: "live",
      });
    });
  }

  let lokiConnected = false;
  let logBytesPerSec: number | null = null;
  const liveLogs: DemoLogSample[] = [];

  if (lokiLogsJson && lokiLogsJson.status === "success") {
    lokiConnected = true;
    const streams = lokiLogsJson.data?.result ?? [];
    streams.forEach((entry, sIdx) => {
      const stream = entry.stream ?? {};
      const service = stream.service_name || stream.service || "unknown";
      (entry.values ?? []).forEach(([ns, line], vIdx) => {
        const ms = Math.floor(Number(ns) / 1_000_000);
        const ts = Number.isFinite(ms)
          ? new Date(ms).toLocaleTimeString("en-IN", { hour12: false })
          : fetchedAt;
        liveLogs.push({
          id: `loki-${sIdx}-${vIdx}`,
          level: inferLogLevel(line, stream),
          service,
          traceId: extractTraceId(line, stream),
          message: line,
          piiMasked: !/@example\.in/i.test(line) && !/card_last4=\d{4}/.test(line),
          timestamp: ts,
        });
      });
    });
  }

  if (lokiRateJson && "data" in lokiRateJson) {
    const vectorRes = (lokiRateJson as PromInstantResponse).data?.result?.[0]?.value?.[1];
    if (vectorRes !== undefined && Number.isFinite(Number(vectorRes))) {
      lokiConnected = true;
      logBytesPerSec = Number(vectorRes);
    }
  }

  let tempoConnected = false;
  const liveTraces: LiveTempoTraceSummary[] = [];
  if (tempoJson && Array.isArray(tempoJson.traces)) {
    tempoConnected = true;
    tempoJson.traces.forEach((t) => {
      liveTraces.push({
        traceID: t.traceID,
        rootServiceName: t.rootServiceName ?? "unknown",
        rootTraceName: t.rootTraceName ?? "span",
        durationMs: Number(t.durationMs ?? 0),
        startTimeUnixNano: t.startTimeUnixNano ?? "",
      });
    });
  }

  return {
    fetchedAt,
    prometheusConnected,
    lokiConnected,
    tempoConnected,
    requestRatePerSec: promRateRes.ok ? promRateRes.value : null,
    errorRatePct: promErrRes.ok ? promErrRes.value : null,
    p95LatencyMs: promP95Res.ok ? promP95Res.value : null,
    activeSeries: promSeriesRes.ok ? promSeriesRes.value : null,
    logBytesPerSec,
    liveAlerts,
    liveLogs: liveLogs.slice(0, 40),
    liveTraces,
  };
}
