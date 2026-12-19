import { ReactNode, useState } from "react";
import { NotificationItem, PageKey, ServiceStatus } from "../../types/kuberpay";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

interface AppShellProps {
  activePage: PageKey;
  onSelectPage: (page: PageKey) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  services: ServiceStatus[];
  notifications: NotificationItem[];
  unreadCount: number;
  onMarkAllRead: () => void;
  profileName: string;
  profileRole: string;
  children: ReactNode;
}

export function AppShell({
  activePage,
  onSelectPage,
  searchQuery,
  onSearchChange,
  services,
  notifications,
  unreadCount,
  onMarkAllRead,
  profileName,
  profileRole,
  children,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-[#F0E4D2] text-[#1A2433] overflow-x-hidden">
      <Sidebar
        activePage={activePage}
        onSelectPage={onSelectPage}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        services={services}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <Topbar
          activePage={activePage}
          onSelectPage={onSelectPage}
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((c) => !c)}
          onOpenMobile={() => setMobileOpen(true)}
          notifications={notifications}
          unreadCount={unreadCount}
          onMarkAllRead={onMarkAllRead}
          profileName={profileName}
          profileRole={profileRole}
        />

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          <div key={activePage} className="animate-kp-fade space-y-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
