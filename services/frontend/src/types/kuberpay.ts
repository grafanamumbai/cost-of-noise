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

export interface PayPayload {
  user_id: string;
  amount_inr: number;
  corridor: Corridor;
  merchant_tier: MerchantTier;
  customer_email: string;
  card_last4: string;
}

export interface PaySuccessResponse {
  status: string;
  tx_id: string;
  charged_inr: number;
  settled_inr: number;
  corridor: string;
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
  source: "live" | "demo";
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
