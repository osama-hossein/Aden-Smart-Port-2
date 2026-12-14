import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Anchor,
  Clock,
  Compass,
  FileBarChart,
  Package,
  Radar,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { cn } from '../../lib/utils';
import { formatAdenAstTime, type DashboardDateRange } from './dashboardAnalytics';

interface DashboardHeaderProps {
  dateRange: DashboardDateRange;
  onDateRangeChange: (range: DashboardDateRange) => void;
  scopeMode: 'staff' | 'trader' | 'public';
}

const DATE_RANGES: Array<{
  id: DashboardDateRange;
  labelEn: string;
  labelAr: string;
}> = [
  { id: '7d', labelEn: '7d', labelAr: '7 أيام' },
  { id: '30d', labelEn: '30d', labelAr: '30 يوم' },
  { id: '90d', labelEn: '90d', labelAr: '90 يوم' },
  { id: 'all', labelEn: 'All', labelAr: 'الكل' },
];

export function DashboardHeader({
  dateRange,
  onDateRangeChange,
  scopeMode,
}: DashboardHeaderProps) {
  const { locale, localize } = useLocale();
  const { user, roleDefinition, canAccess } = useAuth();
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const astClock = formatAdenAstTime(now, locale);

  const quickActions = [
    {
      labelEn: 'Port Calls',
      labelAr: 'طلبات الرسو',
      to: '/port-calls',
      icon: Anchor,
      visible: canAccess({ module: 'vessels', anyAction: ['read', 'read_public'] }),
      primary: scopeMode === 'staff',
    },
    {
      labelEn: 'My Shipments',
      labelAr: 'شحناتي',
      to: '/shipments',
      icon: Package,
      visible: scopeMode === 'trader' && canAccess({ module: 'cargo', anyAction: ['read_own'] }),
      primary: scopeMode === 'trader',
    },
    {
      labelEn: 'Clearance',
      labelAr: 'التخليص',
      to: '/clearance',
      icon: ShieldCheck,
      visible: canAccess({ module: 'clearance', anyAction: ['read', 'read_own'] }),
      primary: false,
    },
    {
      labelEn: 'Cargo Tracking',
      labelAr: 'تتبع البضائع',
      to: '/tracking',
      icon: Radar,
      visible: canAccess({ module: 'tracking', anyAction: ['read', 'read_own', 'read_public'] }),
      primary: false,
    },
    {
      labelEn: 'Reports',
      labelAr: 'التقارير',
      to: '/reports',
      icon: FileBarChart,
      visible: canAccess({ internalStaffOnly: true }),
      primary: false,
    },
    {
      labelEn: 'Public Portal',
      labelAr: 'البوابة العامة',
      to: '/portal',
      icon: Compass,
      visible: scopeMode === 'public',
      primary: scopeMode === 'public',
    },
  ].filter((a) => a.visible);

  const scopeNoticeEn =
    scopeMode === 'trader'
      ? `Partner Workspace · Scoped strictly to ${user.departmentEn} records`
      : scopeMode === 'public'
        ? 'Public Information View · Approved Port of Aden schedules & tracking only'
        : 'Port of Aden Operations Command · Simulated Maritime Intelligence';

  const scopeNoticeAr =
    scopeMode === 'trader'
      ? `مساحة الشريك التجاري · عرض مقصور على بيانات ${user.departmentAr}`
      : scopeMode === 'public'
        ? 'العرض العام للميناء · الجداول المعتمدة والتتبع العام فقط'
        : 'مركز القيادة التشغيلية لميناء عدن · محاكاة العمليات البحرية';

  return (
    <section className="space-y-5 border-b border-border pb-6">
      {/* Top Row: Dynamic Welcome + Live Aden AST Clock */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="font-medium text-primary">
              {localize(roleDefinition.labelEn, roleDefinition.labelAr)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{localize(user.departmentEn, user.departmentAr)}</span>
            <span aria-hidden="true">·</span>
            <span>{localize(scopeNoticeEn, scopeNoticeAr)}</span>
          </div>

          <h1 className="text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {localize(
              `Welcome back, ${user.fullNameEn}`,
              `مرحباً، ${user.fullNameAr}`
            )}
          </h1>
        </div>

        {/* Live Aden Local Time (AST / UTC+3) */}
        <div className="flex shrink-0 items-center gap-3 self-start rounded-lg border border-border bg-card px-4 py-2.5">
          <Clock className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-muted-foreground">
                {localize('Aden Time', 'توقيت عدن')}
              </span>
              <span className="font-mono text-[11px] text-primary" dir="ltr">
                AST · UTC+3
              </span>
            </div>
            <div className="flex items-baseline gap-2.5">
              <time
                className="font-mono text-base font-semibold tabular-nums text-foreground"
                dir="ltr"
              >
                {astClock.timeText}
              </time>
              <span className="text-xs text-muted-foreground whitespace-nowrap">
                {astClock.dateText}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Toolbar Row: Date Range Segmented Filter + Quick Action Buttons */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Date Range Filter */}
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
            {localize('Time Window', 'الفترة الزمنية')}
          </span>
          <div
            role="group"
            aria-label={localize('Date range filter', 'تصفية النطاق الزمني')}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary/70 p-1"
          >
            {DATE_RANGES.map((item) => {
              const active = item.id === dateRange;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onDateRangeChange(item.id)}
                  className={cn(
                    'rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'bg-card text-primary shadow-xs border border-border'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {localize(item.labelEn, item.labelAr)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.to}
                to={action.to}
                className={cn(
                  'inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  action.primary
                    ? 'bg-primary text-primary-foreground hover:opacity-90'
                    : 'border border-border bg-card text-foreground hover:bg-secondary'
                )}
              >
                <Icon
                  className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    action.primary ? 'text-primary-foreground' : 'text-primary'
                  )}
                  aria-hidden="true"
                />
                <span>{localize(action.labelEn, action.labelAr)}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
