import { useState } from "react";
import {
  Bell,
  Database,
  Palette,
  RotateCcw,
  Sliders,
  Trash2,
  User,
} from "lucide-react";
import { CORRIDOR_OPTIONS } from "../services/api";
import { Corridor, KuberPaySettings, MerchantTier } from "../types/kuberpay";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { Dropdown, DropdownOption } from "../components/ui/Dropdown";
import { PageHeader } from "../components/ui/PageHeader";
import { Tabs } from "../components/ui/Tabs";

interface SettingsProps {
  settings: KuberPaySettings;
  liveCount: number;
  onUpdateSettings: (updater: (prev: KuberPaySettings) => KuberPaySettings) => void;
  onResetSettings: () => void;
  onClearLiveSession: () => void;
  onRestoreDemoBaseline: () => void;
}

type SettingsTab = "all" | "profile" | "preferences" | "notifications" | "display" | "demo";

const PALETTE_SWATCHES = [
  { name: "Dusty Blue", hex: "#88A5C3" },
  { name: "Soft Blue", hex: "#AACDDC" },
  { name: "Warm Cream", hex: "#F0E4D2" },
  { name: "Warm Taupe", hex: "#D0C4B6" },
  { name: "White", hex: "#FFFFFF" },
];

const CORRIDOR_SELECT: Array<DropdownOption<Corridor>> = CORRIDOR_OPTIONS.map((c) => ({
  value: c.id,
  label: c.label,
  hint: c.hint,
}));

const TIER_SELECT: Array<DropdownOption<MerchantTier>> = [
  { value: "retail", label: "Small Shop" },
  { value: "enterprise", label: "Large Company" },
  { value: "smb", label: "Growing Business" },
];

export function Settings({
  settings,
  liveCount,
  onUpdateSettings,
  onResetSettings,
  onClearLiveSession,
  onRestoreDemoBaseline,
}: SettingsProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>("all");
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const show = (tab: Exclude<SettingsTab, "all">) =>
    activeTab === "all" || activeTab === tab;

  return (
    <div className="space-y-6 max-w-5xl">
      <PageHeader
        title="Settings"
        subtitle="Manage your name, default payment choices, alert popups, and demo sample controls."
        metaText="Saved in this browser"
        actions={
          <>
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              disabled={liveCount === 0}
              className="kp-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D0C4B6] bg-white hover:border-[#C65B55] text-xs font-medium text-[#1A2433] disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5 text-[#C65B55]" />
              Clear My Live Payments ({liveCount})
            </button>
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="kp-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/50 hover:bg-[#F0E4D2] text-xs font-medium text-[#1A2433]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset All Settings
            </button>
          </>
        }
      />

      <Tabs
        value={activeTab}
        onChange={setActiveTab}
        items={[
          { key: "all", label: "All" },
          { key: "profile", label: "Your Profile" },
          { key: "preferences", label: "Payment Defaults" },
          { key: "notifications", label: "Alert Popups" },
          { key: "display", label: "Look & Feel" },
          { key: "demo", label: "Demo Data" },
        ]}
      />

      {/* 1. Operator Profile */}
      {show("profile") ? (
        <section className="kp-card overflow-hidden animate-kp-fade">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex items-center gap-2">
            <User className="h-4 w-4 text-[#88A5C3]" />
            <h3 className="text-sm font-semibold text-[#1A2433]">Your Profile</h3>
          </div>
          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-medium text-[#525E6D] mb-1">
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                value={settings.profile.name}
                onChange={(e) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    profile: { ...p.profile, name: e.target.value },
                  }))
                }
                className="w-full rounded-md border border-[#D0C4B6] px-3 py-2 text-sm focus:outline-none focus:border-[#88A5C3]"
              />
            </div>
            <div>
              <label htmlFor="prof-role" className="block text-xs font-medium text-[#525E6D] mb-1">
                Role
              </label>
              <input
                id="prof-role"
                type="text"
                value={settings.profile.role}
                onChange={(e) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    profile: { ...p.profile, role: e.target.value },
                  }))
                }
                className="w-full rounded-md border border-[#D0C4B6] px-3 py-2 text-sm focus:outline-none focus:border-[#88A5C3]"
              />
            </div>
            <div>
              <label htmlFor="prof-email" className="block text-xs font-medium text-[#525E6D] mb-1">
                Work Email
              </label>
              <input
                id="prof-email"
                type="email"
                value={settings.profile.email}
                onChange={(e) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    profile: { ...p.profile, email: e.target.value },
                  }))
                }
                className="w-full rounded-md border border-[#D0C4B6] px-3 py-2 text-sm focus:outline-none focus:border-[#88A5C3]"
              />
            </div>
            <div>
              <label htmlFor="prof-org" className="block text-xs font-medium text-[#525E6D] mb-1">
                Organization
              </label>
              <input
                id="prof-org"
                type="text"
                value={settings.profile.organization}
                onChange={(e) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    profile: { ...p.profile, organization: e.target.value },
                  }))
                }
                className="w-full rounded-md border border-[#D0C4B6] px-3 py-2 text-sm focus:outline-none focus:border-[#88A5C3]"
              />
            </div>
          </div>
        </section>
      ) : null}

      {/* 2. Application Preferences */}
      {show("preferences") ? (
        <section className="kp-card overflow-hidden animate-kp-fade">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#88A5C3]" />
            <h3 className="text-sm font-semibold text-[#1A2433]">Default Payment Options</h3>
          </div>
          <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#525E6D] mb-1">
                Default Payment Method
              </label>
              <Dropdown
                size="md"
                value={settings.preferences.defaultCorridor}
                options={CORRIDOR_SELECT}
                onChange={(next) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    preferences: { ...p.preferences, defaultCorridor: next },
                  }))
                }
                ariaLabel="Default payment method"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#525E6D] mb-1">
                Default Shop Size
              </label>
              <Dropdown
                size="md"
                value={settings.preferences.defaultTier}
                options={TIER_SELECT}
                onChange={(next) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    preferences: { ...p.preferences, defaultTier: next },
                  }))
                }
                ariaLabel="Default shop size"
              />
            </div>

            <div>
              <label htmlFor="pref-poll" className="block text-xs font-medium text-[#525E6D] mb-1">
                Refresh Health Every (sec)
              </label>
              <input
                id="pref-poll"
                type="number"
                min={5}
                max={120}
                value={settings.preferences.healthPollSeconds}
                onChange={(e) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    preferences: {
                      ...p.preferences,
                      healthPollSeconds: Math.max(5, Number(e.target.value) || 15),
                    },
                  }))
                }
                className="w-full rounded-md border border-[#D0C4B6] px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#88A5C3]"
              />
            </div>
          </div>
        </section>
      ) : null}

      {/* 3. Notification Settings */}
      {show("notifications") ? (
        <section className="kp-card overflow-hidden animate-kp-fade">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#88A5C3]" />
            <h3 className="text-sm font-semibold text-[#1A2433]">Alert Popups</h3>
          </div>
          <div className="p-5 space-y-3 divide-y divide-[#D0C4B6]/60">
            {[
              {
                key: "alertOnSilentMismatch" as const,
                title: "Warn on Hidden Money Mismatches",
                desc: "Show a popup when a customer paid ₹12,000, but our ledger saved a different amount.",
              },
              {
                key: "alertOn5xxErrors" as const,
                title: "Warn When a Payment Fails",
                desc: "Show a popup right away when the payment or fraud server returns an error.",
              },
              {
                key: "alertOnHighRiskFraud" as const,
                title: "Warn on Risky Payments",
                desc: "Add high-risk payments to the topbar bell menu for quick review.",
              },
            ].map((item, idx) => (
              <label
                key={item.key}
                className={`flex items-start justify-between gap-4 cursor-pointer ${
                  idx > 0 ? "pt-3" : ""
                }`}
              >
                <div>
                  <div className="text-xs font-semibold text-[#1A2433]">{item.title}</div>
                  <div className="text-xs text-[#525E6D]">{item.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.notifications[item.key]}
                  onChange={(e) =>
                    onUpdateSettings((p) => ({
                      ...p,
                      notifications: { ...p.notifications, [item.key]: e.target.checked },
                    }))
                  }
                  className="mt-1 h-4 w-4 accent-[#88A5C3]"
                />
              </label>
            ))}
          </div>
        </section>
      ) : null}

      {/* 4. Display Preferences */}
      {show("display") ? (
        <section className="kp-card overflow-hidden animate-kp-fade">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex items-center gap-2">
            <Palette className="h-4 w-4 text-[#88A5C3]" />
            <h3 className="text-sm font-semibold text-[#1A2433]">Look &amp; Feel</h3>
          </div>
          <div className="p-5 space-y-4">
            <label className="flex items-start justify-between gap-4 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-[#1A2433]">Compact Tables</div>
                <div className="text-xs text-[#525E6D]">
                  Fit more payment rows on screen at once.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.appearance.compactTables}
                onChange={(e) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    appearance: { ...p.appearance, compactTables: e.target.checked },
                  }))
                }
                className="mt-1 h-4 w-4 accent-[#88A5C3]"
              />
            </label>

            <div className="pt-3 border-t border-[#D0C4B6]/60">
              <div className="text-xs font-semibold text-[#1A2433] mb-2">
                KuberPay Brand Palette
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {PALETTE_SWATCHES.map((sw) => (
                  <div
                    key={sw.hex}
                    className="rounded-md border border-[#D0C4B6] overflow-hidden bg-white"
                  >
                    <div
                      className="h-10 border-b border-[#D0C4B6]/70"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="px-2.5 py-1.5">
                      <div className="text-[11px] font-semibold text-[#1A2433]">{sw.name}</div>
                      <div className="text-[10px] font-mono text-[#525E6D]">{sw.hex}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* 5. Demo Configuration */}
      {show("demo") ? (
        <section className="kp-card overflow-hidden animate-kp-fade">
          <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex items-center gap-2">
            <Database className="h-4 w-4 text-[#88A5C3]" />
            <h3 className="text-sm font-semibold text-[#1A2433]">Demo Data Controls</h3>
          </div>
          <div className="p-5 space-y-4">
            <label className="flex items-start justify-between gap-4 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-[#1A2433]">
                  Show Sample Demo Payments
                </div>
                <div className="text-xs text-[#525E6D]">
                  When turned off, charts and tables show only real payments you made right now.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.preferences.showDemoBaseline}
                onChange={(e) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    preferences: { ...p.preferences, showDemoBaseline: e.target.checked },
                  }))
                }
                className="mt-1 h-4 w-4 accent-[#88A5C3]"
              />
            </label>

            <div className="pt-3 border-t border-[#D0C4B6]/60 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#525E6D]">
                Reset the sample fraud review marks back to how they started.
              </div>
              <button
                type="button"
                onClick={onRestoreDemoBaseline}
                className="kp-press px-3 py-1.5 rounded-md border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-xs font-medium text-[#1A2433]"
              >
                Reset Sample Cases
              </button>
            </div>
          </div>
        </section>
      ) : null}

      <ConfirmDialog
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={onClearLiveSession}
        title="Clear Your Live Payments?"
        description={`This clears ${liveCount} live payment(s) from this browser view so you can start a fresh demo.`}
        confirmLabel="Clear Now"
        tone="danger"
      />

      <ConfirmDialog
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={onResetSettings}
        title="Reset All Settings?"
        description="Puts your profile, default payment options, alerts, and Grafana address back to their starting values."
        confirmLabel="Reset Everything"
        tone="primary"
      />
    </div>
  );
}
