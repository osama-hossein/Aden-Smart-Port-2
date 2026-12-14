import {
  Anchor,
  ArrowUpRight,
  BarChart3,
  Box,
  Briefcase,
  Building2,
  ClipboardCheck,
  Compass,
  Container as ContainerIcon,
  FileBarChart,
  FileCheck2,
  FileSpreadsheet,
  Flame,
  Globe2,
  History,
  Lock,
  MapPin,
  Package,
  Route,
  ShieldAlert,
  Ship,
  Snowflake,
  Sparkles,
  Truck,
  UserCheck,
  Warehouse,
} from 'lucide-react';
import { useLocale } from '../../app/providers/LocaleProvider';
import { cn } from '../../lib/utils';
import type {
  ContainerCargoSummary,
  CopilotActionTrigger,
  CopilotRecommendedAction,
  CopilotStructuredBrief,
  FreightCostBreakdown,
  VesselBreakdownSummary,
} from './copilotTypes';

function formatUsd(val: number): string {
  return `$${Math.round(val).toLocaleString('en-US')}`;
}

export function StructuredBriefCard({
  brief,
  onTrigger,
  isPermissionDenied = false,
}: {
  brief: CopilotStructuredBrief;
  onTrigger?: (action: CopilotRecommendedAction) => void;
  isPermissionDenied?: boolean;
}) {
  const { localize } = useLocale();

  const primaryHeading =
    brief.sectionTitles?.primaryHeading ??
    localize('Live Fleet Brief', 'ملخص البيانات المباشرة');
  const insightHeading =
    brief.sectionTitles?.insightHeading ??
    localize('Operational Insight', 'الرؤية التشغيلية');
  const actionsHeading =
    brief.sectionTitles?.actionsHeading ??
    localize('Recommended Next Actions', 'الخطوات التشغيلية الموصى بها');

  return (
    <div
      className={cn(
        'space-y-3 rounded-lg border p-3.5 text-xs',
        isPermissionDenied
          ? 'border-status-warning/50 bg-status-warning/5'
          : 'border-border bg-card'
      )}
    >
      {/* 1. Primary Context Heading */}
      <div>
        <div
          className={cn(
            'flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em]',
            isPermissionDenied ? 'text-status-warning' : 'text-primary'
          )}
        >
          {isPermissionDenied && <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />}
          <span>{primaryHeading}</span>
        </div>
        <p className="mt-1 leading-relaxed text-foreground">{brief.dataBrief}</p>
      </div>

      {/* 2. Secondary Insight Heading */}
      <div className="border-t border-border/70 pt-2.5">
        <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {insightHeading}
        </div>
        <p className="mt-1 leading-relaxed text-muted-foreground">
          {brief.operationalAndCostInsight}
        </p>
      </div>

      {/* 3. Recommended Next Actions (Interactive Clickable Action Buttons) */}
      {brief.recommendedNextActions.length > 0 && (
        <div className="border-t border-border/70 pt-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-status-nominal">
            {actionsHeading}
          </div>
          <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {brief.recommendedNextActions.map((action) => {
              const Icon = getActionIcon(action.kind);
              const isPrimary = action.emphasis === 'primary';
              return (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => onTrigger?.(action)}
                  className={cn(
                    'group flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-start text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isPrimary
                      ? 'border-primary/60 bg-primary/12 text-foreground hover:bg-primary/20'
                      : 'border-border bg-background text-foreground hover:border-primary/50 hover:bg-secondary'
                  )}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Icon
                      className={cn(
                        'h-3.5 w-3.5 shrink-0',
                        isPrimary ? 'text-primary' : 'text-muted-foreground group-hover:text-primary'
                      )}
                      aria-hidden="true"
                    />
                    <span className="truncate">{action.label}</span>
                  </span>
                  <ArrowUpRight
                    className="h-3 w-3 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary rtl:-scale-x-100"
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function FleetBreakdownCard({ summary }: { summary: VesselBreakdownSummary }) {
  const { localize, locale } = useLocale();

  return (
    <div className="space-y-3 rounded-lg border border-border bg-surface-sunken/40 p-3.5 text-xs">
      {/* Top KPI strip */}
      <div className="grid grid-cols-4 gap-2">
        <div className="rounded-md border border-border bg-card p-2">
          <div className="text-[10px] text-muted-foreground">
            {localize('In Port', 'في الميناء')}
          </div>
          <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-primary" dir="ltr">
            {summary.totalInPort}
          </div>
        </div>
        <div className="rounded-md border border-border bg-card p-2">
          <div className="text-[10px] text-muted-foreground">
            {localize('Berthed / Ops', 'راسية / عمليات')}
          </div>
          <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-status-nominal" dir="ltr">
            {summary.statusBreakdown.berthed + summary.statusBreakdown.cargoOps}
          </div>
        </div>
        <div className="rounded-md border border-border bg-card p-2">
          <div className="text-[10px] text-muted-foreground">
            {localize('Anchorage / Inbound', 'المخطاف / القادمة')}
          </div>
          <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-status-warning" dir="ltr">
            {summary.statusBreakdown.anchorage +
              summary.statusBreakdown.approaching +
              summary.statusBreakdown.enRoute}
          </div>
        </div>
        <div className="rounded-md border border-border bg-card p-2">
          <div className="text-[10px] text-muted-foreground">
            {localize('Free Berths', 'أرصفة متاحة')}
          </div>
          <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-foreground" dir="ltr">
            {summary.availableBerths.length}
          </div>
        </div>
      </div>

      {/* Classification by Type, Origins, Flag States */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded-md border border-border bg-card p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {localize('By Vessel Type', 'حسب نوع السفينة')}
          </div>
          <div className="mt-1.5 space-y-1">
            {summary.byType.map((item) => (
              <div key={item.type} className="flex items-center justify-between gap-2">
                <span className="truncate text-foreground">
                  {locale === 'ar' ? item.labelAr : item.labelEn}
                </span>
                <span className="font-mono font-semibold tabular-nums text-primary" dir="ltr">
                  {item.count}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-md border border-border bg-card p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {localize('Origin Ports', 'موانئ المغادرة')}
          </div>
          <div className="mt-1.5 space-y-1">
            {summary.originPorts.slice(0, 4).map((orig) => (
              <div key={orig.code} className="flex items-center justify-between gap-2">
                <span className="truncate text-foreground">
                  {locale === 'ar' ? orig.nameAr : orig.nameEn}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
                  {orig.code} · {orig.count}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-md border border-border bg-card p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {localize('Flag States', 'دول العلم')}
          </div>
          <div className="mt-1.5 space-y-1">
            {summary.flagStates.slice(0, 4).map((flag) => (
              <div key={flag.code} className="flex items-center justify-between gap-2">
                <span className="truncate text-foreground">
                  {locale === 'ar' ? flag.nameAr : flag.nameEn}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
                  {flag.code} · {flag.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Compact Vessel Roster Table */}
      <div className="overflow-x-auto rounded-md border border-border bg-card">
        <table className="w-full border-collapse text-start text-[11px]">
          <thead>
            <tr className="whitespace-nowrap border-b border-border bg-secondary/40 text-[10px] uppercase text-muted-foreground">
              <th className="px-2.5 py-1.5 text-start">{localize('Vessel', 'السفينة')}</th>
              <th className="px-2 py-1.5 text-start">{localize('Type', 'النوع')}</th>
              <th className="px-2 py-1.5 text-start">{localize('Origin', 'المنشأ')}</th>
              <th className="px-2.5 py-1.5 text-start">{localize('Berth / Status', 'الرصيف / الحالة')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {summary.vessels.slice(0, 5).map((v) => (
              <tr key={v.id}>
                <td className="px-2.5 py-1.5">
                  <div className="font-semibold text-foreground">
                    {locale === 'ar' ? v.nameAr ?? v.name : v.name}
                  </div>
                  <div className="font-mono text-[10px] text-muted-foreground" dir="ltr">
                    {v.imoNumber} · {v.flagCountryCode}
                  </div>
                </td>
                <td className="px-2 py-1.5 text-muted-foreground">
                  {locale === 'ar' ? v.typeLabelAr : v.typeLabelEn}
                </td>
                <td className="px-2 py-1.5 text-muted-foreground">
                  {locale === 'ar' ? v.originPortAr ?? '—' : v.originPortEn ?? '—'}
                </td>
                <td className="px-2.5 py-1.5">
                  <div className="font-mono font-medium text-foreground" dir="ltr">
                    {v.berthCode ?? localize('Anchorage', 'المخطاف')}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {locale === 'ar' ? v.statusLabelAr : v.statusLabelEn}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CargoMatchesCard({ matches }: { matches: ContainerCargoSummary[] }) {
  const { localize, locale } = useLocale();

  return (
    <div className="space-y-2.5">
      {matches.map((item) => (
        <div
          key={item.id}
          className="rounded-lg border border-border bg-card p-3.5 text-xs space-y-2.5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/70 pb-2">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <ContainerIcon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span className="font-mono font-bold text-foreground" dir="ltr">
                  {item.containerNumber ?? item.billOfLadingNumber}
                </span>
                {item.isoType && (
                  <span className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                    · {item.isoType}
                  </span>
                )}
                {item.isReefer && (
                  <span className="inline-flex items-center gap-0.5 text-[11px] text-sky-400">
                    · <Snowflake className="h-3 w-3" /> {localize('Reefer', 'مبردة')}
                  </span>
                )}
                {item.isHazmat && (
                  <span className="inline-flex items-center gap-0.5 text-[11px] text-status-critical">
                    · <Flame className="h-3 w-3" /> {localize('Hazmat', 'مواد خطرة')}
                  </span>
                )}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-muted-foreground" dir="ltr">
                B/L {item.billOfLadingNumber}
                {item.shipmentRef ? ` · ${item.shipmentRef}` : ''}
              </div>
            </div>

            <div className="text-end">
              <div
                className={cn(
                  'font-semibold',
                  item.clearanceStatusKey === 'on_hold' || item.clearanceStatusKey === 'customs_hold'
                    ? 'text-status-critical'
                    : item.clearanceStatusKey === 'under_inspection' ||
                        item.clearanceStatusKey === 'inspection'
                      ? 'text-status-warning'
                      : item.clearanceStatusKey === 'approved' ||
                          item.clearanceStatusKey === 'cleared' ||
                          item.clearanceStatusKey === 'released'
                        ? 'text-status-nominal'
                        : 'text-primary'
                )}
              >
                {locale === 'ar' ? item.clearanceStageAr : item.clearanceStageEn}
              </div>
              <div className="font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
                {item.grossWeightMt} MT
                {typeof item.dwellDays === 'number' ? ` · ${item.dwellDays}d dwell` : ''}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-[11px]">
            <div>
              <span className="text-muted-foreground">{localize('Location & Coordinates', 'الموقع والإحداثيات')}</span>
              <div className="mt-0.5 font-medium text-foreground">
                {locale === 'ar' ? item.locationLabelAr : item.locationLabelEn}
              </div>
              {item.stowageOrYardCoords && (
                <div className="font-mono text-[11px] text-primary" dir="ltr">
                  {item.stowageOrYardCoords}
                </div>
              )}
            </div>

            <div>
              <span className="text-muted-foreground">{localize('Assigned Trader / Consignee', 'التاجر / المرسل إليه')}</span>
              <div className="mt-0.5 flex items-center gap-1.5 font-medium text-foreground">
                {item.isTraderMasked && <Lock className="h-3 w-3 text-primary shrink-0" />}
                <span className={item.isTraderMasked ? 'text-muted-foreground' : 'text-foreground'}>
                  {locale === 'ar' ? item.traderNameAr : item.traderNameEn}
                </span>
              </div>
              <div className="text-muted-foreground truncate">
                {locale === 'ar' ? item.cargoDescriptionAr : item.cargoDescriptionEn}
              </div>
            </div>
          </div>

          {item.financialSummary && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 bg-surface-sunken/40 px-2.5 py-1.5 text-[11px]">
              <span className="text-muted-foreground">
                {localize('Declared Value', 'القيمة المصرحة')}:{' '}
                <strong className="font-mono tabular-nums text-foreground" dir="ltr">
                  {formatUsd(item.financialSummary.declaredValueUsd)}
                </strong>
              </span>
              {typeof item.financialSummary.totalPayableUsd === 'number' && (
                <span className="text-muted-foreground">
                  {localize('Port & Customs Dues', 'رسوم الميناء والجمارك')}:{' '}
                  <strong
                    className={cn(
                      'font-mono tabular-nums',
                      item.financialSummary.isPaid ? 'text-status-nominal' : 'text-status-warning'
                    )}
                    dir="ltr"
                  >
                    {formatUsd(item.financialSummary.totalPayableUsd)} (
                    {item.financialSummary.isPaid
                      ? localize('Paid', 'مسدد')
                      : localize('Due', 'مستحق')}
                    )
                  </strong>
                </span>
              )}
            </div>
          )}

          {item.internalHoldReasonEn && (
            <div className="flex items-start gap-1.5 rounded-md border border-status-critical/40 bg-status-critical/10 px-2.5 py-1.5 text-[11px] text-status-critical">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{locale === 'ar' ? item.internalHoldReasonAr ?? item.internalHoldReasonEn : item.internalHoldReasonEn}</span>
            </div>
          )}

          <div className="rounded-md bg-primary/10 px-2.5 py-2 text-[11px] text-foreground">
            <span className="font-semibold text-primary">
              {localize('Proactive Guidance:', 'توجيه استباقي:')}{' '}
            </span>
            {locale === 'ar' ? item.proactiveGuidanceAr : item.proactiveGuidanceEn}
          </div>
        </div>
      ))}
    </div>
  );
}

export function FreightEstimateTableCard({ estimates }: { estimates: FreightCostBreakdown[] }) {
  const { localize, locale } = useLocale();
  const sample = estimates[0];
  if (!sample) return null;

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/35 px-3.5 py-2">
        <div className="flex items-center gap-1.5 font-semibold text-foreground">
          <Truck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <span>
            {localize(
              'Inland Freight & Port Clearance Estimate (USD)',
              'تقدير النقل البري ورسوم التخليص والميناء (دولار)'
            )}
          </span>
        </div>
        <span className="font-mono text-[11px] text-muted-foreground" dir="ltr">
          {sample.originTerminalCode} · {sample.isoType} ({sample.containerSize}) · {sample.weightMt} MT
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-start text-[11px]">
          <thead>
            <tr className="whitespace-nowrap border-b border-border bg-secondary/20 text-[10px] uppercase text-muted-foreground">
              <th className="px-3 py-1.5 text-start">{localize('Destination', 'الوجهة')}</th>
              <th className="px-2 py-1.5 text-end">{localize('Haulage', 'النقل')}</th>
              <th className="px-2 py-1.5 text-end">{localize('THC + Clearance', 'المناولة والتخليص')}</th>
              <th className="px-2 py-1.5 text-end">{localize('Special', 'إضافات')}</th>
              <th className="px-3 py-1.5 text-end">{localize('Est. Total', 'الإجمالي')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {estimates.map((est, idx) => {
              const special =
                est.reeferSurchargeUsd + est.hazmatEscortUsd + est.heavyAxleSurchargeUsd;
              return (
                <tr key={est.destinationId} className={idx === 0 ? 'bg-primary/5' : undefined}>
                  <td className="px-3 py-2">
                    <div className="font-semibold text-foreground">
                      {locale === 'ar' ? est.destinationAr : est.destinationEn}
                    </div>
                    <div className="font-mono text-[10px] text-muted-foreground" dir="ltr">
                      {est.distanceKm} km · {est.transitHoursRange}
                    </div>
                  </td>
                  <td className="px-2 py-2 text-end font-mono tabular-nums text-foreground" dir="ltr">
                    {formatUsd(est.inlandHaulageUsd)}
                  </td>
                  <td className="px-2 py-2 text-end font-mono tabular-nums text-muted-foreground" dir="ltr">
                    {formatUsd(est.terminalHandlingUsd + est.customsClearanceEstimateUsd)}
                  </td>
                  <td className="px-2 py-2 text-end font-mono tabular-nums text-muted-foreground" dir="ltr">
                    {special > 0 ? formatUsd(special) : '—'}
                  </td>
                  <td className="px-3 py-2 text-end font-mono font-bold tabular-nums text-primary" dir="ltr">
                    {formatUsd(est.totalEstimatedUsd)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function getActionIcon(kind: CopilotActionTrigger['kind']) {
  switch (kind) {
    case 'assign_berth':
      return Anchor;
    case 'locate_map':
      return MapPin;
    case 'open_3d_visualizer':
      return Box;
    case 'request_transport_quote':
      return Truck;
    case 'proceed_clearance':
      return FileCheck2;
    case 'issue_delivery_order':
      return ClipboardCheck;
    case 'open_vessel_profile':
      return Ship;
    case 'open_voyages':
      return Route;
    case 'open_terminals':
      return Building2;
    case 'open_warehouses':
      return Warehouse;
    case 'open_shipments':
      return Package;
    case 'open_manifests':
      return FileSpreadsheet;
    case 'open_containers':
      return ContainerIcon;
    case 'open_traders':
      return Briefcase;
    case 'open_shipping_companies':
      return Globe2;
    case 'open_agents':
      return UserCheck;
    case 'open_analytics':
      return BarChart3;
    case 'open_reports':
      return FileBarChart;
    case 'open_admin_audit':
      return History;
    case 'run_prompt':
      return Sparkles;
    case 'navigate':
    default:
      return Compass;
  }
}

export function ActionTriggersGrid({
  actions,
  onTrigger,
}: {
  actions: CopilotActionTrigger[];
  onTrigger: (action: CopilotActionTrigger) => void;
}) {
  const { locale } = useLocale();
  if (actions.length === 0) return null;

  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {actions.map((action) => {
        const Icon = getActionIcon(action.kind);
        const isPrimary = action.emphasis === 'primary';
        return (
          <button
            key={action.id}
            type="button"
            onClick={() => onTrigger(action)}
            className={cn(
              'group flex items-start justify-between gap-2 rounded-lg border px-3 py-2.5 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isPrimary
                ? 'border-primary/60 bg-primary/12 text-foreground hover:bg-primary/20'
                : 'border-border bg-card text-foreground hover:bg-secondary'
            )}
          >
            <div className="flex min-w-0 items-start gap-2">
              <Icon
                className={cn(
                  'mt-0.5 h-4 w-4 shrink-0',
                  isPrimary ? 'text-primary' : 'text-muted-foreground group-hover:text-primary'
                )}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-foreground">
                  {locale === 'ar' ? action.labelAr : action.labelEn}
                </div>
                <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                  {locale === 'ar' ? action.descriptionAr : action.descriptionEn}
                </div>
              </div>
            </div>
            <ArrowUpRight
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary rtl:-scale-x-100"
              aria-hidden="true"
            />
          </button>
        );
      })}
    </div>
  );
}
