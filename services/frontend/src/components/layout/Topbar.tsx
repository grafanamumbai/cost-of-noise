import { useEffect, useRef, useState } from "react";
import {
  Bell,
  ChevronRight,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
} from "lucide-react";
import { NotificationItem, PageKey } from "../../types/kuberpay";
import { NAV_ITEMS } from "./Sidebar";

interface TopbarProps {
  activePage: PageKey;
  onSelectPage: (page: PageKey) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenMobile: () => void;
  notifications: NotificationItem[];
  unreadCount: number;
  onMarkAllRead: () => void;
  profileName: string;
  profileRole: string;
}

export function Topbar({
  activePage,
  onSelectPage,
  searchQuery,
  onSearchChange,
  collapsed,
  onToggleCollapse,
  onOpenMobile,
  notifications,
  unreadCount,
  onMarkAllRead,
  profileName,
  profileRole,
}: TopbarProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === "Escape") {
        setNotifOpen(false);
      }
    };
    const onOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onOutside);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onOutside);
    };
  }, []);

  const pageMeta = NAV_ITEMS.find((n) => n.key === activePage) ?? NAV_ITEMS[0];
  const initials = profileName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 h-16 bg-white border-b border-[#D0C4B6] px-4 sm:px-6 flex items-center justify-between gap-4">
      {/* Left: Toggle + Breadcrumbs + Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Open navigation menu"
          className="lg:hidden kp-press p-2 rounded-md border border-[#D0C4B6] text-[#1A2433] hover:border-[#88A5C3]"
        >
          <Menu className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden lg:inline-flex kp-press p-2 rounded-md border border-[#D0C4B6] text-[#525E6D] hover:text-[#1A2433] hover:border-[#88A5C3]"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1 text-[11px] text-[#525E6D]">
            <button
              type="button"
              onClick={() => onSelectPage("overview")}
              className="hover:text-[#1A2433] transition-colors"
            >
              KuberPay
            </button>
            <ChevronRight className="h-3 w-3 text-[#D0C4B6]" />
            <span className="truncate font-medium text-[#88A5C3]">{pageMeta.label}</span>
          </div>
          <h1 className="text-base sm:text-lg font-semibold tracking-tight text-[#1A2433] truncate">
            {pageMeta.label}
          </h1>
        </div>
      </div>

      {/* Right: Search + Notifications + Profile */}
      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        <div className="relative hidden md:block w-60 lg:w-72">
          <Search className="h-3.5 w-3.5 text-[#525E6D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search payment ID or shop... ( / )"
            aria-label="Search payments"
            className="w-full rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/30 pl-8 pr-7 py-1.5 text-xs text-[#1A2433] placeholder:text-[#525E6D] focus:outline-none focus:bg-white focus:border-[#88A5C3] transition"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#525E6D] hover:text-[#1A2433]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        {/* Notifications */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((o) => !o)}
            aria-label="Notifications"
            aria-expanded={notifOpen}
            className="kp-press relative p-2 rounded-md border border-[#D0C4B6] bg-white text-[#525E6D] hover:text-[#1A2433] hover:border-[#88A5C3]"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 ? (
              <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#C65B55] text-white text-[10px] font-mono flex items-center justify-center">
                {unreadCount}
              </span>
            ) : null}
          </button>

          {notifOpen ? (
            <div className="animate-kp-pop absolute right-0 mt-2 w-80 max-w-[90vw] rounded-lg border border-[#D0C4B6] bg-white z-40 overflow-hidden shadow-md">
              <div className="px-3.5 py-2.5 border-b border-[#D0C4B6] bg-[#F0E4D2]/40 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#1A2433]">
                  Recent Updates
                </span>
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="text-[11px] font-medium text-[#1C2E40] hover:underline"
                >
                  Mark all read
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-[#D0C4B6]/60">
                {notifications.length === 0 ? (
                  <p className="p-4 text-xs text-[#525E6D] text-center">No updates yet.</p>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`p-3 text-xs transition-colors ${
                        n.read ? "bg-white" : "bg-[#AACDDC]/18"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#1A2433]">{n.title}</span>
                        <span className="font-mono text-[10px] text-[#525E6D]">{n.time}</span>
                      </div>
                      <p className="text-[#525E6D] mt-0.5 leading-snug">{n.detail}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : null}
        </div>

        {/* Profile Pill */}
        <button
          type="button"
          onClick={() => onSelectPage("settings")}
          className="kp-press flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-md border border-[#D0C4B6] bg-white hover:border-[#88A5C3]"
        >
          <div className="h-7 w-7 rounded bg-[#88A5C3] text-white text-xs font-semibold flex items-center justify-center">
            {initials || "KP"}
          </div>
          <div className="hidden sm:block text-left leading-tight">
            <div className="text-xs font-semibold text-[#1A2433]">{profileName}</div>
            <div className="text-[10px] text-[#525E6D]">{profileRole}</div>
          </div>
        </button>
      </div>
    </header>
  );
}
