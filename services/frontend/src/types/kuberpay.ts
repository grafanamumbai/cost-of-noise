export type PageKey =
  | "overview"
  | "payments"
  | "transactions"
  | "fraud"
  | "settlements"
  | "observability"
  | "settings";

export type Corridor = "upi_collect" | "upi_qr" | "imps" | "card_3ds";
export type MerchantTier = "retail" | "enterprise" | "smb";

export type PaymentStatus = "success" | "variance" | "failed" | "pending";
export type RiskLevel = "low" | "medium" | "high" | "critical";
export type InvestigationStatus = "cleared" | "monitoring" | "flagged" | "escalated";
export type SettlementStatus = "settled" | "pending" | "failed" | "mismatch";
export type DateRangePreset = "all" | "15m" | "1h" | "today" | "custom";

export type SortField = "timestamp" | "charged_inr" | "durationMs" | "paymentStatus";
export type SortDirection = "asc" | "desc";

export interface PayPayload {
  user_id: string;
  amount_inr: number;
  corridor: Corridor;
  merchant_tier: MerchantTier;
  merchant?: string;
  customer_email: string;
  card_last4: string;
}

export interface PaySuccessResponse {
  status: string;
  tx_id: string;
  charged_inr: number;
  settled_inr: number;
  corridor: string;
  merchant?: string;
  merchant_tier?: MerchantTier;
  risk_score?: number;
  risk_level?: RiskLevel;
  risk_decision?: string;
  mismatch?: boolean;
  duration_ms?: number;
  trace_id?: string;
  timestamp_iso?: string;
}

export interface FraudScorePayload {
  tx_id: string;
  user_id: string;
  amount_inr: number;
  simulate_timeout: boolean;
  merchant?: string;
  corridor?: string;
}

export interface FraudScoreResponse {
  tx_id: string;
  case_id?: string;
  risk_score: number;
  risk_level?: RiskLevel;
  decision: string;
  investigation_status?: InvestigationStatus;
  reason?: string;
  trace_id?: string;
}

export interface FraudEvaluationRecord {
  id: string;
  tx_id: string;
  user_id: string;
  amount_inr: number;
  simulate_timeout: boolean;
  risk_score: number | null;
  decision: string | null;
  statusCode: number;
  durationMs: number;
  errorDetail: string | null;
  timestamp: string;
  source: "live";
}

export interface TransactionRecord {
  id: string;
  txId: string;
  timestamp: string;
  isoTime: string;
  merchant: string;
  user_id: string;
  corridor: Corridor;
  merchant_tier: MerchantTier;
  charged_inr: number;
  settled_inr: number | null;
  statusCode: number;
  paymentStatus: PaymentStatus;
  settlementStatus: SettlementStatus;
  durationMs: number;
  riskScore: number;
  riskLevel: RiskLevel;
  investigationStatus: InvestigationStatus;
  riskReason: string;
  errorDetail: string | null;
  traceId?: string;
  reconciledNote?: string | null;
  reconciledResolution?: "acknowledged" | "escalated" | "adjusted" | null;
  source: "live" | "demo";
}

export interface FraudCaseHistoryItem {
  timestamp: string;
  from_status: string | null;
  to_status: InvestigationStatus;
  actor: string;
  note: string;
}

export interface FraudCaseRecord {
  case_id: string;
  tx_id: string;
  user_id: string;
  merchant: string;
  corridor: string;
  amount_inr: number;
  risk_score: number;
  risk_level: RiskLevel;
  decision: string;
  investigation_status: InvestigationStatus;
  reason: string;
  trace_id: string;
  created_at: string;
  updated_at: string;
  history: FraudCaseHistoryItem[];
}

export interface SettlementSummary {
  total_records: number;
  matched_count: number;
  mismatch_count: number;
  total_charged_inr: number;
  total_settled_inr: number;
  total_variance_inr: number;
  reconciled_ratio_pct: number;
}

export interface ServiceStatus {
  key: "gateway" | "ledger" | "fraud";
  label: string;
  port: string;
  up: boolean;
  latencyMs: number | null;
  meta?: string;
  faultMode?: string;
  checkedAt: string;
}

export interface InvoiceItem {
  id: string;
  sku: string;
  merchant: string;
  title: string;
  subtitle: string;
  amount_inr: number;
  corridor: Corridor;
  merchant_tier: MerchantTier;
}

export interface VolumePoint {
  label: string;
  volumeInr: number;
  txCount: number;
  failedCount: number;
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  title: string;
  detail: string;
  severity: "info" | "success" | "warning" | "error";
  source: "live" | "demo";
}

export interface AlertItem {
  id: string;
  name: string;
  severity: "critical" | "warning" | "info";
  state: "firing" | "resolved" | "pending";
  service: string;
  summary: string;
  updatedAt: string;
  source?: "live" | "demo";
}

export interface IncidentItem {
  id: string;
  title: string;
  service: string;
  faultMode: string;
  impact: string;
  status: "active" | "mitigated";
  startedAt: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  severity: "info" | "success" | "warning" | "error";
  read: boolean;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: "info" | "success" | "warning" | "error";
}

export interface DemoLogSample {
  id: string;
  level: "ERROR" | "WARN" | "INFO" | "DEBUG";
  service: string;
  traceId: string;
  message: string;
  piiMasked: boolean;
  timestamp: string;
}

export interface DemoTracePolicy {
  policy: string;
  condition: string;
  retentionRate: string;
  tone: "success" | "warning" | "error" | "primary";
}

export interface LiveTempoTraceSummary {
  traceID: string;
  rootServiceName: string;
  rootTraceName: string;
  durationMs: number;
  startTimeUnixNano: string;
}

export interface LiveTelemetrySnapshot {
  fetchedAt: string;
  prometheusConnected: boolean;
  lokiConnected: boolean;
  tempoConnected: boolean;
  requestRatePerSec: number | null;
  errorRatePct: number | null;
  p95LatencyMs: number | null;
  activeSeries: number | null;
  logBytesPerSec: number | null;
  liveAlerts: AlertItem[];
  liveLogs: DemoLogSample[];
  liveTraces: LiveTempoTraceSummary[];
}

export interface GrafanaIntegrationConfig {
  baseUrl: string;
  costDashboardUid: string;
  fintechDashboardUid: string;
  embedEnabled: boolean;
}

export interface KuberPaySettings {
  profile: {
    name: string;
    role: string;
    email: string;
    organization: string;
  };
  preferences: {
    defaultCorridor: Corridor;
    defaultTier: MerchantTier;
    healthPollSeconds: number;
    showDemoBaseline: boolean;
  };
  notifications: {
    alertOnSilentMismatch: boolean;
    alertOn5xxErrors: boolean;
    alertOnHighRiskFraud: boolean;
  };
  appearance: {
    compactTables: boolean;
    highContrastMono: boolean;
  };
  grafana: GrafanaIntegrationConfig;
}
