import { useState } from "react";
import { AppShell } from "./components/layout/AppShell";
import { ErrorBoundary } from "./components/ui/ErrorBoundary";
import { ToastContainer } from "./components/ui/ToastContainer";
import { TransactionDetailDrawer } from "./components/ui/TransactionDetailDrawer";
import { useKuberPayStore } from "./hooks/useKuberPayStore";
import { FraudDetection } from "./pages/FraudDetection";
import { Observability } from "./pages/Observability";
import { Overview } from "./pages/Overview";
import { Payments } from "./pages/Payments";
import { Settings } from "./pages/Settings";
import { Settlements } from "./pages/Settlements";
import { Transactions } from "./pages/Transactions";
import { PageKey } from "./types/kuberpay";

export default function App() {
  const [activePage, setActivePage] = useState<PageKey>("overview");
  const store = useKuberPayStore();

  const fraudService = store.services.find((s) => s.key === "fraud");

  return (
    <>
      <AppShell
        activePage={activePage}
        onSelectPage={setActivePage}
        searchQuery={store.searchQuery}
        onSearchChange={store.setSearchQuery}
        services={store.services}
        notifications={store.notifications}
        unreadCount={store.unreadCount}
        onMarkAllRead={store.markAllNotificationsRead}
        profileName={store.settings.profile.name}
        profileRole={store.settings.profile.role}
      >
        <ErrorBoundary>
          {activePage === "overview" ? (
            <Overview
              transactions={store.transactions}
              liveCount={store.liveTransactionsCount}
              services={store.services}
              healthLoading={store.healthLoading}
              lastHealthUpdated={store.lastHealthUpdated}
              onRefreshHealth={() => void store.refreshHealth(true)}
              volumeSeries={store.volumeSeries}
              activities={store.activities}
              alerts={store.alerts}
              incidents={store.incidents}
              showDemoBaseline={store.settings.preferences.showDemoBaseline}
              onSelectTx={store.setSelectedTx}
              onNavigate={setActivePage}
            />
          ) : null}

          {activePage === "payments" ? (
            <Payments
              transactions={store.transactions}
              defaultCorridor={store.settings.preferences.defaultCorridor}
              defaultTier={store.settings.preferences.defaultTier}
              compactTables={store.settings.appearance.compactTables}
              globalSearch={store.searchQuery}
              submitting={store.submitting}
              batchRunning={store.batchRunning}
              onSubmitPayment={store.executePayment}
              onRunBatch={store.executeBatchPayments}
              onSelectTx={store.setSelectedTx}
              onCopySuccess={(txId) =>
                store.addToast({
                  title: "Copied payment ID",
                  description: txId,
                  tone: "info",
                })
              }
            />
          ) : null}

          {activePage === "transactions" ? (
            <Transactions
              transactions={store.transactions}
              backendSynced={store.backendSynced}
              compactTables={store.settings.appearance.compactTables}
              globalSearch={store.searchQuery}
              onSelectTx={store.setSelectedTx}
              onExportToast={(count) =>
                store.addToast({
                  title: `Downloaded ${count} payments as CSV`,
                  tone: "success",
                })
              }
            />
          ) : null}

          {activePage === "fraud" ? (
            <FraudDetection
              transactions={store.transactions}
              fraudService={fraudService}
              fraudCases={store.serverFraudCases}
              fraudEvaluations={store.fraudEvaluations}
              fraudScoring={store.fraudScoring}
              onScoreFraud={store.runFraudEvaluation}
              globalSearch={store.searchQuery}
              onSelectTx={store.setSelectedTx}
              onUpdateInvestigation={store.updateInvestigationStatus}
            />
          ) : null}

          {activePage === "settlements" ? (
            <Settlements
              transactions={store.transactions}
              backendSynced={store.backendSynced}
              globalSearch={store.searchQuery}
              compactTables={store.settings.appearance.compactTables}
              onSelectTx={store.setSelectedTx}
              onReconcile={(txId, resolution, note) =>
                void store.reconcileSettlement(txId, resolution, note)
              }
            />
          ) : null}

          {activePage === "observability" ? (
            <Observability
              services={store.services}
              healthLoading={store.healthLoading}
              lastHealthUpdated={store.lastHealthUpdated}
              onRefreshHealth={() => void store.refreshHealth(true)}
              telemetry={store.telemetry}
              telemetryLoading={store.telemetryLoading}
              onRefreshTelemetry={() => void store.refreshObservability(true)}
              transactions={store.transactions}
              liveCount={store.liveTransactionsCount}
              activeFaultMode={store.activeFaultMode}
              alerts={store.alerts}
              incidents={store.incidents}
              grafana={store.settings.grafana}
              grafanaReachable={store.grafanaReachable}
              grafanaChecking={store.grafanaChecking}
              onCheckGrafana={() => void store.checkGrafana()}
              onUpdateGrafana={(nextGrafana) =>
                store.updateSettings((prev) => ({ ...prev, grafana: nextGrafana }))
              }
            />
          ) : null}

          {activePage === "settings" ? (
            <Settings
              settings={store.settings}
              liveCount={store.liveTransactionsCount}
              onUpdateSettings={store.updateSettings}
              onResetSettings={store.resetSettings}
              onClearLiveSession={store.clearLiveSession}
              onRestoreDemoBaseline={store.resetDemoInvestigations}
            />
          ) : null}
        </ErrorBoundary>
      </AppShell>

      <TransactionDetailDrawer
        transaction={store.selectedTx}
        onClose={() => store.setSelectedTx(null)}
        onUpdateInvestigation={store.updateInvestigationStatus}
        onCopySuccess={(txId) =>
          store.addToast({ title: "Copied payment ID", description: txId, tone: "info" })
        }
      />

      <ToastContainer toasts={store.toasts} onDismiss={store.dismissToast} />
    </>
  );
}
