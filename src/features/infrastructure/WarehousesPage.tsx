import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Box,
  Lock,
  Plus,
  Thermometer,
  Trash2,
  Warehouse as WarehouseIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { useToast } from '../../app/providers/ToastProvider';
import { DeleteConfirmModal } from '../../components/common/DeleteConfirmModal';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import { auditService, deleteService, warehousesService } from '../../services';
import {
  UserRole,
  type Warehouse,
  type WarehouseMovement,
} from '../../types/database';
import {
  formatAstDateTime,
  getOperationalStatusMeta,
  getWarehouseTypeLabel,
} from '../maritime/maritimeFormatters';
import {
  validateAndApplyWarehouseMovement,
  type BilingualValidationMessage,
} from '../maritime/maritimeValidation';
import { PortYard3DVisualizerDrawer } from './yard3d/PortYard3DVisualizerDrawer';

const MOVEMENTS_STORAGE_KEY = 'aden-port-warehouse-movements-v1';

const SEED_MOVEMENTS: WarehouseMovement[] = [
  {
    id: 'whm-seed-1',
    warehouseId: 'wh-act-cy1',
    warehouseCode: 'CY-NORTH',
    direction: 'inbound',
    quantity: 42,
    unit: 'TEU',
    referenceNumber: 'GP-ACT-8841',
    cargoSummaryEn: 'Discharged 40HC import containers ex MV Maersk Aden (Sim)',
    cargoSummaryAr: 'تفريغ حاويات 40 قدم من السفينة ميرسك عدن (محاكاة)',
    operatorName: 'Samir Al-Haddad',
    timestamp: '2026-12-12T06:45:00.000Z',
  },
  {
    id: 'whm-seed-2',
    warehouseId: 'wh-act-rf1',
    warehouseCode: 'RF-BLOCK-C2',
    direction: 'outbound',
    quantity: 12,
    unit: 'TEU',
    referenceNumber: 'DO-RF-2104',
    cargoSummaryEn: 'Gate-out chilled poultry reefers cleared for Aden Distribution',
    cargoSummaryAr: 'خروج حاويات مبردة مخلصة لصالح توزيع عدن',
    operatorName: 'Samir Al-Haddad',
    timestamp: '2026-12-12T05:15:00.000Z',
  },
  {
    id: 'whm-seed-3',
    warehouseId: 'wh-mw-silo1',
    warehouseCode: 'MW-SILO-A',
    direction: 'inbound',
    quantity: 650,
    unit: 'MT',
    referenceNumber: 'BULK-MW-319',
    cargoSummaryEn: 'Pneumatic conveyor intake of Australian milling wheat',
    cargoSummaryAr: 'ضخ قمح مطاحن أسترالي عبر الناقل الهوائي للصومعة',
    operatorName: 'Samir Al-Haddad',
    timestamp: '2026-12-12T03:30:00.000Z',
  },
];

function readMovementsFromStorage(): WarehouseMovement[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return SEED_MOVEMENTS;
  }
  const raw = window.localStorage.getItem(MOVEMENTS_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as WarehouseMovement[];
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // fall through to seed
    }
  }
  window.localStorage.setItem(MOVEMENTS_STORAGE_KEY, JSON.stringify(SEED_MOVEMENTS));
  return SEED_MOVEMENTS;
}

export function WarehousesPage() {
  const { localize, locale } = useLocale();
  const { role, user } = useAuth();
  const { showToast } = useToast();

  const [searchParams, setSearchParams] = useSearchParams();
  const urlFilter = (
    searchParams.get('search') ?? searchParams.get('terminal') ?? ''
  ).trim();
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [movements, setMovements] = useState<WarehouseMovement[]>(readMovementsFromStorage);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingWarehouse, setDeletingWarehouse] = useState<Warehouse | null>(null);
  const [yard3DZone, setYard3DZone] = useState<string | null>(null);

  // Movement Logger Modal
  const [isMoveOpen, setIsMoveOpen] = useState(false);
  const [targetWarehouseId, setTargetWarehouseId] = useState('');
  const [direction, setDirection] = useState<WarehouseMovement['direction']>('inbound');
  const [quantity, setQuantity] = useState('10');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [cargoSummaryEn, setCargoSummaryEn] = useState('');
  const [cargoSummaryAr, setCargoSummaryAr] = useState('');
  const [moveErrors, setMoveErrors] = useState<BilingualValidationMessage[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const session: RlsSessionContext = useMemo(
    () => ({
      role,
      userId: user.uid,
      organizationId: user.organizationId,
    }),
    [role, user.uid, user.organizationId]
  );

  // Matches firestore.rules & rls.ts write permissions for warehouses
  const canLogMovement =
    role === UserRole.SUPER_ADMIN ||
    role === UserRole.PORT_ADMIN ||
    role === UserRole.CARGO_OPS;
  const isSuperAdmin = role === UserRole.SUPER_ADMIN;

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await warehousesService.list({ session, pageSize: 100 });
      setWarehouses(res.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load warehouses.', 'تعذر تحميل بيانات المستودعات والساحات.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [session, localize]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!isMoveOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMoveOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMoveOpen]);

  const openMovementModal = (wh?: Warehouse) => {
    setMoveErrors([]);
    setSubmitError(null);
    const selected = wh ?? warehouses[0];
    setTargetWarehouseId(selected?.id ?? '');
    setDirection('inbound');
    setQuantity('10');
    setReferenceNumber(`GP-${selected?.code ?? 'CY'}-${Math.floor(1000 + Math.random() * 8999)}`);
    setCargoSummaryEn('');
    setCargoSummaryAr('');
    setIsMoveOpen(true);
  };

  const handleRecordMovement = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const warehouse = warehouses.find((w) => w.id === targetWarehouseId);
    if (!warehouse) return;

    const result = validateAndApplyWarehouseMovement({
      warehouse,
      direction,
      quantity: Number(quantity),
      referenceNumber,
      cargoSummaryEn,
      cargoSummaryAr,
      operatorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
    });

    if (!result.valid || !result.movement) {
      setMoveErrors(result.errors);
      return;
    }

    setMoveErrors([]);
    setIsSaving(true);
    const now = new Date().toISOString();

    try {
      const updated = await warehousesService.update(
        warehouse.id,
        {
          usedCapacity: result.nextUsedCapacity,
          status: result.nextStatus,
          updatedAt: now,
          updatedBy: user.uid,
        },
        session
      );

      setWarehouses((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));

      const nextMovements = [result.movement, ...movements];
      setMovements(nextMovements);
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(MOVEMENTS_STORAGE_KEY, JSON.stringify(nextMovements));
      }

      await auditService.logActivity(
        {
          actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
          action: 'update',
          entityType: 'warehouse',
          entityId: updated.id,
          entityReference: updated.code,
          summaryEn: `Logged ${direction} movement of ${result.movement.quantity} ${updated.capacityUnit} in ${updated.code} (Ref ${result.movement.referenceNumber}).`,
          summaryAr: `تسجيل حركة (${direction}) بمقدار ${result.movement.quantity} ${updated.capacityUnit} في ${updated.code}.`,
        },
        session
      );

      setIsMoveOpen(false);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : localize('Unable to record cargo movement.', 'تعذر تسجيل حركة البضائع.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  const selectedWarehouse = warehouses.find((w) => w.id === targetWarehouseId);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {localize('Warehouses, Yards & Silos', 'المستودعات وساحات الحاويات والصوامع')}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {localize(
              'Zone occupancy tracking, reefer cold-chain monitoring, and inbound/outbound cargo movement log',
              'مراقبة إشغال الساحات والمناطق المبردة وسجل حركة البضائع الواردة والصادرة'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="warehouses-launch-3d-yard-btn"
            onClick={() => setYard3DZone('all')}
            className="inline-flex items-center gap-1.5 rounded-md border border-primary/50 bg-card px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-primary hover:text-primary-foreground whitespace-nowrap shrink-0"
          >
            <Box className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>{localize('Launch 3D Yard View', 'عرض الساحات والمستودعات 3D')}</span>
          </button>

          {canLogMovement && (
            <button
              type="button"
              onClick={() => openMovementModal()}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{localize('Log Cargo Movement', 'تسجيل حركة بضائع')}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-foreground">
          {error}
        </div>
      )}

      {urlFilter && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3.5 py-2 text-xs text-foreground">
          <span>
            {localize(`Filtered by "${urlFilter}"`, `مفلتر حسب "${urlFilter}"`)}
          </span>
          <button
            type="button"
            onClick={() => {
              const next = new URLSearchParams(searchParams);
              next.delete('search');
              next.delete('terminal');
              setSearchParams(next, { replace: true });
            }}
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{localize('Clear filter', 'مسح الفلتر')}</span>
          </button>
        </div>
      )}

      {/* Warehouse & Yard Zone Cards */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((k) => (
            <div key={k} className="h-44 animate-pulse rounded-lg border border-border bg-card" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {warehouses
            .filter((wh) => {
              if (!urlFilter) return true;
              const q = urlFilter.toLowerCase();
              return [wh.code, wh.terminalCode, wh.nameEn, wh.nameAr, wh.type]
                .join(' ')
                .toLowerCase()
                .includes(q);
            })
            .map((wh) => {
            const pct =
              wh.totalCapacity > 0
                ? Math.round((wh.usedCapacity / wh.totalCapacity) * 100)
                : 0;
            const stMeta = getOperationalStatusMeta(wh.status, localize);
            const StIcon = stMeta.icon;

            return (
              <div
                key={wh.id}
                className={cn(
                  'flex flex-col justify-between rounded-lg border bg-card p-5',
                  urlFilter ? 'border-primary/60' : 'border-border'
                )}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-[11px] font-semibold text-primary">
                        <WarehouseIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="font-mono" dir="ltr">{wh.code}</span>
                        <span className="text-muted-foreground">·</span>
                        <span className="font-mono text-muted-foreground" dir="ltr">{wh.terminalCode}</span>
                      </div>
                      <h2 className="mt-1 text-sm font-semibold text-foreground">
                        {localize(wh.nameEn, wh.nameAr)}
                      </h2>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {getWarehouseTypeLabel(wh.type, localize)}
                        {wh.isCustomsBonded
                          ? ` · ${localize('Customs Bonded', 'إيداع جمركي')}`
                          : ''}
                      </p>
                    </div>

                    <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium', stMeta.colorClass)}>
                      <StIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{stMeta.label}</span>
                    </span>
                  </div>

                  {/* Occupancy Progress Bar */}
                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        {localize('Zone Occupancy', 'الإشغال الحالي')}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-foreground" dir="ltr">
                        {wh.usedCapacity.toLocaleString('en-US')} /{' '}
                        {wh.totalCapacity.toLocaleString('en-US')} {wh.capacityUnit} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          pct >= 90
                            ? 'bg-status-critical'
                            : pct >= 75
                              ? 'bg-status-warning'
                              : 'bg-primary'
                        )}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
                    <span>
                      {localize('Area:', 'المساحة:')}{' '}
                      <span className="font-mono tabular-nums text-foreground" dir="ltr">
                        {wh.areaSqm.toLocaleString('en-US')} m²
                      </span>
                    </span>
                    {wh.temperatureRangeC && (
                      <span className="inline-flex items-center gap-1 text-status-info">
                        <Thermometer className="h-3 w-3" aria-hidden="true" />
                        <span className="font-mono tabular-nums" dir="ltr">
                          {wh.temperatureRangeC.min}°C to +{wh.temperatureRangeC.max}°C
                        </span>
                      </span>
                    )}
                    {wh.isCustomsBonded && (
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <Lock className="h-3 w-3 text-primary" aria-hidden="true" />
                        <span>{localize('Bonded Zone', 'منطقة جمركية مقيدة')}</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
                  <button
                    type="button"
                    onClick={() => setYard3DZone(wh.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-3 py-1.5 text-[11px] font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary whitespace-nowrap shrink-0"
                  >
                    <Box className="h-3 w-3 text-primary" aria-hidden="true" />
                    <span>{localize('Inspect in 3D', 'معاينة 3D')}</span>
                  </button>
                  {canLogMovement && (
                    <button
                      type="button"
                      onClick={() => openMovementModal(wh)}
                      className="rounded-md border border-border bg-background px-3 py-1.5 text-[11px] font-medium text-foreground hover:border-primary/50 hover:text-primary"
                    >
                      {localize('Log Movement', 'تسجيل حركة')}
                    </button>
                  )}
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => setDeletingWarehouse(wh)}
                      aria-label={localize(`Delete warehouse ${wh.code}`, `حذف المستودع ${wh.code}`)}
                      title={localize('Delete Warehouse (Super Admin)', 'حذف المستودع (مدير النظام الأعلى)')}
                      className="inline-flex items-center gap-1 rounded-md border border-status-critical/35 bg-status-critical/10 px-2.5 py-1.5 text-[11px] font-semibold text-status-critical hover:bg-status-critical/20"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>{localize('Delete', 'حذف')}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Cargo Movement Ledger */}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="text-sm font-semibold text-foreground">
            {localize('Yard & Warehouse Cargo Movement Log', 'سجل حركات البضائع في الساحات والمستودعات')}
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-start text-xs">
            <thead>
              <tr className="whitespace-nowrap border-b border-border bg-muted/40 text-[11px] font-semibold uppercase text-muted-foreground">
                <th className="px-4 py-2.5 text-start">{localize('Time (AST)', 'الوقت')}</th>
                <th className="px-3 py-2.5 text-start">{localize('Zone', 'المنطقة')}</th>
                <th className="px-3 py-2.5 text-start">{localize('Direction', 'الاتجاه')}</th>
                <th className="px-3 py-2.5 text-start">{localize('Quantity', 'الكمية')}</th>
                <th className="px-3 py-2.5 text-start">{localize('Ref #', 'المرجع')}</th>
                <th className="px-3 py-2.5 text-start">{localize('Cargo Description', 'وصف البضاعة')}</th>
                <th className="px-4 py-2.5 text-start">{localize('Operator', 'المشغل')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {movements.map((mov) => {
                const DirIcon =
                  mov.direction === 'inbound'
                    ? ArrowDownLeft
                    : mov.direction === 'outbound'
                      ? ArrowUpRight
                      : ArrowRightLeft;
                const dirColor =
                  mov.direction === 'inbound'
                    ? 'text-status-nominal'
                    : mov.direction === 'outbound'
                      ? 'text-status-warning'
                      : 'text-status-info';

                return (
                  <tr key={mov.id} className="hover:bg-muted/25">
                    <td className="px-4 py-3 font-mono tabular-nums text-muted-foreground" dir="ltr">
                      {formatAstDateTime(mov.timestamp)}
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold text-foreground" dir="ltr">
                      {mov.warehouseCode}
                    </td>
                    <td className="px-3 py-3">
                      <span className={cn('inline-flex items-center gap-1 font-medium capitalize', dirColor)}>
                        <DirIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {mov.direction === 'inbound'
                            ? localize('Inbound', 'إدخال')
                            : mov.direction === 'outbound'
                              ? localize('Outbound', 'إخراج')
                              : localize('Transfer', 'ترحيل')}
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono font-medium tabular-nums text-foreground" dir="ltr">
                      {mov.direction === 'inbound' ? '+' : '-'}
                      {mov.quantity} {mov.unit}
                    </td>
                    <td className="px-3 py-3 font-mono text-foreground" dir="ltr">
                      {mov.referenceNumber}
                    </td>
                    <td className="px-3 py-3 text-foreground">
                      {localize(mov.cargoSummaryEn, mov.cargoSummaryAr)}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{mov.operatorName}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cargo Movement Modal */}
      {isMoveOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="wh-move-title"
            className="w-full max-w-lg rounded-lg border border-border bg-card shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-2">
                <WarehouseIcon className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2 id="wh-move-title" className="text-sm font-semibold text-foreground">
                  {localize('Record Cargo Zone Movement', 'تسجيل حركة بضائع في المستودع / الساحة')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsMoveOpen(false)}
                aria-label={localize('Close modal', 'إغلاق')}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleRecordMovement} className="space-y-4 p-5 text-xs">
              {(moveErrors.length > 0 || submitError) && (
                <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-foreground">
                  <div className="mb-1 flex items-center gap-2 font-semibold text-status-critical">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{localize('Capacity & Movement Validation', 'التحقق من السعة والحركة')}</span>
                  </div>
                  <ul className="list-disc space-y-1 ps-5">
                    {submitError && <li>{submitError}</li>}
                    {moveErrors.map((err) => (
                      <li key={err.code}>{localize(err.en, err.ar)}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Warehouse / Yard Zone *', 'المستودع / الساحة *')}
                  </label>
                  <select
                    value={targetWarehouseId}
                    onChange={(e) => setTargetWarehouseId(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.code} · {localize(w.nameEn, w.nameAr)} ({w.usedCapacity}/{w.totalCapacity} {w.capacityUnit})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Movement Type', 'نوع الحركة')}
                  </label>
                  <select
                    value={direction}
                    onChange={(e) =>
                      setDirection(e.target.value as WarehouseMovement['direction'])
                    }
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="inbound">{localize('Inbound (Stack In)', 'إدخال / تخزين')}</option>
                    <option value="outbound">{localize('Outbound (Gate Release)', 'إخراج / تسليم')}</option>
                    <option value="transfer">{localize('Zone Transfer Out', 'نقل لمنطقة أخرى')}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize(
                      `Quantity (${selectedWarehouse?.capacityUnit ?? 'Units'}) *`,
                      `الكمية (${selectedWarehouse?.capacityUnit ?? 'وحدة'}) *`
                    )}
                  </label>
                  <input
                    type="number"
                    min="1"
                    dir="ltr"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono tabular-nums text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Gate Pass / Delivery Order Ref *', 'رقم تصريح البوابة / إذن التسليم *')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono uppercase text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Cargo Description (EN) *', 'وصف حركة البضاعة (إنجليزي) *')}
                  </label>
                  <input
                    type="text"
                    value={cargoSummaryEn}
                    onChange={(e) => setCargoSummaryEn(e.target.value)}
                    placeholder="e.g., Discharged 20x 40HC reefer units ex MV MSC Bab Al-Mandab"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Cargo Description (AR)', 'وصف حركة البضاعة (عربي)')}
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={cargoSummaryAr}
                    onChange={(e) => setCargoSummaryAr(e.target.value)}
                    placeholder="مثال: تفريغ 20 حاوية مبردة من سفينة باب المندب"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => setIsMoveOpen(false)}
                  className="rounded-md border border-border bg-background px-3.5 py-2 font-medium text-foreground hover:bg-muted"
                >
                  {localize('Cancel', 'إلغاء')}
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {isSaving
                    ? localize('Recording...', 'جارٍ التسجيل...')
                    : localize('Record Movement', 'تسجيل الحركة')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isSuperAdmin && (
        <DeleteConfirmModal
          isOpen={Boolean(deletingWarehouse)}
          titleEn="Delete Warehouse / Yard Zone"
          titleAr="حذف المستودع / الساحة"
          itemLabel={
            deletingWarehouse
              ? `${deletingWarehouse.code} — ${localize(deletingWarehouse.nameEn, deletingWarehouse.nameAr)}`
              : ''
          }
          itemReference={
            deletingWarehouse
              ? `${deletingWarehouse.terminalCode} · ${deletingWarehouse.capacityUnit}`
              : undefined
          }
          consequenceEn="Stored container and cargo item links to this zone will be cleanly unlinked, and its movement ledger entries will be cleared."
          consequenceAr="سيتم فك ارتباط الحاويات وبنود البضائع المخزنة في هذه المنطقة بأمان وإزالة سجل حركاتها المرتبطة."
          onClose={() => setDeletingWarehouse(null)}
          onConfirm={async () => {
            if (!deletingWarehouse) return;
            const actorName = locale === 'ar' ? user.fullNameAr : user.fullNameEn;
            const res = await deleteService.deleteWarehouse(deletingWarehouse, session, actorName);
            setWarehouses((prev) => prev.filter((item) => item.id !== deletingWarehouse.id));
            setMovements((prev) => prev.filter((m) => m.warehouseId !== deletingWarehouse.id));
            showToast({
              title: localize('Warehouse Deleted', 'تم حذف المستودع'),
              description: localize(res.summaryEn, res.summaryAr),
              variant: 'success',
            });
          }}
        />
      )}
      <PortYard3DVisualizerDrawer
        isOpen={Boolean(yard3DZone)}
        initialZoneKey={yard3DZone ?? 'all'}
        warehouses={warehouses}
        onClose={() => setYard3DZone(null)}
      />
    </div>
  );
}
