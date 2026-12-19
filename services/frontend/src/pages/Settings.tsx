import { useState } from "react";
import { Bell, Check, Palette, RotateCcw, Sliders, Trash2, User } from "lucide-react";
import { CORRIDOR_OPTIONS } from "../services/api";
import { Corridor, KuberPaySettings, MerchantTier } from "../types/kuberpay";

interface SettingsProps {
  settings: KuberPaySettings;
  liveCount: number;
  onUpdateSettings: (updater: (prev: KuberPaySettings) => KuberPaySettings) => void;
  onResetSettings: () => void;
  onClearLiveSession: () => void;
}

const PALETTE_SWATCHES = [
  { name: "Primary", hex: "#88A5C3" },
  { name: "Secondary", hex: "#AACDDC" },
  { name: "Cream", hex: "#F0E4D2" },
  { name: "Taupe", hex: "#D0C4B6" },
  { name: "White", hex: "#FFFFFF" },
];

export function Settings({
  settings,
  liveCount,
  onUpdateSettings,
  onResetSettings,
  onClearLiveSession,
}: SettingsProps) {
  const [savedNotice, setSavedNotice] = useState(false);

  const flashSaved = () => {
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1600);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Action Header */}
      <div className="bg-white border border-[#D0C4B6] rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[#525E6D]">
          Preferences persist automatically in browser <code className="font-mono">localStorage</code>.
        </div>
        <div className="flex items-center gap-2">
          {savedNotice ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#27845D]">
              <Check className="h-3.5 w-3.5" /> Saved
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => {
              onClearLiveSession();
              flashSaved();
            }}
            disabled={liveCount === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D0C4B6] bg-white hover:border-[#C65B55] text-xs font-medium text-[#1A2433] disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5 text-[#C65B55]" />
            Clear Live Session ({liveCount})
          </button>
          <button
            type="button"
            onClick={() => {
              onResetSettings();
              flashSaved();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/40 hover:bg-[#F0E4D2] text-xs font-medium text-[#1A2433]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
        </div>
      </div>

      {/* 1. Profile */}
      <section className="bg-white border border-[#D0C4B6] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex items-center gap-2">
          <User className="h-4 w-4 text-[#88A5C3]" />
          <h2 className="text-sm font-semibold text-[#1A2433]">Operator Profile</h2>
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
              onChange={(e) => {
                onUpdateSettings((p) => ({
                  ...p,
                  profile: { ...p.profile, name: e.target.value },
                }));
                flashSaved();
              }}
              className="w-full rounded-md border border-[#D0C4B6] px-3 py-1.5 text-sm focus:outline-none focus:border-[#88A5C3]"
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
              onChange={(e) => {
                onUpdateSettings((p) => ({
                  ...p,
                  profile: { ...p.profile, role: e.target.value },
                }));
                flashSaved();
              }}
              className="w-full rounded-md border border-[#D0C4B6] px-3 py-1.5 text-sm focus:outline-none focus:border-[#88A5C3]"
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
              onChange={(e) => {
                onUpdateSettings((p) => ({
                  ...p,
                  profile: { ...p.profile, email: e.target.value },
                }));
                flashSaved();
              }}
              className="w-full rounded-md border border-[#D0C4B6] px-3 py-1.5 text-sm focus:outline-none focus:border-[#88A5C3]"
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
              onChange={(e) => {
                onUpdateSettings((p) => ({
                  ...p,
                  profile: { ...p.profile, organization: e.target.value },
                }));
                flashSaved();
              }}
              className="w-full rounded-md border border-[#D0C4B6] px-3 py-1.5 text-sm focus:outline-none focus:border-[#88A5C3]"
            />
          </div>
        </div>
      </section>

      {/* 2. Preferences */}
      <section className="bg-white border border-[#D0C4B6] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex items-center gap-2">
          <Sliders className="h-4 w-4 text-[#88A5C3]" />
          <h2 className="text-sm font-semibold text-[#1A2433]">Clearing &amp; Data Preferences</h2>
        </div>
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="pref-corridor" className="block text-xs font-medium text-[#525E6D] mb-1">
                Default Payment Method
              </label>
              <select
                id="pref-corridor"
                value={settings.preferences.defaultCorridor}
                onChange={(e) => {
                  onUpdateSettings((p) => ({
                    ...p,
                    preferences: {
                      ...p.preferences,
                      defaultCorridor: e.target.value as Corridor,
                    },
                  }));
                  flashSaved();
                }}
                className="w-full rounded-md border border-[#D0C4B6] bg-white px-2.5 py-1.5 text-sm focus:outline-none focus:border-[#88A5C3]"
              >
                {CORRIDOR_OPTIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="pref-tier" className="block text-xs font-medium text-[#525E6D] mb-1">
                Default Merchant Tier
              </label>
              <select
                id="pref-tier"
                value={settings.preferences.defaultTier}
                onChange={(e) => {
                  onUpdateSettings((p) => ({
                    ...p,
                    preferences: {
                      ...p.preferences,
                      defaultTier: e.target.value as MerchantTier,
                    },
                  }));
                  flashSaved();
                }}
                className="w-full rounded-md border border-[#D0C4B6] bg-white px-2.5 py-1.5 text-sm focus:outline-none focus:border-[#88A5C3]"
              >
                <option value="retail">Retail</option>
                <option value="enterprise">Enterprise</option>
                <option value="smb">SMB</option>
              </select>
            </div>

            <div>
              <label htmlFor="pref-poll" className="block text-xs font-medium text-[#525E6D] mb-1">
                Health Poll Interval (sec)
              </label>
              <input
                id="pref-poll"
                type="number"
                min={5}
                max={120}
                value={settings.preferences.healthPollSeconds}
                onChange={(e) => {
                  onUpdateSettings((p) => ({
                    ...p,
                    preferences: {
                      ...p.preferences,
                      healthPollSeconds: Math.max(5, Number(e.target.value) || 15),
                    },
                  }));
                  flashSaved();
                }}
                className="w-full rounded-md border border-[#D0C4B6] px-3 py-1.5 text-sm font-mono focus:outline-none focus:border-[#88A5C3]"
              />
            </div>
          </div>

          <label className="flex items-start justify-between gap-4 pt-3 border-t border-[#D0C4B6]/60 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-[#1A2433]">
                Include Clearly Badged Demo Baseline Records
              </div>
              <div className="text-xs text-[#525E6D]">
                When disabled, tables show only live transactions submitted via POST /api/pay.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.preferences.showDemoBaseline}
              onChange={(e) => {
                onUpdateSettings((p) => ({
                  ...p,
                  preferences: { ...p.preferences, showDemoBaseline: e.target.checked },
                }));
                flashSaved();
              }}
              className="mt-1 h-4 w-4 accent-[#88A5C3]"
            />
          </label>
        </div>
      </section>

      {/* 3. Notification Settings */}
      <section className="bg-white border border-[#D0C4B6] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex items-center gap-2">
          <Bell className="h-4 w-4 text-[#88A5C3]" />
          <h2 className="text-sm font-semibold text-[#1A2433]">Notification Settings</h2>
        </div>
        <div className="p-5 space-y-3 divide-y divide-[#D0C4B6]/60">
          {[
            {
              key: "alertOnSilentMismatch" as const,
              title: "Silent Settlement Mismatch Alerts",
              desc: "Raise in-app notification when HTTP 200 charged_inr differs from settled_inr.",
            },
            {
              key: "alertOn5xxErrors" as const,
              title: "Gateway / Fraud 5xx Rejections",
              desc: "Notify immediately on HTTP 502, 503, or 504 payment failures.",
            },
            {
              key: "alertOnHighRiskFraud" as const,
              title: "High & Critical Fraud Scores",
              desc: "Flag transactions classified as high or critical risk in topbar notifications.",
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
                onChange={(e) => {
                  onUpdateSettings((p) => ({
                    ...p,
                    notifications: { ...p.notifications, [item.key]: e.target.checked },
                  }));
                  flashSaved();
                }}
                className="mt-1 h-4 w-4 accent-[#88A5C3]"
              />
            </label>
          ))}
        </div>
      </section>

      {/* 4. Appearance */}
      <section className="bg-white border border-[#D0C4B6] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex items-center gap-2">
          <Palette className="h-4 w-4 text-[#88A5C3]" />
          <h2 className="text-sm font-semibold text-[#1A2433]">Appearance &amp; Design Tokens</h2>
        </div>
        <div className="p-5 space-y-4">
          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-[#1A2433]">Compact Ledger Tables</div>
              <div className="text-xs text-[#525E6D]">
                Tighten row padding across Payments, Transactions, and Settlements tables.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.appearance.compactTables}
              onChange={(e) => {
                onUpdateSettings((p) => ({
                  ...p,
                  appearance: { ...p.appearance, compactTables: e.target.checked },
                }));
                flashSaved();
              }}
              className="mt-1 h-4 w-4 accent-[#88A5C3]"
            />
          </label>

          <div className="pt-3 border-t border-[#D0C4B6]/60">
            <div className="text-xs font-semibold text-[#1A2433] mb-2">
              Active KuberPay Palette
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {PALETTE_SWATCHES.map((sw) => (
                <div
                  key={sw.hex}
                  className="rounded-md border border-[#D0C4B6] overflow-hidden bg-white"
                >
                  <div className="h-10 border-b border-[#D0C4B6]/70" style={{ backgroundColor: sw.hex }} />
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
    </div>
  );
}
