import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Anchor,
  ArrowRight,
  CheckCircle2,
  Clock,
  Info,
  Lock,
  ShieldAlert,
  Ship,
  Waypoints,
} from 'lucide-react';
import { useLocale } from '../../app/providers/LocaleProvider';
import { cn } from '../../lib/utils';
import type {
  Berth,
  ClearanceWorkflow,
  PortCall,
  Vessel,
} from '../../types/database';
import type { DashboardAnalyticsSnapshot } from './dashboardAnalytics';

interface OperationalFeedAndScheduleProps {
  analytics: DashboardAnalyticsSnapshot;
  isLoading: boolean;
}

type ScheduleTabId = 'arrivals' | 'berths' | 'clearances';

function formatAdenStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Aden',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

function getVesselTypeLabel(
  type: Vessel['type'],
  localize: (en: string, ar: string) => string
): string {
  switch (type) {
    case 'container':
      return localize('Container', 'حاويات');
    case 'bulk_carrier':
      return localize('Bulk Carrier', 'صب جاف');
    case 'oil_tanker':
      return localize('Oil Tanker', 'ناقلة نفط');
    case 'lpg_carrier':
      return localize('LPG Carrier', 'ناقلة غاز');
    case 'passenger_ferry':
      return localize('Passenger Ferry', 'عبارة ركاب');
    case 'roro':
      return localize('Ro-Ro', 'دحرجة');
    case 'general_cargo':
      return localize('General Cargo', 'بضائع عامة');
    case 'tug_pilot':
      return localize('Tug / Pilot', 'قطر وإرشاد');
  }
}

function getVesselStatusMeta(
  status: Vessel['status'],
  localize: (en: string, ar: string) => string
) {
  switch (status) {
    case 'berthed':
    case 'cargo_ops':
      return {
        label: status === 'cargo_ops'
          ? localize('Cargo Ops', 'قيد المناولة')
          : localize('Berthed', 'راسية على الرصيف'),
        icon: CheckCircle2,
        colorClass: 'text-status-nominal',
      };
    case 'anchorage':
      return {
        label: localize('At Anchorage', 'بمنطقة المخطاف'),
        icon: Anchor,
        colorClass: 'text-status-warning',
      };
    case 'en_route':
    case 'approaching':
      return {
        label: localize('Approaching', 'في طريق الوصول'),
        icon: Ship,
        colorClass: 'text-status-info',
      };
    case 'departing':
    case 'departed':
      return {
        label: status === 'departing'
          ? localize('Departing', 'تستعد للمغادرة')
          : localize('Departed', 'مغادرة'),
        icon: Clock,
        colorClass: 'text-muted-foreground',
      };
    case 'detained':
      return {
        label: localize('Detained', 'محتجزة'),
        icon: ShieldAlert,
        colorClass: 'text-status-critical',
      };
  }
}

function getPortCallStatusMeta(
  status: PortCall['status'],
  localize: (en: string, ar: string) => string
) {
  switch (status) {
    case 'working_cargo':
      return {
        label: localize('Working Cargo', 'قيد المناولة'),
        icon: CheckCircle2,
        colorClass: 'text-status-nominal',
      };
    case 'berthed':
    case 'ready_to_sail':
      return {
        label: localize('Berthed', 'راسية'),
        icon: Waypoints,
        colorClass: 'text-status-nominal',
      };
    case 'anchored':
      return {
        label: localize('Anchored', 'بالمخطاف'),
        icon: Anchor,
        colorClass: 'text-status-warning',
      };
    case 'confirmed':
    case 'scheduled':
    case 'piloting_in':
      return {
        label: localize('Confirmed ETA', 'وصول مؤكد'),
        icon: Clock,
        colorClass: 'text-status-info',
      };
    default:
      return {
        label: status.replace('_', ' '),
        icon: Info,
        colorClass: 'text-muted-foreground',
      };
  }
}

function getBerthStatusMeta(
  status: Berth['status'],
  localize: (en: string, ar: string) => string
) {
  switch (status) {
    case 'occupied':
      return {
        label: localize('Occupied', 'مشغول'),
        icon: Ship,
        colorClass: 'text-primary',
      };
    case 'reserved':
      return {
        label: localize('Reserved', 'محجوز'),
        icon: Clock,
        colorClass: 'text-status-info',
      };
    case 'available':
      return {
        label: localize('Available', 'متاح'),
        icon: CheckCircle2,
        colorClass: 'text-status-nominal',
      };
    case 'maintenance':
      return {
        label: localize('Maintenance', 'صيانة'),
        icon: AlertTriangle,
        colorClass: 'text-status-warning',
      };
  }
}

function getClearanceStatusMeta(
  status: ClearanceWorkflow['status'],
  localize: (en: string, ar: string) => string
) {
  switch (status) {
    case 'on_hold':
    case 'rejected':
      return {
        label: status === 'rejected'
          ? localize('Rejected', 'مرفوضة')
          : localize('On Hold', 'موقوفة'),
        icon: ShieldAlert,
        colorClass: 'text-status-critical',
      };
    case 'inspection_required':
      return {
        label: localize('Inspection', 'معاينة'),
        icon: AlertTriangle,
        colorClass: 'text-status-warning',
      };
    case 'awaiting_payment':
      return {
        label: localize('Payment Due', 'بانتظار السداد'),
        icon: Clock,
        colorClass: 'text-status-warning',
      };
    case 'initiated':
    case 'document_review':
      return {
        label: localize('In Review', 'قيد المراجعة'),
        icon: Info,
        colorClass: 'text-status-info',
      };
    case 'approved':
    case 'released':
      return {
        label: localize('Cleared', 'مفرج عنها'),
        icon: CheckCircle2,
        colorClass: 'text-status-nominal',
      };
  }
}

export function OperationalFeedAndSchedule({
  analytics,
  isLoading,
}: OperationalFeedAndScheduleProps) {
  const { localize } = useLocale();
  const [activeTab, setActiveTab] = useState<ScheduleTabId>('arrivals');

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="h-[340px] animate-pulse rounded-lg border border-border bg-card lg:col-span-5" />
          <div className="h-[340px] animate-pulse rounded-lg border border-border bg-card lg:col-span-7" />
        </div>
        <div className="h-[260px] animate-pulse rounded-lg border border-border bg-card" />
      </div>
    );
  }

  const isPublic = analytics.scopeMode === 'public';

  const tabs: Array<{ id: ScheduleTabId; labelEn: string; labelAr: string; count: number }> = [
    {
      id: 'arrivals',
      labelEn: 'Upcoming Arrivals',
      labelAr: 'الوصول المرتقب',
      count: analytics.upcomingArrivals.length,
    },
    {
      id: 'berths',
      labelEn: 'Berth Assignments',
      labelAr: 'تخصيص الأرصفة',
      count: analytics.berthAssignments.length,
    },
    {
      id: 'clearances',
      labelEn: 'Pending Clearances',
      labelAr: 'التخليص المعلق',
      count: analytics.pendingClearances.length,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Operational Feed + Tabbed Schedule/Queues */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Live-style Operational Activity Feed */}
        <article className="flex flex-col rounded-lg border border-border bg-card p-5 lg:col-span-5 min-w-0">
          <header className="mb-4 flex items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                {localize('Operational Activity Feed', 'سجل النشاط التشغيلي')}
              </h3>
              <p className="text-xs text-muted-foreground">
                {analytics.scopeMode === 'trader'
                  ? localize('Updates scoped to your consignments', 'تحديثات خاصة بشحنات مؤسستك')
                  : isPublic
                    ? localize('Approved public container milestones', 'مراحل التتبع العامة المعتمدة')
                    : localize('Recent port events & clearance checkpoints', 'أحدث أحداث الميناء والتخليص الجمركي')}
              </p>
            </div>
            <span className="font-mono text-[11px] text-primary" dir="ltr">
              {analytics.activityFeed.length}
            </span>
          </header>

          {analytics.activityFeed.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-10 text-center text-xs text-muted-foreground">
              {localize(
                'No operational events match your current scope.',
                'لا توجد أحداث تشغيلية ضمن صلاحية العرض الحالية.'
              )}
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {analytics.activityFeed.slice(0, 5).map((item) => {
                const SeverityIcon =
                  item.severity === 'critical'
                    ? ShieldAlert
                    : item.severity === 'warning'
                      ? AlertTriangle
                      : item.severity === 'nominal'
                        ? CheckCircle2
                        : Info;
                const iconClass =
                  item.severity === 'critical'
                    ? 'text-status-critical'
                    : item.severity === 'warning'
                      ? 'text-status-warning'
                      : item.severity === 'nominal'
                        ? 'text-status-nominal'
                        : 'text-status-info';

                return (
                  <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                    <Link
                      to={item.targetRoute}
                      className="group block rounded-md p-1.5 -mx-1.5 transition-colors hover:bg-secondary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="flex items-start gap-2.5">
                        <SeverityIcon
                          className={cn('mt-0.5 h-4 w-4 shrink-0', iconClass)}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono font-medium text-primary" dir="ltr">
                              {item.reference}
                            </span>
                            <time
                              className="font-mono tabular-nums text-muted-foreground"
                              dir="ltr"
                            >
                              {formatAdenStamp(item.timestamp)} AST
                            </time>
                          </div>
                          <p className="text-xs leading-relaxed text-foreground group-hover:text-primary transition-colors">
                            {localize(item.summaryEn, item.summaryAr)}
                          </p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {item.actorName}
                          </p>
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </article>

        {/* Tabbed Schedule & Queues */}
        <article className="flex flex-col rounded-lg border border-border bg-card p-5 lg:col-span-7 min-w-0">
          <header className="mb-4 flex flex-col gap-3 border-b border-border pb-3">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                {localize('Schedule & Operational Queues', 'الجدول التشغيلي وقوائم الانتظار')}
              </h3>
              <p className="text-xs text-muted-foreground">
                {localize(
                  'Live berth windows, vessel ETA queue, and customs clearance holds',
                  'مواعيد وصول السفن وتخصيص الأرصفة ومعاملات التخليص'
                )}
              </p>
            </div>

            <div
              role="tablist"
              aria-label={localize('Operational queues', 'قوائم الانتظار التشغيلية')}
              className="inline-flex flex-wrap items-center gap-1 rounded-md border border-border bg-secondary/70 p-1 self-start"
            >
              {tabs.map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    id={`dash-tab-${tab.id}`}
                    aria-selected={selected}
                    aria-controls={`dash-panel-${tab.id}`}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      selected
                        ? 'bg-card text-primary shadow-xs border border-border'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <span>{localize(tab.labelEn, tab.labelAr)}</span>
                    <span
                      className="font-mono text-[11px] tabular-nums text-muted-foreground"
                      dir="ltr"
                    >
                      ({tab.count})
                    </span>
                  </button>
                );
              })}
            </div>
          </header>

          {/* Tab Panel 1: Upcoming Arrivals */}
          {activeTab === 'arrivals' && (
            <div
              role="tabpanel"
              id="dash-panel-arrivals"
              aria-labelledby="dash-tab-arrivals"
              className="overflow-x-auto"
            >
              {analytics.upcomingArrivals.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  {localize('No upcoming arrivals found.', 'لا توجد رحلات وصول مرتقبة.')}
                </p>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-2 pe-3 text-start font-medium">
                        {localize('Vessel / Call', 'السفينة / النداء')}
                      </th>
                      <th className="py-2 px-3 text-start font-medium">
                        {localize('Origin', 'ميناء المغادرة')}
                      </th>
                      <th className="py-2 px-3 text-start font-medium">
                        {localize('Terminal · Berth', 'المحطة · الرصيف')}
                      </th>
                      <th className="py-2 px-3 text-start font-medium">
                        {localize('ETA (AST)', 'الوصول المتوقع')}
                      </th>
                      <th className="py-2 ps-3 text-start font-medium">
                        {localize('Status', 'الحالة')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {analytics.upcomingArrivals.map((row) => {
                      const statusMeta = getPortCallStatusMeta(row.status, localize);
                      const StatusIcon = statusMeta.icon;
                      return (
                        <tr key={row.id} className="hover:bg-secondary/30">
                          <td className="py-2.5 pe-3">
                            <p className="font-medium text-foreground">{row.vesselName}</p>
                            <p className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                              {row.callReference} · {row.voyageNumber}
                            </p>
                          </td>
                          <td className="py-2.5 px-3 text-muted-foreground">
                            {localize(row.originEn, row.originAr)}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-foreground" dir="ltr">
                            {row.terminalCode}
                            {row.berthCode ? ` · ${row.berthCode}` : ''}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-foreground" dir="ltr">
                            {formatAdenStamp(row.eta)}
                          </td>
                          <td className="py-2.5 ps-3">
                            <span className={cn('inline-flex items-center gap-1.5 font-medium', statusMeta.colorClass)}>
                              <StatusIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{statusMeta.label}</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Tab Panel 2: Berth Assignments */}
          {activeTab === 'berths' && (
            <div
              role="tabpanel"
              id="dash-panel-berths"
              aria-labelledby="dash-tab-berths"
              className="overflow-x-auto"
            >
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-2 pe-3 text-start font-medium">
                      {localize('Berth', 'الرصيف')}
                    </th>
                    <th className="py-2 px-3 text-start font-medium">
                      {localize('Assigned Vessel', 'السفينة المخصصة')}
                    </th>
                    <th className="py-2 px-3 text-start font-medium">
                      {localize('Max Draft / Cranes', 'الغطس / الرافعات')}
                    </th>
                    <th className="py-2 ps-3 text-start font-medium">
                      {localize('Status', 'الحالة')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {analytics.berthAssignments.map((berth) => {
                    const statusMeta = getBerthStatusMeta(berth.status, localize);
                    const StatusIcon = statusMeta.icon;
                    return (
                      <tr key={berth.id} className="hover:bg-secondary/30">
                        <td className="py-2.5 pe-3">
                          <p className="font-medium text-foreground">
                            {localize(berth.nameEn, berth.nameAr)}
                          </p>
                          <p className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                            {berth.terminalCode} · {berth.berthCode}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 text-foreground">
                          {berth.currentVesselName ? (
                            <span>{berth.currentVesselName}</span>
                          ) : (
                            <span className="text-muted-foreground">
                              {localize('Open for allocation', 'جاهز للتخصيص')}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-muted-foreground" dir="ltr">
                          {berth.maxDraftMeters.toFixed(1)} m · {berth.gantryCranesCount}{' '}
                          {localize('STS', 'رافعة')}
                        </td>
                        <td className="py-2.5 ps-3">
                          <span className={cn('inline-flex items-center gap-1.5 font-medium', statusMeta.colorClass)}>
                            <StatusIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{statusMeta.label}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Tab Panel 3: Pending Clearances */}
          {activeTab === 'clearances' && (
            <div
              role="tabpanel"
              id="dash-panel-clearances"
              aria-labelledby="dash-tab-clearances"
              className="overflow-x-auto"
            >
              {isPublic ? (
                <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-border bg-secondary/25 px-6 py-10 text-center">
                  <Lock className="mb-2 h-5 w-5 text-muted-foreground" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">
                    {localize(
                      'Customs Clearance Queue Restricted',
                      'قائمة التخليص الجمركي مقيدة'
                    )}
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                    {localize(
                      'Clearance workflows, customs holds, and port dues require Trader or Port Staff permissions.',
                      'تتطلب معاملات التخليص والرسوم صلاحيات التاجر أو موظفي الميناء.'
                    )}
                  </p>
                </div>
              ) : analytics.pendingClearances.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  {localize(
                    'All visible clearance workflows are finalized.',
                    'جميع معاملات التخليص المرئية مكتملة.'
                  )}
                </p>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-2 pe-3 text-start font-medium">
                        {localize('Clearance / B/L', 'المعاملة / البوليصة')}
                      </th>
                      <th className="py-2 px-3 text-start font-medium">
                        {localize('Consignee', 'المستورد')}
                      </th>
                      <th className="py-2 px-3 text-start font-medium">
                        {localize('Payable (USD)', 'الرسوم (دولار)')}
                      </th>
                      <th className="py-2 ps-3 text-start font-medium">
                        {localize('Status', 'الحالة')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {analytics.pendingClearances.map((clr) => {
                      const statusMeta = getClearanceStatusMeta(clr.status, localize);
                      const StatusIcon = statusMeta.icon;
                      return (
                        <tr key={clr.id} className="hover:bg-secondary/30">
                          <td className="py-2.5 pe-3">
                            <Link
                              to="/clearance"
                              className="font-mono font-medium text-primary hover:underline"
                              dir="ltr"
                            >
                              {clr.referenceCode}
                            </Link>
                            <p className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                              {clr.billOfLadingNumber}
                            </p>
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="text-foreground">
                              {localize(clr.consigneeNameEn, clr.consigneeNameAr)}
                            </p>
                            {clr.holdReasonEn && (
                              <p className="text-[11px] text-muted-foreground line-clamp-1">
                                {localize(clr.holdReasonEn, clr.holdReasonAr ?? clr.holdReasonEn)}
                              </p>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-foreground" dir="ltr">
                            ${clr.totalPayableUsd.toLocaleString()} ·{' '}
                            <span
                              className={
                                clr.isPaid ? 'text-status-nominal' : 'text-status-warning'
                              }
                            >
                              {clr.isPaid ? localize('Paid', 'مسدد') : localize('Due', 'مستحق')}
                            </span>
                          </td>
                          <td className="py-2.5 ps-3">
                            <span className={cn('inline-flex items-center gap-1.5 font-medium', statusMeta.colorClass)}>
                              <StatusIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{statusMeta.label}</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </article>
      </div>

      {/* Recent Vessels Operational Data Table */}
      <article className="rounded-lg border border-border bg-card p-5">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              {localize('Recent Vessels Operational Ledger', 'سجل حركة السفن التشغيلية')}
            </h3>
            <p className="text-xs text-muted-foreground">
              {analytics.scopeMode === 'trader'
                ? localize(
                    'Vessels carrying your company shipments into Port of Aden',
                    'السفن الناقلة لشحنات مؤسستك إلى ميناء عدن'
                  )
                : isPublic
                  ? localize(
                      'Publicly scheduled vessels operating at Port of Aden terminals',
                      'السفن المدرجة في الجدول العام لمحطات ميناء عدن'
                    )
                  : localize(
                      'Active commercial vessels alongside, anchored, or approaching Aden outer channel',
                      'السفن التجارية النشطة على الأرصفة أو في المخطاف وقناة الاقتراب'
                    )}
            </p>
          </div>
          <Link
            to="/vessels"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>{localize('Open Vessel Registry', 'سجل السفن الكامل')}</span>
            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </header>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th className="py-2.5 pe-3 text-start font-medium">
                  {localize('IMO', 'رقم IMO')}
                </th>
                <th className="py-2.5 px-3 text-start font-medium">
                  {localize('Vessel & Carrier', 'السفينة والخط الملاحي')}
                </th>
                <th className="py-2.5 px-3 text-start font-medium">
                  {localize('Type', 'النوع')}
                </th>
                <th className="py-2.5 px-3 text-start font-medium">
                  {localize('Berth / Position', 'الرصيف / الموقع')}
                </th>
                <th className="py-2.5 px-3 text-start font-medium">
                  {localize('LOA · Max Draft', 'الطول · الغاطس')}
                </th>
                <th className="py-2.5 ps-3 text-start font-medium">
                  {localize('Operational Status', 'الحالة التشغيلية')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {analytics.recentVessels.map((vessel) => {
                const statusMeta = getVesselStatusMeta(vessel.status, localize);
                const StatusIcon = statusMeta.icon;
                return (
                  <tr key={vessel.id} className="hover:bg-secondary/30">
                    <td className="py-2.5 pe-3 font-mono tabular-nums text-muted-foreground" dir="ltr">
                      {vessel.imoNumber}
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-medium text-foreground">
                        {localize(vessel.name, vessel.nameAr ?? vessel.name)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">{vessel.carrierName}</p>
                    </td>
                    <td className="py-2.5 px-3 text-foreground">
                      {getVesselTypeLabel(vessel.type, localize)}
                    </td>
                    <td className="py-2.5 px-3 text-foreground">
                      {vessel.berthCode ? (
                        <span className="font-mono" dir="ltr">
                          {vessel.berthCode}
                        </span>
                      ) : vessel.status === 'anchorage' ? (
                        localize('Outer Anchorage', 'المخطاف الخارجي')
                      ) : (
                        localize('Approach Channel', 'قناة الاقتراب')
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-muted-foreground" dir="ltr">
                      {vessel.lengthOverallMeters} m · {vessel.maxDraftMeters.toFixed(1)} m
                    </td>
                    <td className="py-2.5 ps-3">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 font-medium',
                          statusMeta.colorClass
                        )}
                      >
                        <StatusIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{statusMeta.label}</span>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
}
