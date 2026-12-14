import { Anchor, Ship, Trash2, Unlink, Wrench } from 'lucide-react';
import { useLocale } from '../../app/providers/LocaleProvider';
import { cn } from '../../lib/utils';
import type { Berth, PortCall, Terminal } from '../../types/database';
import {
  formatAstShortTime,
  getBerthStatusMeta,
  getVesselTypeLabel,
} from '../maritime/maritimeFormatters';

interface BerthVisualGridProps {
  terminals: Terminal[];
  berths: Berth[];
  portCalls: PortCall[];
  canAssign: boolean;
  isSuperAdmin?: boolean;
  onAssignBerth: (berth: Berth) => void;
  onToggleMaintenance?: (berth: Berth) => void;
  onDeleteAssignment?: (berth: Berth) => void;
  onDeleteBerth?: (berth: Berth) => void;
}

export function BerthVisualGrid({
  terminals,
  berths,
  portCalls,
  canAssign,
  isSuperAdmin = false,
  onAssignBerth,
  onToggleMaintenance,
  onDeleteAssignment,
  onDeleteBerth,
}: BerthVisualGridProps) {
  const { localize } = useLocale();

  return (
    <div className="space-y-5">
      {terminals.map((term) => {
        const terminalBerths = berths.filter((b) => b.terminalId === term.id);
        if (terminalBerths.length === 0) return null;

        return (
          <section
            key={term.id}
            className="rounded-lg border border-border bg-card p-4 sm:p-5"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-primary" dir="ltr">
                    {term.code}
                  </span>
                  <span className="text-muted-foreground">·</span>
                  <h2 className="text-sm font-semibold text-foreground">
                    {localize(term.nameEn, term.nameAr)}
                  </h2>
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {localize('Quay Length', 'طول الرصيف')}:{' '}
                  <span className="font-mono tabular-nums text-foreground" dir="ltr">
                    {term.quayLengthMeters} m
                  </span>
                  {' · '}
                  {localize('Max Draft', 'أقصى غاطس')}:{' '}
                  <span className="font-mono tabular-nums text-foreground" dir="ltr">
                    {term.maxDraftMeters.toFixed(1)} m
                  </span>
                  {' · '}
                  {localize('Utilization', 'نسبة الإشغال')}:{' '}
                  <span className="font-mono tabular-nums text-foreground" dir="ltr">
                    {term.currentUtilizationPercent}%
                  </span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
              {terminalBerths.map((berth) => {
                const statusMeta = getBerthStatusMeta(berth.status, localize);
                const StatusIcon = statusMeta.icon;
                const activeCall = portCalls.find(
                  (pc) =>
                    pc.berthId === berth.id &&
                    pc.status !== 'departed' &&
                    pc.status !== 'cancelled'
                );

                return (
                  <div
                    key={berth.id}
                    className={cn(
                      'flex flex-col justify-between rounded-lg border p-4 transition-colors',
                      berth.status === 'occupied'
                        ? 'border-status-info/40 bg-muted/30'
                        : berth.status === 'reserved'
                          ? 'border-status-warning/40 bg-muted/20'
                          : berth.status === 'maintenance'
                            ? 'border-status-critical/40 bg-destructive/5'
                            : 'border-border bg-background'
                    )}
                  >
                    <div>
                      {/* Quay Bay Top Strip */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-xs font-semibold text-foreground" dir="ltr">
                            {berth.code}
                          </div>
                          <div className="text-xs font-medium text-muted-foreground">
                            {localize(berth.nameEn, berth.nameAr)}
                          </div>
                        </div>

                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 text-xs font-medium',
                            statusMeta.colorClass
                          )}
                        >
                          <StatusIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{statusMeta.label}</span>
                        </span>
                      </div>

                      {/* Occupancy Visualization Slot */}
                      <div className="mt-3 rounded-md border border-dashed border-border bg-card/70 px-3 py-2.5">
                        {berth.currentVesselName ? (
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                                <Ship className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                                <span className="truncate">{berth.currentVesselName}</span>
                              </div>
                              <div className="mt-0.5 font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
                                {activeCall ? activeCall.callReference : ''}
                                {berth.nextAvailableAt
                                  ? ` · Free ${formatAstShortTime(berth.nextAvailableAt)}`
                                  : ''}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Anchor className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {berth.status === 'maintenance'
                                ? localize('Quay closed for scheduled dredging / crane maintenance', 'الرصيف مغلق لأعمال الصيانة الدورية')
                                : localize('Clear quay slot ready for vessel allocation', 'رصيف شاغر وجاهز لتخصيص السفن')}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Engineering Limits */}
                      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                        <div className="flex justify-between">
                          <dt className="text-muted-foreground">{localize('Max LOA', 'أقصى طول')}</dt>
                          <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                            {berth.maxLoaMeters} m
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-muted-foreground">{localize('Max Draft', 'أقصى غاطس')}</dt>
                          <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                            {berth.maxDraftMeters.toFixed(1)} m
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-muted-foreground">{localize('Cranes', 'الرافعات')}</dt>
                          <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                            {berth.gantryCranesCount}
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-muted-foreground">{localize('Reefer Plugs', 'مقابس التبريد')}</dt>
                          <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                            {berth.reeferPlugsCount}
                          </dd>
                        </div>
                      </dl>

                      <p className="mt-2.5 text-[11px] text-muted-foreground">
                        {berth.allowedVesselTypes
                          .map((t) => getVesselTypeLabel(t, localize))
                          .join(' · ')}
                      </p>
                    </div>

                    {(canAssign || isSuperAdmin) && (
                      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {canAssign && (
                            <button
                              type="button"
                              onClick={() => onAssignBerth(berth)}
                              className="rounded-md bg-primary px-3 py-1.5 text-[11px] font-semibold text-primary-foreground hover:opacity-90"
                            >
                              {localize('Assign Vessel', 'تخصيص سفينة')}
                            </button>
                          )}

                          {isSuperAdmin &&
                            onDeleteAssignment &&
                            (berth.status === 'occupied' ||
                              berth.status === 'reserved' ||
                              Boolean(berth.currentVesselName)) && (
                              <button
                                type="button"
                                onClick={() => onDeleteAssignment(berth)}
                                title={localize(
                                  'Delete Berth Assignment (Super Admin)',
                                  'حذف تخصيص الرصيف (مدير النظام الأعلى)'
                                )}
                                className="inline-flex items-center gap-1 rounded-md border border-status-critical/35 bg-status-critical/10 px-2.5 py-1.5 text-[11px] font-medium text-status-critical hover:bg-status-critical/20"
                              >
                                <Unlink className="h-3 w-3" aria-hidden="true" />
                                <span>{localize('Clear Assignment', 'حذف التخصيص')}</span>
                              </button>
                            )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {canAssign && onToggleMaintenance && (
                            <button
                              type="button"
                              onClick={() => onToggleMaintenance(berth)}
                              className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                            >
                              <Wrench className="h-3 w-3" aria-hidden="true" />
                              <span>
                                {berth.status === 'maintenance'
                                  ? localize('Reopen', 'إعادة فتح')
                                  : localize('Maintenance', 'صيانة')}
                              </span>
                            </button>
                          )}

                          {isSuperAdmin && onDeleteBerth && (
                            <button
                              type="button"
                              onClick={() => onDeleteBerth(berth)}
                              aria-label={localize(
                                `Delete berth ${berth.code}`,
                                `حذف الرصيف ${berth.code}`
                              )}
                              title={localize(
                                'Delete Berth (Super Admin)',
                                'حذف الرصيف (مدير النظام الأعلى)'
                              )}
                              className="rounded-md border border-status-critical/35 bg-status-critical/10 p-1.5 text-status-critical hover:bg-status-critical/20"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
