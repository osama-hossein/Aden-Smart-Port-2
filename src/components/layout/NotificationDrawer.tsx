import { useEffect, useState } from 'react';
import { BellOff, CheckCheck, Trash2, X } from 'lucide-react';
import { useLocale } from '../../app/providers/LocaleProvider';
import { cn } from '../../lib/utils';

export interface PortNotification {
  id: string;
  titleEn: string;
  titleAr: string;
  detailEn: string;
  detailAr: string;
  timeEn: string;
  timeAr: string;
  severity: 'info' | 'warning' | 'critical';
  read: boolean;
}

interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
  notifications: PortNotification[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
}

export function NotificationDrawer({
  open,
  onClose,
  notifications,
  onMarkRead,
  onMarkAllRead,
  onClearAll,
}: NotificationDrawerProps) {
  const { t, localize } = useLocale();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;
  const visible =
    filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  const severityLabel = (severity: PortNotification['severity']) => {
    if (severity === 'critical') return localize('Hold / Alert', 'تنبيه حرج');
    if (severity === 'warning') return localize('Attention', 'يتطلب متابعة');
    return localize('Notice', 'إشعار');
  };

  const severityTone = (severity: PortNotification['severity']) => {
    if (severity === 'critical') return 'text-status-critical';
    if (severity === 'warning') return 'text-status-warning';
    return 'text-status-info';
  };

  return (
    <div className="fixed inset-0 z-50">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t.notificationsDrawer.title}
        className="fixed inset-y-0 end-0 z-50 flex w-full max-w-md flex-col border-s border-border bg-card text-card-foreground shadow-2xl"
      >
        {/* Drawer Header */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-5">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-foreground">
              {t.notificationsDrawer.title}
            </h2>
            <span className="font-mono text-xs tabular-nums text-primary" dir="ltr">
              {unreadCount} {t.notificationsDrawer.unreadCount}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.notificationsDrawer.close}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Filter & Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
          <div className="inline-flex rounded-md bg-secondary p-0.5">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={cn(
                'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                filter === 'all'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {t.notificationsDrawer.filterAll}
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={cn(
                'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                filter === 'unread'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {t.notificationsDrawer.filterUnread}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onMarkAllRead}
              disabled={unreadCount === 0}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-secondary disabled:opacity-40"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.notificationsDrawer.markAllRead}</span>
            </button>
            <button
              type="button"
              onClick={onClearAll}
              disabled={notifications.length === 0}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.notificationsDrawer.clearAll}</span>
            </button>
          </div>
        </div>

        {/* Notification List */}
        <div className="flex-1 overflow-y-auto divide-y divide-border">
          {visible.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center space-y-2">
              <BellOff className="h-8 w-8 text-muted-foreground/60" aria-hidden="true" />
              <p className="text-sm font-medium text-foreground">
                {t.notificationsDrawer.emptyTitle}
              </p>
              <p className="max-w-xs text-xs text-muted-foreground">
                {t.notificationsDrawer.emptyBody}
              </p>
            </div>
          ) : (
            visible.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onMarkRead(item.id)}
                className={cn(
                  'block w-full px-5 py-4 text-start transition-colors hover:bg-secondary/50',
                  !item.read && 'bg-primary/[0.04]'
                )}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className={cn('font-medium', severityTone(item.severity))}>
                    {severityLabel(item.severity)}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {localize(item.timeEn, item.timeAr)}
                  </span>
                </div>
                <p
                  className={cn(
                    'mt-1 text-sm',
                    item.read ? 'font-normal text-muted-foreground' : 'font-semibold text-foreground'
                  )}
                >
                  {localize(item.titleEn, item.titleAr)}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {localize(item.detailEn, item.detailAr)}
                </p>
              </button>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
