import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Anchor, Plus, Trash2, Unlink } from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { useToast } from '../../app/providers/ToastProvider';
import { DeleteConfirmModal } from '../../components/common/DeleteConfirmModal';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import {
  auditService,
  berthsService,
  deleteService,
  portCallsService,
  terminalsService,
  vesselsService,
} from '../../services';
import { UserRole, type Berth, type PortCall, type Terminal, type Vessel } from '../../types/database';
import {
  formatAstShortTime,
  getBerthStatusMeta,
} from '../maritime/maritimeFormatters';
import { BerthAssignmentModal } from './BerthAssignmentModal';
import { BerthVisualGrid } from './BerthVisualGrid';

export function BerthsPage() {
  const { localize, locale } = useLocale();
  const { role, user, can } = useAuth();
  const { showToast } = useToast();

  const [terminals, setTerminals] = useState<Terminal[]>([]);
  const [berths, setBerths] = useState<Berth[]>([]);
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [portCalls, setPortCalls] = useState<PortCall[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const [modalBerth, setModalBerth] = useState<Berth | null>(null);
  const [modalVesselId, setModalVesselId] = useState<string | null>(null);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    mode: 'berth' | 'assignment';
    berth: Berth;
  } | null>(null);

  const session: RlsSessionContext = useMemo(
    () => ({
      role,
      userId: user.uid,
      organizationId: user.organizationId,
    }),
    [role, user.uid, user.organizationId]
  );

  const canAssign = can('vessels', 'update') && can('infrastructure', 'update');
  const isSuperAdmin = role === UserRole.SUPER_ADMIN;

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [tRes, bRes, vRes, pcRes] = await Promise.all([
        terminalsService.list({ session, pageSize: 100 }),
        berthsService.list({ session, pageSize: 100 }),
        vesselsService.list({ session, pageSize: 100 }),
        portCallsService.list({ session, pageSize: 100 }),
      ]);
      setTerminals(tRes.items);
      setBerths(bRes.items);
      setVessels(vRes.items);
      setPortCalls(pcRes.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load berths.', 'تعذر تحميل بيانات الأرصفة.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [session, localize]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Auto-open Berth Assignment modal when deep-linked from Copilot (?assignVesselId=...)
  useEffect(() => {
    const requestedVesselId = searchParams.get('assignVesselId');
    if (!requestedVesselId || isLoading || !canAssign || berths.length === 0) return;

    const targetVessel = vessels.find((v) => v.id === requestedVesselId);
    const compatibleBerth =
      berths.find(
        (b) =>
          b.status === 'available' &&
          (!targetVessel ||
            (b.allowedVesselTypes.includes(targetVessel.type) &&
              b.maxLoaMeters >= targetVessel.lengthOverallMeters &&
              b.maxDraftMeters >= targetVessel.maxDraftMeters))
      ) ??
      berths.find((b) => b.status === 'available') ??
      berths[0] ??
      null;

    setModalBerth(compatibleBerth);
    setModalVesselId(requestedVesselId);
    setIsAssignModalOpen(true);

    const next = new URLSearchParams(searchParams);
    next.delete('assignVesselId');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, isLoading, canAssign, berths, vessels]);

  const counts = useMemo(() => {
    return {
      total: berths.length,
      available: berths.filter((b) => b.status === 'available').length,
      occupied: berths.filter((b) => b.status === 'occupied').length,
      reserved: berths.filter((b) => b.status === 'reserved').length,
      maintenance: berths.filter((b) => b.status === 'maintenance').length,
    };
  }, [berths]);

  const handleToggleMaintenance = async (berth: Berth) => {
    const nextStatus = berth.status === 'maintenance' ? 'available' : 'maintenance';
    try {
      const updated = await berthsService.update(
        berth.id,
        {
          status: nextStatus,
          currentPortCallId: nextStatus === 'maintenance' ? undefined : berth.currentPortCallId,
          currentVesselName: nextStatus === 'maintenance' ? undefined : berth.currentVesselName,
          updatedAt: new Date().toISOString(),
          updatedBy: user.uid,
        },
        session
      );
      setBerths((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      await auditService.logActivity(
        {
          actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
          action: 'status_change',
          entityType: 'berth',
          entityId: updated.id,
          entityReference: updated.code,
          summaryEn: `Changed berth ${updated.code} status to ${nextStatus}.`,
          summaryAr: `تغيير حالة الرصيف ${updated.code} إلى ${nextStatus}.`,
        },
        session
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to update berth status.', 'تعذر تحديث حالة الرصيف.')
      );
    }
  };

  const handleAssigned = (updatedBerth: Berth, savedCall: PortCall) => {
    setBerths((prev) => prev.map((b) => (b.id === updatedBerth.id ? updatedBerth : b)));
    setPortCalls((prev) => {
      const exists = prev.some((c) => c.id === savedCall.id);
      return exists
        ? prev.map((c) => (c.id === savedCall.id ? savedCall : c))
        : [savedCall, ...prev];
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {localize('Berths & Quay Allocation Control', 'الأرصفة والتحكم بتخصيص المراسي')}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {localize(
              'Real-time quay bay occupancy with automated LOA, draft, vessel class, and overlap protection',
              'إشغال الأرصفة مع التحقق الآلي من الطول الكلي والغاطس ونوع السفينة ومنع تداخل المواعيد'
            )}
          </p>
        </div>

        {canAssign && (
          <button
            type="button"
            onClick={() => {
              setModalBerth(berths[0] ?? null);
              setIsAssignModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{localize('Assign Vessel to Berth', 'تخصيص سفينة لرصيف')}</span>
          </button>
        )}
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: localize('Total Berths', 'إجمالي الأرصفة'), value: counts.total, color: 'text-foreground' },
          { label: localize('Available', 'متاح'), value: counts.available, color: 'text-status-nominal' },
          { label: localize('Occupied', 'مشغول'), value: counts.occupied, color: 'text-status-info' },
          { label: localize('Reserved', 'محجوز'), value: counts.reserved, color: 'text-status-warning' },
          { label: localize('Maintenance', 'صيانة'), value: counts.maintenance, color: 'text-status-critical' },
        ].map((item) => (
          <div key={item.label} className="rounded-lg border border-border bg-card p-3.5">
            <div className="text-[11px] font-medium text-muted-foreground">{item.label}</div>
            <div className={cn('mt-1 font-mono text-2xl font-semibold tabular-nums', item.color)} dir="ltr">
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-foreground">
          {error}
        </div>
      )}

      {/* Interactive Quay Grid */}
      {isLoading ? (
        <div className="h-64 animate-pulse rounded-lg border border-border bg-card" />
      ) : (
        <BerthVisualGrid
          terminals={terminals}
          berths={berths}
          portCalls={portCalls}
          canAssign={canAssign}
          isSuperAdmin={isSuperAdmin}
          onAssignBerth={(b) => {
            setModalBerth(b);
            setIsAssignModalOpen(true);
          }}
          onToggleMaintenance={handleToggleMaintenance}
          onDeleteAssignment={(b) => setDeleteTarget({ mode: 'assignment', berth: b })}
          onDeleteBerth={(b) => setDeleteTarget({ mode: 'berth', berth: b })}
        />
      )}

      {/* Detailed Berth Specifications Table */}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="flex items-center gap-2 border-b border-border px-5 py-3.5">
          <Anchor className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-foreground">
            {localize('Berth Engineering Specifications & Active Occupancy', 'المواصفات الهندسية للأرصفة والإشغال الحالي')}
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-start text-xs">
            <thead>
              <tr className="whitespace-nowrap border-b border-border bg-muted/40 text-[11px] font-semibold uppercase text-muted-foreground">
                <th className="px-4 py-2.5 text-start">{localize('Berth', 'الرصيف')}</th>
                <th className="px-3 py-2.5 text-start">{localize('Terminal', 'المحطة')}</th>
                <th className="px-3 py-2.5 text-start">{localize('Max LOA / Length', 'أقصى طول')}</th>
                <th className="px-3 py-2.5 text-start">{localize('Max Draft', 'أقصى غاطس')}</th>
                <th className="px-3 py-2.5 text-start">{localize('Equipment', 'المعدات')}</th>
                <th className="px-3 py-2.5 text-start">{localize('Current Vessel / Free At', 'السفينة الحالية')}</th>
                <th className="px-4 py-2.5 text-start">{localize('Status', 'الحالة')}</th>
                {isSuperAdmin && (
                  <th className="px-4 py-2.5 text-end">{localize('Admin', 'إدارة')}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {berths.map((b) => {
                const st = getBerthStatusMeta(b.status, localize);
                const StIcon = st.icon;
                const hasAssignment =
                  b.status === 'occupied' ||
                  b.status === 'reserved' ||
                  Boolean(b.currentVesselName);
                return (
                  <tr key={b.id} className="hover:bg-muted/25">
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-foreground" dir="ltr">
                        {b.code}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {localize(b.nameEn, b.nameAr)}
                      </div>
                    </td>
                    <td className="px-3 py-3 font-mono text-foreground" dir="ltr">
                      {b.terminalCode}
                    </td>
                    <td className="px-3 py-3 font-mono tabular-nums text-foreground" dir="ltr">
                      {b.maxLoaMeters} m ({b.lengthMeters} m)
                    </td>
                    <td className="px-3 py-3 font-mono tabular-nums text-foreground" dir="ltr">
                      {b.maxDraftMeters.toFixed(1)} m
                    </td>
                    <td className="px-3 py-3 font-mono tabular-nums text-muted-foreground" dir="ltr">
                      {b.gantryCranesCount} Cranes · {b.reeferPlugsCount} Reefer
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium text-foreground">
                        {b.currentVesselName ?? '—'}
                      </div>
                      {b.nextAvailableAt && (
                        <div className="font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
                          Free {formatAstShortTime(b.nextAvailableAt)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn('inline-flex items-center gap-1.5 font-medium', st.colorClass)}>
                        <StIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{st.label}</span>
                      </span>
                    </td>
                    {isSuperAdmin && (
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          {hasAssignment && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ mode: 'assignment', berth: b })}
                              aria-label={localize(
                                `Clear assignment on ${b.code}`,
                                `حذف تخصيص ${b.code}`
                              )}
                              title={localize(
                                'Delete Berth Assignment (Super Admin)',
                                'حذف تخصيص الرصيف (مدير النظام الأعلى)'
                              )}
                              className="rounded-md border border-status-critical/35 bg-status-critical/10 p-1.5 text-status-critical hover:bg-status-critical/20"
                            >
                              <Unlink className="h-3 w-3" aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ mode: 'berth', berth: b })}
                            aria-label={localize(`Delete berth ${b.code}`, `حذف الرصيف ${b.code}`)}
                            title={localize('Delete Berth (Super Admin)', 'حذف الرصيف (مدير النظام الأعلى)')}
                            className="rounded-md border border-status-critical/35 bg-status-critical/10 p-1.5 text-status-critical hover:bg-status-critical/20"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <BerthAssignmentModal
        isOpen={isAssignModalOpen}
        initialBerth={modalBerth}
        initialVesselId={modalVesselId}
        berths={berths}
        vessels={vessels}
        portCalls={portCalls}
        onClose={() => {
          setIsAssignModalOpen(false);
          setModalVesselId(null);
        }}
        onAssigned={handleAssigned}
      />

      {isSuperAdmin && (
        <DeleteConfirmModal
          isOpen={Boolean(deleteTarget)}
          titleEn={
            deleteTarget?.mode === 'assignment'
              ? 'Remove Berth Assignment'
              : 'Delete Berth Record'
          }
          titleAr={
            deleteTarget?.mode === 'assignment'
              ? 'حذف تخصيص الرصيف'
              : 'حذف سجل الرصيف'
          }
          itemLabel={
            deleteTarget
              ? deleteTarget.mode === 'assignment'
                ? `${deleteTarget.berth.code} · ${deleteTarget.berth.currentVesselName ?? localize('Active Assignment', 'تخصيص نشط')}`
                : `${deleteTarget.berth.code} — ${localize(deleteTarget.berth.nameEn, deleteTarget.berth.nameAr)}`
              : ''
          }
          itemReference={
            deleteTarget ? `${deleteTarget.berth.terminalCode} · ${deleteTarget.berth.code}` : undefined
          }
          consequenceEn={
            deleteTarget?.mode === 'assignment'
              ? 'The berth will be released to available status and the linked port call will be cleanly unlinked from this quay slot.'
              : 'This berth will be permanently removed and all linked port calls will be cleanly unlinked without breaking harbor records.'
          }
          consequenceAr={
            deleteTarget?.mode === 'assignment'
              ? 'سيتم إعادة الرصيف إلى حالة متاح وفك ارتباط طلب الرسو المرتبط به بأمان.'
              : 'سيتم حذف هذا الرصيف نهائياً وفك ارتباط جميع طلبات الرسو المرتبطة به دون التأثير على بقية السجلات.'
          }
          confirmLabelEn={
            deleteTarget?.mode === 'assignment' ? 'Remove Assignment' : 'Confirm Delete'
          }
          confirmLabelAr={
            deleteTarget?.mode === 'assignment' ? 'حذف التخصيص' : 'تأكيد الحذف'
          }
          onClose={() => setDeleteTarget(null)}
          onConfirm={async () => {
            if (!deleteTarget) return;
            const actorName = locale === 'ar' ? user.fullNameAr : user.fullNameEn;
            if (deleteTarget.mode === 'assignment') {
              const res = await deleteService.deleteBerthAssignment(
                deleteTarget.berth,
                session,
                actorName
              );
              await loadData();
              showToast({
                title: localize('Berth Assignment Removed', 'تم حذف تخصيص الرصيف'),
                description: localize(res.summaryEn, res.summaryAr),
                variant: 'success',
              });
            } else {
              const res = await deleteService.deleteBerth(
                deleteTarget.berth,
                session,
                actorName
              );
              await loadData();
              showToast({
                title: localize('Berth Deleted', 'تم حذف الرصيف'),
                description: localize(res.summaryEn, res.summaryAr),
                variant: 'success',
              });
            }
          }}
        />
      )}
    </div>
  );
}
