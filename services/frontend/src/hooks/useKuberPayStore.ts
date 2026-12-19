import { useCallback, useEffect, useMemo, useState } from "react";
import {
  checkAllServicesHealth,
  probeGrafanaReachable,
  submitPayment,
} from "../services/api";
import {
  DEMO_ACTIVITY,
  DEMO_ALERTS,
  DEMO_INCIDENTS,
  DEMO_TRANSACTIONS,
  DEMO_VOLUME_SERIES,
} from "../services/demoData";
import {
  ActivityEvent,
  AlertItem,
  Corridor,
  IncidentItem,
  InvestigationStatus,
  KuberPaySettings,
  NotificationItem,
  PayPayload,
  ServiceStatus,
  TransactionRecord,
  VolumePoint,
} from "../types/kuberpay";

const SETTINGS_STORAGE_KEY = "kuberpay_settings_v1";

const DEFAULT_SETTINGS: KuberPaySettings = {
  profile: {
    name: "Samyak Gedam",
    role: "Payments & Frontend Lead",
    email: "ops@kuberpay.in",
    organization: "KuberPay Clearing Corp (IN-PROD)",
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
  { key: "gateway", label: "payment-gateway", port: ":8011", up: false, latencyMs: null, checkedAt: "—" },
  { key: "ledger", label: "ledger-service", port: ":8012", up: false, latencyMs: null, checkedAt: "—" },
  { key: "fraud", label: "fraud-check", port: ":8013", up: false, latencyMs: null, checkedAt: "—" },
];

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

export function useKuberPayStore() {
  const [settings, setSettings] = useState<KuberPaySettings>(loadSettings);
  const [services, setServices] = useState<ServiceStatus[]>(INITIAL_SERVICES);
  const [healthLoading, setHealthLoading] = useState<boolean>(true);
  const [liveTransactions, setLiveTransactions] = useState<TransactionRecord[]>([]);
  const [demoTransactions, setDemoTransactions] = useState<TransactionRecord[]>(DEMO_TRANSACTIONS);
  const [liveActivity, setLiveActivity] = useState<ActivityEvent[]>([]);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [batchRunning, setBatchRunning] = useState<boolean>(false);
  const [selectedTx, setSelectedTx] = useState<TransactionRecord | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [grafanaReachable, setGrafanaReachable] = useState<boolean | null>(null);
  const [grafanaChecking, setGrafanaChecking] = useState<boolean>(false);

  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: "notif-1",
      title: "Demo baseline loaded",
      detail: "8 representative records are shown alongside live /api/pay executions.",
      time: "12:41",
      severity: "info",
      read: false,
    },
    {
      id: "notif-2",
      title: "Silent mismatch monitor active",
      detail: "Settlement variance detection watches for HTTP 200 charged vs settled deltas.",
      time: "12:38",
      severity: "warning",
      read: false,
    },
  ]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [settings]);

  const refreshHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const next = await checkAllServicesHealth();
      setServices(next);
    } finally {
      setHealthLoading(false);
    }
  }, []);

  const checkGrafana = useCallback(async () => {
    setGrafanaChecking(true);
    try {
      const reachable = await probeGrafanaReachable(settings.grafana.baseUrl);
      setGrafanaReachable(reachable);
    } finally {
      setGrafanaChecking(false);
    }
  }, [settings.grafana.baseUrl]);

  useEffect(() => {
    void refreshHealth();
    const intervalMs = Math.max(5, settings.preferences.healthPollSeconds) * 1000;
    const timer = window.setInterval(() => {
      void refreshHealth();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [refreshHealth, settings.preferences.healthPollSeconds]);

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
            ? `Authorization failed (HTTP ${rec.statusCode || "ERR"})`
            : rec.paymentStatus === "variance"
              ? "Silent HTTP 200 settlement variance"
              : "Live payment settled",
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
    async (payload: PayPayload, merchantOverride?: string): Promise<TransactionRecord> => {
      setSubmitting(true);
      try {
        const rec = await submitPayment(payload, merchantOverride);
        setLiveTransactions((prev) => [rec, ...prev]);
        pushActivityAndNotification(rec);
        void refreshHealth();
        return rec;
      } finally {
        setSubmitting(false);
      }
    },
    [pushActivityAndNotification, refreshHealth]
  );

  const executeBatchPayments = useCallback(
    async (basePayload: PayPayload): Promise<TransactionRecord[]> => {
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
        void refreshHealth();
        return results;
      } finally {
        setBatchRunning(false);
      }
    },
    [pushActivityAndNotification, refreshHealth]
  );

  const updateInvestigationStatus = useCallback(
    (txId: string, nextStatus: InvestigationStatus) => {
      setLiveTransactions((prev) =>
        prev.map((tx) => (tx.id === txId ? { ...tx, investigationStatus: nextStatus } : tx))
      );
      setDemoTransactions((prev) =>
        prev.map((tx) => (tx.id === txId ? { ...tx, investigationStatus: nextStatus } : tx))
      );
      setSelectedTx((cur) =>
        cur && cur.id === txId ? { ...cur, investigationStatus: nextStatus } : cur
      );
    },
    []
  );

  const transactions = useMemo(() => {
    return settings.preferences.showDemoBaseline
      ? [...liveTransactions, ...demoTransactions]
      : liveTransactions;
  }, [demoTransactions, liveTransactions, settings.preferences.showDemoBaseline]);

  const activities = useMemo(() => {
    return settings.preferences.showDemoBaseline
      ? [...liveActivity, ...DEMO_ACTIVITY].slice(0, 12)
      : liveActivity.slice(0, 12);
  }, [liveActivity, settings.preferences.showDemoBaseline]);

  const volumeSeries: VolumePoint[] = useMemo(() => {
    if (liveTransactions.length === 0) return DEMO_VOLUME_SERIES;
    const liveVol = liveTransactions.reduce((sum, t) => sum + t.charged_inr, 0);
    const liveFail = liveTransactions.filter((t) => t.paymentStatus === "failed").length;
    return [
      ...DEMO_VOLUME_SERIES.slice(0, 7),
      {
        label: "Live",
        volumeInr: Math.round(liveVol),
        txCount: liveTransactions.length,
        failedCount: liveFail,
      },
    ];
  }, [liveTransactions]);

  const activeFaultMode = useMemo(() => {
    const gw = services.find((s) => s.key === "gateway");
    return gw?.faultMode ?? null;
  }, [services]);

  const alerts: AlertItem[] = useMemo(() => {
    if (!activeFaultMode || activeFaultMode === "normal") {
      return settings.preferences.showDemoBaseline ? DEMO_ALERTS : [];
    }
    const liveAlert: AlertItem = {
      id: "live-fault-alert",
      name: `FaultModeActive (${activeFaultMode})`,
      severity: "critical",
      state: "firing",
      service: "payment-gateway",
      summary: `Live payment-gateway /health reports active chaos mode: ${activeFaultMode}`,
      updatedAt: new Date().toLocaleTimeString("en-IN", { hour12: false }),
    };
    return [liveAlert, ...(settings.preferences.showDemoBaseline ? DEMO_ALERTS : [])];
  }, [activeFaultMode, settings.preferences.showDemoBaseline]);

  const incidents: IncidentItem[] = useMemo(() => {
    return settings.preferences.showDemoBaseline ? DEMO_INCIDENTS : [];
  }, [settings.preferences.showDemoBaseline]);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const clearLiveSession = useCallback(() => {
    setLiveTransactions([]);
    setLiveActivity([]);
    setSelectedTx(null);
  }, []);

  const updateSettings = useCallback((updater: (prev: KuberPaySettings) => KuberPaySettings) => {
    setSettings((prev) => updater(prev));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  return {
    settings,
    updateSettings,
    resetSettings,
    services,
    healthLoading,
    refreshHealth,
    transactions,
    liveTransactionsCount: liveTransactions.length,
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
    grafanaReachable,
    grafanaChecking,
    checkGrafana,
  };
}
