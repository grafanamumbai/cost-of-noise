import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  checkAllServicesHealth,
  fetchBackendSettlements,
  fetchBackendTransactions,
  fetchFraudCases,
  probeGrafanaReachable,
  reconcileBackendSettlement,
  scoreFraudTransaction,
  submitPayment,
  updateFraudCaseStatus,
} from "../services/api";
import {
  DEMO_ACTIVITY,
  DEMO_ALERTS,
  DEMO_INCIDENTS,
  DEMO_TRANSACTIONS,
  DEMO_VOLUME_SERIES,
} from "../services/demoData";
import { fetchLiveTelemetrySnapshot } from "../services/observabilityApi";
import {
  ActivityEvent,
  AlertItem,
  Corridor,
  FraudCaseRecord,
  FraudEvaluationRecord,
  FraudScorePayload,
  IncidentItem,
  InvestigationStatus,
  KuberPaySettings,
  LiveTelemetrySnapshot,
  NotificationItem,
  PayPayload,
  ServiceStatus,
  SettlementSummary,
  ToastMessage,
  TransactionRecord,
  VolumePoint,
} from "../types/kuberpay";

const SETTINGS_STORAGE_KEY = "kuberpay_settings_v1";
const INVESTIGATIONS_STORAGE_KEY = "kuberpay_investigations_v1";

const DEFAULT_SETTINGS: KuberPaySettings = {
  profile: {
    name: "Samyak Gedam",
    role: "Product & Frontend Lead",
    email: "ops@kuberpay.in",
    organization: "KuberPay Team (Hackathon Demo)",
  },
  preferences: {
    defaultCorridor: "upi_collect",
    defaultTier: "retail",
    healthPollSeconds: 15,
    showDemoBaseline: true,
  },
  notifications: {
    alertOnSilentMismatch: true,
    alertOn5xxErrors: true,
    alertOnHighRiskFraud: true,
  },
  appearance: {
    compactTables: false,
    highContrastMono: true,
  },
  grafana: {
    baseUrl: "http://localhost:3000",
    costDashboardUid: "kuberpay-cost-of-noise",
    fintechDashboardUid: "kuberpay-fintech-signals",
    embedEnabled: false,
  },
};

const INITIAL_SERVICES: ServiceStatus[] = [
  { key: "gateway", label: "Payment Service", port: ":8011", up: false, latencyMs: null, checkedAt: "—" },
  { key: "ledger", label: "Bank Ledger", port: ":8012", up: false, latencyMs: null, checkedAt: "—" },
  { key: "fraud", label: "Fraud Check", port: ":8013", up: false, latencyMs: null, checkedAt: "—" },
];

const INITIAL_TELEMETRY: LiveTelemetrySnapshot = {
  fetchedAt: "—",
  prometheusConnected: false,
  lokiConnected: false,
  tempoConnected: false,
  requestRatePerSec: null,
  errorRatePct: null,
  p95LatencyMs: null,
  activeSeries: null,
  logBytesPerSec: null,
  liveAlerts: [],
  liveLogs: [],
  liveTraces: [],
};

function loadSettings(): KuberPaySettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<KuberPaySettings>;
    return {
      profile: { ...DEFAULT_SETTINGS.profile, ...parsed.profile },
      preferences: { ...DEFAULT_SETTINGS.preferences, ...parsed.preferences },
      notifications: { ...DEFAULT_SETTINGS.notifications, ...parsed.notifications },
      appearance: { ...DEFAULT_SETTINGS.appearance, ...parsed.appearance },
      grafana: { ...DEFAULT_SETTINGS.grafana, ...parsed.grafana },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadInvestigationOverrides(): Record<string, InvestigationStatus> {
  try {
    const raw = localStorage.getItem(INVESTIGATIONS_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, InvestigationStatus>;
  } catch {
    return {};
  }
}

export function useKuberPayStore() {
  const [settings, setSettings] = useState<KuberPaySettings>(loadSettings);
  const [investigationOverrides, setInvestigationOverrides] = useState<
    Record<string, InvestigationStatus>
  >(loadInvestigationOverrides);
  const [services, setServices] = useState<ServiceStatus[]>(INITIAL_SERVICES);
  const [healthLoading, setHealthLoading] = useState<boolean>(true);
  const [lastHealthUpdated, setLastHealthUpdated] = useState<string>("—");
  const [liveTransactions, setLiveTransactions] = useState<TransactionRecord[]>([]);
  const [serverTransactions, setServerTransactions] = useState<TransactionRecord[]>([]);
  const [serverFraudCases, setServerFraudCases] = useState<FraudCaseRecord[]>([]);
  const [serverSettlementSummary, setServerSettlementSummary] =
    useState<SettlementSummary | null>(null);
  const [serverSettlementMap, setServerSettlementMap] = useState<
    Record<
      string,
      {
        reconciliation_status: string;
        reconciled_note: string | null;
        reconciled_resolution: "acknowledged" | "escalated" | "adjusted" | null;
      }
    >
  >({});
  const [backendSynced, setBackendSynced] = useState<boolean>(false);
  const [fraudEvaluations, setFraudEvaluations] = useState<FraudEvaluationRecord[]>([]);
  const [fraudScoring, setFraudScoring] = useState<boolean>(false);
  const [liveActivity, setLiveActivity] = useState<ActivityEvent[]>([]);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [batchRunning, setBatchRunning] = useState<boolean>(false);
  const [selectedTx, setSelectedTx] = useState<TransactionRecord | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [grafanaReachable, setGrafanaReachable] = useState<boolean | null>(null);
  const [grafanaChecking, setGrafanaChecking] = useState<boolean>(false);
  const [telemetry, setTelemetry] = useState<LiveTelemetrySnapshot>(INITIAL_TELEMETRY);
  const [telemetryLoading, setTelemetryLoading] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const paymentInFlightRef = useRef<boolean>(false);
  const healthAbortRef = useRef<AbortController | null>(null);
  const telemetryAbortRef = useRef<AbortController | null>(null);
  const backendAbortRef = useRef<AbortController | null>(null);

  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: "notif-1",
      title: "Sample records ready",
      detail: "8 sample payments are loaded so you can explore every screen right away.",
      time: "12:41",
      severity: "info",
      read: false,
    },
    {
      id: "notif-2",
      title: "Mismatch detector active",
      detail: "Automatically watches for payments that say Success but save the wrong amount.",
      time: "12:38",
      severity: "warning",
      read: false,
    },
  ]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (toast: Omit<ToastMessage, "id">) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 4200);
    },
    [dismissToast]
  );

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(INVESTIGATIONS_STORAGE_KEY, JSON.stringify(investigationOverrides));
    } catch {
      // Ignore storage quota errors
    }
  }, [investigationOverrides]);

  const refreshBackendData = useCallback(async () => {
    backendAbortRef.current?.abort();
    const controller = new AbortController();
    backendAbortRef.current = controller;

    const [txRes, fraudRes, settleRes] = await Promise.all([
      fetchBackendTransactions(controller.signal),
      fetchFraudCases(controller.signal),
      fetchBackendSettlements(controller.signal),
    ]);
    if (controller.signal.aborted) return;

    if (txRes.ok) {
      setServerTransactions(txRes.transactions);
      setBackendSynced(true);
    }
    if (fraudRes.ok) {
      setServerFraudCases(fraudRes.cases);
    }
    if (settleRes.ok) {
      setServerSettlementSummary(settleRes.summary);
      const map: Record<
        string,
        {
          reconciliation_status: string;
          reconciled_note: string | null;
          reconciled_resolution: "acknowledged" | "escalated" | "adjusted" | null;
        }
      > = {};
      settleRes.settlements.forEach((s) => {
        map[s.tx_id] = s;
      });
      setServerSettlementMap(map);
    }
  }, []);

  const refreshHealth = useCallback(
    async (manual = false) => {
      healthAbortRef.current?.abort();
      const controller = new AbortController();
      healthAbortRef.current = controller;

      setHealthLoading(true);
      try {
        const next = await checkAllServicesHealth(controller.signal);
        if (controller.signal.aborted) return;
        setServices(next);
        setLastHealthUpdated(new Date().toLocaleTimeString("en-IN", { hour12: false }));
        if (manual) {
          void refreshBackendData();
          const upCount = next.filter((s) => s.up).length;
          addToast({
            title: `Service status updated (${upCount} of ${next.length} online)`,
            tone: upCount === next.length ? "success" : upCount > 0 ? "warning" : "error",
          });
        }
      } finally {
        if (healthAbortRef.current === controller) {
          setHealthLoading(false);
        }
      }
    },
    [addToast, refreshBackendData]
  );

  const refreshObservability = useCallback(
    async (manual = false) => {
      telemetryAbortRef.current?.abort();
      const controller = new AbortController();
      telemetryAbortRef.current = controller;

      setTelemetryLoading(true);
      try {
        const snap = await fetchLiveTelemetrySnapshot(controller.signal);
        if (controller.signal.aborted) return;
        setTelemetry(snap);
        if (manual) {
          const connected = [
            snap.prometheusConnected ? "Prometheus" : null,
            snap.lokiConnected ? "Loki" : null,
            snap.tempoConnected ? "Tempo" : null,
          ].filter(Boolean);
          addToast({
            title:
              connected.length > 0
                ? `Connected live to ${connected.join(", ")}`
                : "Monitoring tools are offline right now",
            description:
              connected.length === 0
                ? "Showing clear example numbers instead."
                : undefined,
            tone: connected.length > 0 ? "success" : "warning",
          });
        }
      } finally {
        if (telemetryAbortRef.current === controller) {
          setTelemetryLoading(false);
        }
      }
    },
    [addToast]
  );

  const checkGrafana = useCallback(async () => {
    setGrafanaChecking(true);
    try {
      const reachable = await probeGrafanaReachable(settings.grafana.baseUrl);
      setGrafanaReachable(reachable);
      addToast({
        title: reachable ? "Grafana is running!" : "Grafana is not reachable",
        description: reachable
          ? `${settings.grafana.baseUrl} answered our check.`
          : `Could not reach ${settings.grafana.baseUrl}. Make sure Docker is running.`,
        tone: reachable ? "success" : "warning",
      });
    } finally {
      setGrafanaChecking(false);
    }
  }, [addToast, settings.grafana.baseUrl]);

  useEffect(() => {
    void refreshHealth(false);
    void refreshObservability(false);
    void refreshBackendData();
    const intervalMs = Math.max(5, settings.preferences.healthPollSeconds) * 1000;
    const timer = window.setInterval(() => {
      void refreshHealth(false);
      void refreshObservability(false);
      void refreshBackendData();
    }, intervalMs);
    return () => {
      window.clearInterval(timer);
      healthAbortRef.current?.abort();
      telemetryAbortRef.current?.abort();
      backendAbortRef.current?.abort();
    };
  }, [refreshBackendData, refreshHealth, refreshObservability, settings.preferences.healthPollSeconds]);

  const pushActivityAndNotification = useCallback(
    (rec: TransactionRecord) => {
      const severity: ActivityEvent["severity"] =
        rec.paymentStatus === "failed"
          ? "error"
          : rec.paymentStatus === "variance"
            ? "warning"
            : "success";

      const event: ActivityEvent = {
        id: `act-${rec.id}`,
        timestamp: rec.timestamp,
        title:
          rec.paymentStatus === "failed"
            ? `Payment failed (Error ${rec.statusCode || "Network"})`
            : rec.paymentStatus === "variance"
              ? "Warning: Paid amount did not match saved amount"
              : "Live payment succeeded",
        detail: `${rec.txId} · ${rec.merchant} · ₹${rec.charged_inr.toLocaleString("en-IN")}`,
        severity,
        source: "live",
      };
      setLiveActivity((prev) => [event, ...prev].slice(0, 20));

      const shouldNotify =
        (rec.paymentStatus === "variance" && settings.notifications.alertOnSilentMismatch) ||
        (rec.paymentStatus === "failed" && settings.notifications.alertOn5xxErrors) ||
        ((rec.riskLevel === "high" || rec.riskLevel === "critical") &&
          settings.notifications.alertOnHighRiskFraud);

      if (shouldNotify) {
        setNotifications((prev) =>
          [
            {
              id: `n-${rec.id}`,
              title: event.title,
              detail: event.detail,
              time: rec.timestamp,
              severity,
              read: false,
            },
            ...prev,
          ].slice(0, 12)
        );
      }
    },
    [
      settings.notifications.alertOn5xxErrors,
      settings.notifications.alertOnHighRiskFraud,
      settings.notifications.alertOnSilentMismatch,
    ]
  );

  const executePayment = useCallback(
    async (payload: PayPayload, merchantOverride?: string): Promise<TransactionRecord | null> => {
      if (paymentInFlightRef.current) return null;
      paymentInFlightRef.current = true;
      setSubmitting(true);
      try {
        const rec = await submitPayment(payload, merchantOverride);
        setLiveTransactions((prev) => [rec, ...prev]);
        pushActivityAndNotification(rec);
        addToast({
          title:
            rec.paymentStatus === "failed"
              ? `Payment failed (Error ${rec.statusCode || "Network"})`
              : rec.paymentStatus === "variance"
                ? "Mismatch caught! Paid vs Saved differed"
                : "Payment approved & saved!",
          description: `${rec.txId} · ₹${rec.charged_inr.toLocaleString("en-IN")}`,
          tone:
            rec.paymentStatus === "failed"
              ? "error"
              : rec.paymentStatus === "variance"
                ? "warning"
                : "success",
        });
        void refreshHealth(false);
        void refreshBackendData();
        return rec;
      } finally {
        paymentInFlightRef.current = false;
        setSubmitting(false);
      }
    },
    [addToast, pushActivityAndNotification, refreshBackendData, refreshHealth]
  );

  const executeBatchPayments = useCallback(
    async (basePayload: PayPayload): Promise<TransactionRecord[]> => {
      if (paymentInFlightRef.current) return [];
      paymentInFlightRef.current = true;
      setBatchRunning(true);
      try {
        const corridors: Corridor[] = ["upi_collect", "upi_qr", "imps", "card_3ds"];
        const results = await Promise.all(
          Array.from({ length: 5 }, (_, idx) =>
            submitPayment({
              ...basePayload,
              user_id: `usr_${Math.floor(10000 + Math.random() * 89999)}`,
              corridor: corridors[idx % corridors.length],
              customer_email: `customer.${Math.floor(1000 + Math.random() * 8999)}@example.in`,
            })
          )
        );
        const ordered = [...results].reverse();
        setLiveTransactions((prev) => [...ordered, ...prev]);
        ordered.forEach(pushActivityAndNotification);
        const failed = results.filter((r) => r.paymentStatus === "failed").length;
        addToast({
          title: "Sent 5 test payments",
          description: `${results.length - failed} succeeded, ${failed} failed`,
          tone: failed > 0 ? "warning" : "success",
        });
        void refreshHealth(false);
        void refreshBackendData();
        return results;
      } finally {
        paymentInFlightRef.current = false;
        setBatchRunning(false);
      }
    },
    [addToast, pushActivityAndNotification, refreshBackendData, refreshHealth]
  );

  const runFraudEvaluation = useCallback(
    async (payload: FraudScorePayload): Promise<FraudEvaluationRecord> => {
      setFraudScoring(true);
      try {
        const rec = await scoreFraudTransaction(payload);
        setFraudEvaluations((prev) => [rec, ...prev].slice(0, 20));
        addToast({
          title:
            rec.errorDetail !== null
              ? `Fraud check failed (Error ${rec.statusCode || "Offline"})`
              : `Risk score: ${rec.risk_score?.toFixed(3)} (${rec.decision})`,
          description: `${rec.tx_id} · ${rec.durationMs} ms`,
          tone: rec.errorDetail ? "error" : (rec.risk_score ?? 0) >= 0.3 ? "warning" : "success",
        });
        void refreshHealth(false);
        void refreshBackendData();
        return rec;
      } finally {
        setFraudScoring(false);
      }
    },
    [addToast, refreshBackendData, refreshHealth]
  );

  const updateInvestigationStatus = useCallback(
    (idOrTxId: string, nextStatus: InvestigationStatus, note = "") => {
      const targetTx = [...liveTransactions, ...serverTransactions, ...DEMO_TRANSACTIONS].find(
        (t) => t.id === idOrTxId || t.txId === idOrTxId
      );
      const serverCase = targetTx
        ? serverFraudCases.find((c) => c.tx_id === targetTx.txId)
        : serverFraudCases.find((c) => c.tx_id === idOrTxId);

      setInvestigationOverrides((prev) => ({ ...prev, [idOrTxId]: nextStatus }));
      setSelectedTx((cur) =>
        cur && (cur.id === idOrTxId || cur.txId === idOrTxId)
          ? { ...cur, investigationStatus: nextStatus }
          : cur
      );

      if (serverCase && targetTx?.source === "live") {
        void updateFraudCaseStatus(
          serverCase.tx_id,
          nextStatus,
          note,
          settings.profile.name || "Operator"
        ).then((res) => {
          if (res.ok && res.caseRecord) {
            setServerFraudCases((prev) =>
              prev.map((c) => (c.tx_id === res.caseRecord!.tx_id ? res.caseRecord! : c))
            );
            setInvestigationOverrides((prev) => {
              const next = { ...prev };
              delete next[idOrTxId];
              delete next[res.caseRecord!.tx_id];
              return next;
            });
            addToast({
              title: `Marked case as "${nextStatus}" (saved on fraud server)`,
              tone:
                nextStatus === "escalated" ? "error" : nextStatus === "cleared" ? "success" : "info",
            });
          } else {
            addToast({
              title: `Marked case as "${nextStatus}" (saved locally in browser)`,
              tone: "warning",
            });
          }
        });
        return;
      }

      addToast({
        title: `Marked case as "${nextStatus}" (saved in browser)`,
        tone: nextStatus === "escalated" ? "error" : nextStatus === "cleared" ? "success" : "info",
      });
    },
    [
      addToast,
      liveTransactions,
      serverFraudCases,
      serverTransactions,
      settings.profile.name,
    ]
  );

  const reconcileSettlement = useCallback(
    async (
      txId: string,
      resolution: "acknowledged" | "escalated" | "adjusted",
      note: string
    ) => {
      const res = await reconcileBackendSettlement(
        txId,
        resolution,
        note,
        settings.profile.name || "Operator"
      );
      if (res.ok) {
        addToast({
          title: `Settlement ${txId} marked "${resolution}"`,
          tone: "success",
        });
        void refreshBackendData();
      } else {
        addToast({
          title: "Could not save settlement note on ledger server",
          description: "This action only applies to live payments stored in ledger-service.",
          tone: "warning",
        });
      }
    },
    [addToast, refreshBackendData, settings.profile.name]
  );

  const mergedLiveTransactions = useMemo(() => {
    const byTx = new Map<string, TransactionRecord>();
    liveTransactions.forEach((tx) => byTx.set(tx.txId, tx));
    serverTransactions.forEach((srv) => {
      const existing = byTx.get(srv.txId);
      if (!existing) {
        byTx.set(srv.txId, srv);
      } else if (!existing.traceId && srv.traceId) {
        byTx.set(srv.txId, { ...existing, traceId: srv.traceId });
      }
    });
    return Array.from(byTx.values()).sort(
      (a, b) => Date.parse(b.isoTime) - Date.parse(a.isoTime)
    );
  }, [liveTransactions, serverTransactions]);

  const transactions = useMemo(() => {
    const combined = settings.preferences.showDemoBaseline
      ? [...mergedLiveTransactions, ...DEMO_TRANSACTIONS]
      : mergedLiveTransactions;
    const caseByTx = new Map<string, FraudCaseRecord>();
    serverFraudCases.forEach((c) => caseByTx.set(c.tx_id, c));

    return combined.map((tx) => {
      const srvCase = caseByTx.get(tx.txId);
      const srvSettle = serverSettlementMap[tx.txId];
      const overrideStatus = investigationOverrides[tx.id] ?? investigationOverrides[tx.txId];
      return {
        ...tx,
        investigationStatus:
          overrideStatus ?? srvCase?.investigation_status ?? tx.investigationStatus,
        riskReason: srvCase?.reason ?? tx.riskReason,
        traceId: tx.traceId ?? srvCase?.trace_id,
        reconciledNote: srvSettle?.reconciled_note ?? tx.reconciledNote ?? null,
        reconciledResolution:
          srvSettle?.reconciled_resolution ?? tx.reconciledResolution ?? null,
      };
    });
  }, [
    investigationOverrides,
    mergedLiveTransactions,
    serverFraudCases,
    serverSettlementMap,
    settings.preferences.showDemoBaseline,
  ]);

  const activities = useMemo(() => {
    return settings.preferences.showDemoBaseline
      ? [...liveActivity, ...DEMO_ACTIVITY].slice(0, 12)
      : liveActivity.slice(0, 12);
  }, [liveActivity, settings.preferences.showDemoBaseline]);

  const volumeSeries: VolumePoint[] = useMemo(() => {
    if (mergedLiveTransactions.length === 0) return DEMO_VOLUME_SERIES;
    const liveVol = mergedLiveTransactions.reduce((sum, t) => sum + t.charged_inr, 0);
    const liveFail = mergedLiveTransactions.filter((t) => t.paymentStatus === "failed").length;
    if (!settings.preferences.showDemoBaseline) {
      return [
        {
          label: "Live",
          volumeInr: Math.round(liveVol),
          txCount: mergedLiveTransactions.length,
          failedCount: liveFail,
        },
      ];
    }
    return [
      ...DEMO_VOLUME_SERIES.slice(0, 7),
      {
        label: "Live",
        volumeInr: Math.round(liveVol),
        txCount: mergedLiveTransactions.length,
        failedCount: liveFail,
      },
    ];
  }, [mergedLiveTransactions, settings.preferences.showDemoBaseline]);

  const activeFaultMode = useMemo(() => {
    const gw = services.find((s) => s.key === "gateway");
    return gw?.faultMode ?? null;
  }, [services]);

  const alerts: AlertItem[] = useMemo(() => {
    const list: AlertItem[] = [...telemetry.liveAlerts];
    if (activeFaultMode && activeFaultMode !== "normal") {
      list.unshift({
        id: "live-fault-alert",
        name: `Test Fault Active (${activeFaultMode})`,
        severity: "critical",
        state: "firing",
        service: "payment-gateway",
        summary: `Payment Service is currently simulating the "${activeFaultMode}" problem`,
        updatedAt: new Date().toLocaleTimeString("en-IN", { hour12: false }),
        source: "live",
      });
    }
    if (list.length === 0 && settings.preferences.showDemoBaseline) {
      return DEMO_ALERTS;
    }
    return list;
  }, [activeFaultMode, settings.preferences.showDemoBaseline, telemetry.liveAlerts]);

  const incidents: IncidentItem[] = useMemo(() => {
    return settings.preferences.showDemoBaseline ? DEMO_INCIDENTS : [];
  }, [settings.preferences.showDemoBaseline]);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const clearLiveSession = useCallback(() => {
    setLiveTransactions([]);
    setFraudEvaluations([]);
    setLiveActivity([]);
    setSelectedTx(null);
    addToast({ title: "Cleared your live test payments", tone: "info" });
  }, [addToast]);

  const resetDemoInvestigations = useCallback(() => {
    setInvestigationOverrides({});
    addToast({ title: "Restored sample case statuses", tone: "info" });
  }, [addToast]);

  const updateSettings = useCallback((updater: (prev: KuberPaySettings) => KuberPaySettings) => {
    setSettings((prev) => updater(prev));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    addToast({ title: "Settings reset to defaults", tone: "info" });
  }, [addToast]);

  return {
    settings,
    updateSettings,
    resetSettings,
    services,
    healthLoading,
    lastHealthUpdated,
    refreshHealth,
    telemetry,
    telemetryLoading,
    refreshObservability,
    transactions,
    liveTransactionsCount: mergedLiveTransactions.length,
    backendSynced,
    serverFraudCases,
    serverSettlementSummary,
    fraudEvaluations,
    fraudScoring,
    runFraudEvaluation,
    reconcileSettlement,
    refreshBackendData,
    activities,
    volumeSeries,
    alerts,
    incidents,
    activeFaultMode,
    submitting,
    batchRunning,
    executePayment,
    executeBatchPayments,
    updateInvestigationStatus,
    selectedTx,
    setSelectedTx,
    searchQuery,
    setSearchQuery,
    notifications,
    unreadCount: notifications.filter((n) => !n.read).length,
    markAllNotificationsRead,
    clearLiveSession,
    resetDemoInvestigations,
    grafanaReachable,
    grafanaChecking,
    checkGrafana,
    toasts,
    addToast,
    dismissToast,
  };
}
