import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider';
import { OperationsCopilotDrawer } from '../../features/copilot/OperationsCopilotDrawer';
import { GlobalSearchModal } from './GlobalSearchModal';
import { NotificationDrawer, type PortNotification } from './NotificationDrawer';
import { Sidebar } from './Sidebar';
import { TopHeader } from './TopHeader';

const SIDEBAR_STORAGE_KEY = 'aden-port-sidebar-collapsed';

const INITIAL_NOTIFICATIONS: PortNotification[] = [
  {
    id: 'ntf-01',
    titleEn: 'Berth ACT-B1 cleared for MV Aden Horizon',
    titleAr: 'الرصيف ACT-B1 جاهز لاستقبال السفينة أفق عدن',
    detailEn: 'Pilot boarding scheduled at 08:30 UTC · 2 tugs assigned (Simulated).',
    detailAr: 'صعود المرشد مجدول الساعة 08:30 UTC · تم تخصيص قاطرتين (محاكاة).',
    timeEn: '12m ago',
    timeAr: 'منذ 12 د',
    severity: 'info',
    read: false,
  },
  {
    id: 'ntf-02',
    titleEn: 'Customs hold placed on B/L ADN-26-0884',
    titleAr: 'تم وضع قيد جمركي على بوليصة الشحن ADN-26-0884',
    detailEn: 'Physical inspection requested for container MAEU 7710293 at Bay 04.',
    detailAr: 'مطلوب معاينة ميدانية للحاوية MAEU 7710293 في ساحة الفحص 04.',
    timeEn: '38m ago',
    timeAr: 'منذ 38 د',
    severity: 'critical',
    read: false,
  },
  {
    id: 'ntf-03',
    titleEn: 'Reefer temperature drift alert · Block C2',
    titleAr: 'تنبيه تغير حرارة حاوية مبردة · قطاع C2',
    detailEn: 'Container MSCU 4829104 reading -16.4°C vs -18.0°C setpoint.',
    detailAr: 'القراءة الحالية للحاوية MSCU 4829104 هي -16.4°م مقابل -18.0°م.',
    timeEn: '1h ago',
    timeAr: 'منذ ساعة',
    severity: 'warning',
    read: false,
  },
  {
    id: 'ntf-04',
    titleEn: 'Manifest MNF-26041 verified by Documentation',
    titleAr: 'تم اعتماد قائمة الشحن MNF-26041 من التوثيق',
    detailEn: '142 containers and 1,840 MT general cargo reconciled with zero discrepancies.',
    detailAr: 'تمت مطابقة 142 حاوية و1,840 طن من البضائع العامة دون فروقات.',
    timeEn: '3h ago',
    timeAr: 'منذ 3 ساعات',
    severity: 'info',
    read: true,
  },
];

function readInitialCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
}

export function AppShell() {
  const { t } = useLocale();
  const [collapsed, setCollapsed] = useState<boolean>(readInitialCollapsed);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] =
    useState<PortNotification[]>(INITIAL_NOTIFICATIONS);

  useEffect(() => {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setCopilotOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const handleClearAll = () => {
    setNotifications([]);
  };

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeader
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenCopilot={() => setCopilotOpen(true)}
          onOpenNotifications={() => setNotificationsOpen(true)}
          unreadCount={unreadCount}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>

        <footer className="border-t border-border px-4 py-4 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{t.brand.name}</span>
            <span>{t.brand.simulationNotice}</span>
          </div>
        </footer>
      </div>

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <OperationsCopilotDrawer
        open={copilotOpen}
        onOpen={() => setCopilotOpen(true)}
        onClose={() => setCopilotOpen(false)}
      />
      <NotificationDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        notifications={notifications}
        onMarkRead={handleMarkRead}
        onMarkAllRead={handleMarkAllRead}
        onClearAll={handleClearAll}
      />
    </div>
  );
}
