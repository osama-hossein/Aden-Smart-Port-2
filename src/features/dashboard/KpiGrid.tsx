import { Link } from 'react-router-dom';
import {
  Anchor,
  ArrowUpRight,
  Box,
  Briefcase,
  Navigation,
  Package,
  Scale,
  ShieldAlert,
  Ship,
  Waypoints,
} from 'lucide-react';
import { useLocale } from '../../app/providers/LocaleProvider';
import { cn } from '../../lib/utils';
import { AnimatedCounter } from './AnimatedCounter';
import type { DashboardKpiItem } from './dashboardAnalytics';

interface KpiGridProps {
  kpis: DashboardKpiItem[];
  isLoading: boolean;
}

const KPI_ICONS: Record<DashboardKpiItem['id'], typeof Ship> = {
  total_active_vessels: Ship,
  expected_arrivals: Anchor,
  vessels_alongside: Waypoints,
  departed_vessels: Navigation,
  active_shipments: Package,
  total_containers: Box,
  cargo_volume_mt: Scale,
  pending_clearance: ShieldAlert,
  active_traders: Briefcase,
  available_berths: Waypoints,
};

const TONE_ICON_CLASS: Record<DashboardKpiItem['tone'], string> = {
  gold: 'text-primary',
  nominal: 'text-status-nominal',
  warning: 'text-status-warning',
  critical: 'text-status-critical',
  info: 'text-status-info',
  neutral: 'text-muted-foreground',
};

export function KpiGrid({ kpis, isLoading }: KpiGridProps) {
  const { localize } = useLocale();

  if (isLoading) {
    return (
      <section
        aria-label={localize('Key performance indicators', 'مؤشرات الأداء الرئيسية')}
        className="grid grid-cols-2 gap-3.5 md:grid-cols-3 lg:grid-cols-5"
      >
        {Array.from({ length: 10 }).map((_, idx) => (
          <div
            key={idx}
            className="h-[118px] animate-pulse rounded-lg border border-border bg-card p-4"
          />
        ))}
      </section>
    );
  }

  return (
    <section
      aria-label={localize('Key performance indicators', 'مؤشرات الأداء الرئيسية')}
      className="grid grid-cols-2 gap-3.5 md:grid-cols-3 lg:grid-cols-5"
    >
      {kpis.map((item) => {
        const Icon = KPI_ICONS[item.id];
        return (
          <Link
            key={item.id}
            to={item.to}
            className="group flex min-h-[118px] flex-col justify-between rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-secondary/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Icon
                  className={cn('h-4 w-4 shrink-0', TONE_ICON_CLASS[item.tone])}
                  aria-hidden="true"
                />
                <span className="text-xs font-medium leading-snug text-muted-foreground">
                  {localize(item.labelEn, item.labelAr)}
                </span>
              </div>
              <ArrowUpRight
                className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5"
                aria-hidden="true"
              />
            </div>

            <div className="my-2 flex items-baseline gap-1.5">
              {item.restrictedToPublic ? (
                <span className="font-mono text-lg font-semibold text-muted-foreground" dir="ltr">
                  —
                </span>
              ) : (
                <>
                  <AnimatedCounter
                    value={item.value}
                    decimals={item.decimals ?? 0}
                    className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-foreground"
                  />
                  {(item.unitEn || item.unitAr) && (
                    <span className="text-xs font-medium text-muted-foreground">
                      {localize(item.unitEn ?? '', item.unitAr ?? '')}
                    </span>
                  )}
                </>
              )}
            </div>

            <p className="truncate text-[11px] text-muted-foreground">
              {localize(item.sublabelEn, item.sublabelAr)}
            </p>
          </Link>
        );
      })}
    </section>
  );
}
