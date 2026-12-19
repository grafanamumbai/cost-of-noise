import {
  Activity,
  ArrowLeftRight,
  CreditCard,
  Landmark,
  LayoutDashboard,
  Scale,
  Settings,
  ShieldAlert,
  X,
} from "lucide-react";
import { PageKey, ServiceStatus } from "../../types/kuberpay";

interface SidebarProps {
  activePage: PageKey;
  onSelectPage: (page: PageKey) => void;
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  services: ServiceStatus[];
}

export const NAV_ITEMS: Array<{
  key: PageKey;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "payments", label: "Payments", icon: CreditCard },
  { key: "transactions", label: "Transactions", icon: ArrowLeftRight },
  { key: "fraud", label: "Fraud Detection", icon: ShieldAlert },
  { key: "settlements", label: "Settlements", icon: Scale },
  { key: "observability", label: "Observability", icon: Activity },
  { key: "settings", label: "Settings", icon: Settings },
];

export function Sidebar({
  activePage,
  onSelectPage,
  collapsed,
  mobileOpen,
  onCloseMobile,
  services,
}: SidebarProps) {
  const upCount = services.filter((s) => s.up).length;

  const content = (
    <div className="h-full flex flex-col bg-white border-r border-[#D0C4B6]">
      {/* Brand Header */}
      <div className="h-16 px-4 border-b border-[#D0C4B6] flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectPage("overview");
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left min-w-0"
        >
          <div className="h-9 w-9 rounded-md bg-[#88A5C3] text-white flex items-center justify-center shrink-0">
            <Landmark className="h-5 w-5" />
          </div>
          {!collapsed ? (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-base font-semibold tracking-tight text-[#1A2433]">
                  KuberPay
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#F0E4D2] border border-[#D0C4B6] text-[#1C2E40]">
                  INR
                </span>
              </div>
              <p className="text-[11px] text-[#525E6D] truncate">Clearing &amp; Signal Ops</p>
            </div>
          ) : null}
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-md text-[#525E6D] hover:bg-[#F0E4D2]/60"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                onSelectPage(item.key);
                onCloseMobile();
              }}
              title={collapsed ? item.label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                active
                  ? "bg-[#AACDDC]/35 text-[#1A2433] border border-[#88A5C3]/60"
                  : "text-[#525E6D] border border-transparent hover:bg-[#F0E4D2]/55 hover:text-[#1A2433]"
              } ${collapsed ? "justify-center px-2" : ""}`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${active ? "text-[#1C2E40]" : "text-[#88A5C3]"}`}
              />
              {!collapsed ? <span className="truncate">{item.label}</span> : null}
            </button>
          );
        })}
      </nav>

      {/* Cluster Health Footer */}
      <div className="p-3 border-t border-[#D0C4B6] shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectPage("observability");
            onCloseMobile();
          }}
          className={`w-full rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/45 hover:border-[#88A5C3] p-2.5 text-left transition ${
            collapsed ? "flex justify-center" : ""
          }`}
          title="View live service health in Observability"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-medium text-[#1A2433]">
              <span
                className={`h-2 w-2 rounded-full ${
                  upCount === services.length
                    ? "bg-[#27845D]"
                    : upCount > 0
                      ? "bg-[#C58B3C]"
                      : "bg-[#C65B55]"
                }`}
              />
              {!collapsed ? "Backend Mesh" : null}
            </span>
            {!collapsed ? (
              <span className="text-[11px] font-mono text-[#525E6D]">
                {upCount}/{services.length} UP
              </span>
            ) : null}
          </div>
          {!collapsed ? (
            <p className="text-[11px] text-[#525E6D] mt-1">
              Gateway · Ledger · Fraud
            </p>
          ) : null}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? "w-[72px]" : "w-64"
        }`}
      >
        <div className="sticky top-0 h-screen">{content}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#1A2433]/35"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-64 max-w-[85vw] h-full">{content}</div>
        </div>
      ) : null}
    </>
  );
}
