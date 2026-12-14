import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Navigation,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { useToast } from '../../app/providers/ToastProvider';
import { DeleteConfirmModal } from '../../components/common/DeleteConfirmModal';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import { auditService, deleteService, vesselsService, voyagesService } from '../../services';
import { UserRole, type Vessel, type Voyage, type VoyageStatus } from '../../types/database';
import {
  formatAstDateTime,
  fromDatetimeLocalToAdenIso,
  getVoyageStatusMeta,
  toDatetimeLocalValue,
} from './maritimeFormatters';

const VOYAGE_STATUSES: VoyageStatus[] = ['planned', 'active', 'completed', 'cancelled'];

export function VoyagesPage() {
  const { localize, locale } = useLocale();
  const { role, user, can } = useAuth();
  const { showToast } = useToast();

  const [voyages, setVoyages] = useState<Voyage[]>([]);
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(
    () => searchParams.get('search') ?? searchParams.get('q') ?? ''
  );
  const [statusFilter, setStatusFilter] = useState<'all' | VoyageStatus>('all');

  useEffect(() => {
    const param = searchParams.get('search') ?? searchParams.get('q');
    if (param !== null) {
      setSearch(param);
    }
  }, [searchParams]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVoyage, setEditingVoyage] = useState<Voyage | null>(null);
  const [deletingVoyage, setDeletingVoyage] = useState<Voyage | null>(null);

  // Form fields
  const [vesselId, setVesselId] = useState('');
  const [voyageNumber, setVoyageNumber] = useState('');
  const [serviceLine, setServiceLine] = useState('');
  const [originPortCode, setOriginPortCode] = useState('AEJEA');
  const [originPortNameEn, setOriginPortNameEn] = useState('Jebel Ali');
  const [originPortNameAr, setOriginPortNameAr] = useState('جبل علي');
  const [destinationPortCode, setDestinationPortCode] = useState('DJJIB');
  const [destinationPortNameEn, setDestinationPortNameEn] = useState('Djibouti');
  const [destinationPortNameAr, setDestinationPortNameAr] = useState('جيبوتي');
  const [previousPortsCsv, setPreviousPortsCsv] = useState('OMSLM');
  const [nextPortsCsv, setNextPortsCsv] = useState('SAJED');
  const [etaLocal, setEtaLocal] = useState('');
  const [etdLocal, setEtdLocal] = useState('');
  const [ataLocal, setAtaLocal] = useState('');
  const [atdLocal, setAtdLocal] = useState('');
  const [status, setStatus] = useState<VoyageStatus>('planned');
  const [isPublicSchedule, setIsPublicSchedule] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const session: RlsSessionContext = useMemo(
    () => ({
      role,
      userId: user.uid,
      organizationId: user.organizationId,
    }),
    [role, user.uid, user.organizationId]
  );

  const canCreate = can('vessels', 'create');
  const canUpdate = can('vessels', 'update');
  const isSuperAdmin = role === UserRole.SUPER_ADMIN;

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [voyRes, vesRes] = await Promise.all([
        voyagesService.list({ session, pageSize: 100 }),
        vesselsService.list({ session, pageSize: 100 }),
      ]);
      setVoyages(voyRes.items);
      setVessels(vesRes.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load voyages.', 'تعذر تحميل سجل الرحلات البحرية.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [session, localize]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!isModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isModalOpen]);

  const filteredVoyages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return voyages.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (q) {
        const hay = `${v.voyageNumber} ${v.vesselName} ${v.imoNumber} ${v.serviceLine} ${v.originPortCode} ${v.destinationPortCode} ${v.originPortNameEn} ${v.destinationPortNameEn}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [voyages, search, statusFilter]);

  const openCreateModal = () => {
    setEditingVoyage(null);
    setFormError(null);
    const defaultVessel = vessels[0];
    setVesselId(defaultVessel?.id ?? '');
    setVoyageNumber(`VOY-AD-${Math.floor(100 + Math.random() * 899)}`);
    setServiceLine('Red Sea Express (Sim)');
    setOriginPortCode('AEJEA');
    setOriginPortNameEn('Jebel Ali');
    setOriginPortNameAr('جبل علي');
    setDestinationPortCode('DJJIB');
    setDestinationPortNameEn('Djibouti');
    setDestinationPortNameAr('جيبوتي');
    setPreviousPortsCsv('OMSLM');
    setNextPortsCsv('SAJED');
    const nowPlus4h = new Date(Date.now() + 4 * 3600_000).toISOString();
    const nowPlus28h = new Date(Date.now() + 28 * 3600_000).toISOString();
    setEtaLocal(toDatetimeLocalValue(nowPlus4h));
    setEtdLocal(toDatetimeLocalValue(nowPlus28h));
    setAtaLocal('');
    setAtdLocal('');
    setStatus('planned');
    setIsPublicSchedule(true);
    setIsModalOpen(true);
  };

  const openEditModal = (v: Voyage) => {
    setEditingVoyage(v);
    setFormError(null);
    setVesselId(v.vesselId);
    setVoyageNumber(v.voyageNumber);
    setServiceLine(v.serviceLine);
    setOriginPortCode(v.originPortCode);
    setOriginPortNameEn(v.originPortNameEn);
    setOriginPortNameAr(v.originPortNameAr);
    setDestinationPortCode(v.destinationPortCode);
    setDestinationPortNameEn(v.destinationPortNameEn);
    setDestinationPortNameAr(v.destinationPortNameAr);
    setPreviousPortsCsv(v.previousPorts.join(', '));
    setNextPortsCsv(v.nextPorts.join(', '));
    setEtaLocal(toDatetimeLocalValue(v.eta ?? v.scheduledArrivalDate));
    setEtdLocal(toDatetimeLocalValue(v.etd ?? v.departureDate));
    setAtaLocal(toDatetimeLocalValue(v.ata));
    setAtdLocal(toDatetimeLocalValue(v.atd));
    setStatus(v.status);
    setIsPublicSchedule(v.isPublicSchedule ?? true);
    setIsModalOpen(true);
  };

  const parseCsvPorts = (csv: string): string[] =>
    csv
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const selectedVessel = vessels.find((v) => v.id === vesselId);
    if (!selectedVessel) {
      setFormError(localize('Please select a vessel.', 'يرجى اختيار السفينة.'));
      return;
    }
    if (!voyageNumber.trim() || !originPortCode.trim() || !destinationPortCode.trim()) {
      setFormError(
        localize(
          'Voyage number, origin port code, and destination port code are required.',
          'رقم الرحلة ورمز ميناء المغادرة وميناء الوجهة مطلوبة.'
        )
      );
      return;
    }

    const etaIso = fromDatetimeLocalToAdenIso(etaLocal);
    const etdIso = etdLocal ? fromDatetimeLocalToAdenIso(etdLocal) : undefined;
    const ataIso = ataLocal ? fromDatetimeLocalToAdenIso(ataLocal) : undefined;
    const atdIso = atdLocal ? fromDatetimeLocalToAdenIso(atdLocal) : undefined;

    if (!etaIso) {
      setFormError(localize('ETA in Aden is required.', 'موعد الوصول المتوقع (ETA) مطلوب.'));
      return;
    }

    setIsSaving(true);
    const now = new Date().toISOString();

    try {
      const payloadFields = {
        voyageNumber: voyageNumber.trim().toUpperCase(),
        vesselId: selectedVessel.id,
        vesselName: selectedVessel.name,
        imoNumber: selectedVessel.imoNumber,
        serviceLine: serviceLine.trim() || 'Aden Maritime Corridor (Sim)',
        originPortCode: originPortCode.trim().toUpperCase(),
        originPortNameEn: originPortNameEn.trim() || originPortCode.trim().toUpperCase(),
        originPortNameAr: originPortNameAr.trim() || originPortNameEn.trim() || originPortCode.trim().toUpperCase(),
        destinationPortCode: destinationPortCode.trim().toUpperCase(),
        destinationPortNameEn: destinationPortNameEn.trim() || destinationPortCode.trim().toUpperCase(),
        destinationPortNameAr:
          destinationPortNameAr.trim() ||
          destinationPortNameEn.trim() ||
          destinationPortCode.trim().toUpperCase(),
        previousPorts: parseCsvPorts(previousPortsCsv),
        nextPorts: parseCsvPorts(nextPortsCsv),
        scheduledArrivalDate: etaIso,
        departureDate: etdIso,
        eta: etaIso,
        etd: etdIso,
        ata: ataIso,
        atd: atdIso,
        status,
        isPublicSchedule,
        updatedAt: now,
        updatedBy: user.uid,
      };

      if (editingVoyage) {
        const updated = await voyagesService.update(editingVoyage.id, payloadFields, session);
        await auditService.logActivity(
          {
            actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
            action: 'update',
            entityType: 'voyage',
            entityId: updated.id,
            entityReference: updated.voyageNumber,
            summaryEn: `Updated voyage ${updated.voyageNumber} for ${updated.vesselName}.`,
            summaryAr: `تحديث بيانات الرحلة ${updated.voyageNumber} للسفينة ${updated.vesselName}.`,
          },
          session
        );
        setVoyages((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      } else {
        const created = await voyagesService.create(
          {
            id: `voy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            ...payloadFields,
            createdAt: now,
            createdBy: user.uid,
            isSimulated: true,
          },
          session
        );
        await auditService.logActivity(
          {
            actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
            action: 'create',
            entityType: 'voyage',
            entityId: created.id,
            entityReference: created.voyageNumber,
            summaryEn: `Scheduled voyage ${created.voyageNumber} (${created.originPortCode} -> ${created.destinationPortCode}).`,
            summaryAr: `جدولة الرحلة البحرية ${created.voyageNumber} (${created.originPortCode} -> ${created.destinationPortCode}).`,
          },
          session
        );
        setVoyages((prev) => [created, ...prev]);
      }

      setIsModalOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : localize('Unable to save voyage record.', 'تعذر حفظ سجل الرحلة.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {localize('Voyages & Maritime Corridors', 'الرحلات والخطوط الملاحية')}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {localize(
              'Origin, destination, intermediate port rotation, and ETA/ETD vs. ATA/ATD schedules (AST)',
              'ميناء المغادرة والوجهة والموانئ الوسيطة ومواعيد الوصول والمغادرة المتوقعة والفعلية'
            )}
            {' · '}
            <span className="font-mono tabular-nums text-foreground">
              {filteredVoyages.length}
            </span>{' '}
            {localize('voyages', 'رحلة')}
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{localize('Schedule Voyage', 'جدولة رحلة')}</span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3.5">
        <div className="relative min-w-[240px] flex-1">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={localize(
              'Search voyage #, vessel, IMO, or port code...',
              'ابحث برقم الرحلة أو السفينة أو رمز الميناء...'
            )}
            className="w-full rounded-md border border-input bg-background py-2 ps-9 pe-3 text-xs text-foreground focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', ...VOYAGE_STATUSES] as const).map((st) => {
            const active = statusFilter === st;
            const label =
              st === 'all'
                ? localize('All', 'الكل')
                : getVoyageStatusMeta(st, localize).label;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  'rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted/60 text-muted-foreground hover:text-foreground'
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-foreground">
          {error}
        </div>
      )}

      {/* Voyages Table */}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-start text-xs">
            <thead>
              <tr className="whitespace-nowrap border-b border-border bg-muted/40 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 text-start">{localize('Voyage #', 'رقم الرحلة')}</th>
                <th className="px-3 py-3 text-start">{localize('Vessel & IMO', 'السفينة')}</th>
                <th className="px-3 py-3 text-start">{localize('Port Rotation', 'مسار الموانئ')}</th>
                <th className="px-3 py-3 text-start">{localize('ETA / ATA (AST)', 'الوصول المتوقع / الفعلي')}</th>
                <th className="px-3 py-3 text-start">{localize('ETD / ATD (AST)', 'المغادرة المتوقعة / الفعلية')}</th>
                <th className="px-3 py-3 text-start">{localize('Status', 'الحالة')}</th>
                <th className="px-4 py-3 text-end">{localize('Actions', 'إجراءات')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={7} className="px-4 py-3.5">
                      <div className="h-4 w-full animate-pulse rounded bg-muted/60" />
                    </td>
                  </tr>
                ))
              ) : filteredVoyages.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                    {localize('No voyages found for this filter.', 'لا توجد رحلات مطابقة للتصفية الحالية.')}
                  </td>
                </tr>
              ) : (
                filteredVoyages.map((voy) => {
                  const m = getVoyageStatusMeta(voy.status, localize);
                  const Icon = m.icon;
                  const etaDisplay = voy.eta ?? voy.scheduledArrivalDate;
                  const etdDisplay = voy.etd ?? voy.departureDate;

                  return (
                    <tr key={voy.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3">
                        <div className="font-mono font-semibold text-foreground" dir="ltr">
                          {voy.voyageNumber}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          {voy.serviceLine}
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        <Link
                          to={`/vessels/${voy.vesselId}`}
                          className="font-medium text-foreground hover:text-primary"
                        >
                          {voy.vesselName}
                        </Link>
                        <div className="mt-0.5 font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
                          IMO {voy.imoNumber}
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        <div className="font-medium text-foreground">
                          {localize(voy.originPortNameEn, voy.originPortNameAr)} ({voy.originPortCode})
                          {' → '}
                          <span className="text-primary">YEADE</span>
                          {' → '}
                          {localize(voy.destinationPortNameEn, voy.destinationPortNameAr)} ({voy.destinationPortCode})
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-muted-foreground" dir="ltr">
                          {voy.previousPorts.length > 0
                            ? `Prev: ${voy.previousPorts.join(', ')}`
                            : 'Direct'}
                          {voy.nextPorts.length > 0
                            ? ` · Next: ${voy.nextPorts.join(', ')}`
                            : ''}
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        <div className="font-mono tabular-nums text-foreground" dir="ltr">
                          ETA: {formatAstDateTime(etaDisplay)}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
                          ATA: {voy.ata ? formatAstDateTime(voy.ata) : '—'}
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        <div className="font-mono tabular-nums text-foreground" dir="ltr">
                          ETD: {formatAstDateTime(etdDisplay)}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
                          ATD: {voy.atd ? formatAstDateTime(voy.atd) : '—'}
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        <span className={cn('inline-flex items-center gap-1.5 font-medium', m.colorClass)}>
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{m.label}</span>
                        </span>
                      </td>

                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          {canUpdate && (
                            <button
                              type="button"
                              onClick={() => openEditModal(voy)}
                              aria-label={localize(`Edit voyage ${voy.voyageNumber}`, `تعديل رحلة ${voy.voyageNumber}`)}
                              className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-primary/50 hover:text-primary"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                              <span>{localize('Edit', 'تعديل')}</span>
                            </button>
                          )}
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeletingVoyage(voy)}
                              aria-label={localize(`Delete voyage ${voy.voyageNumber}`, `حذف رحلة ${voy.voyageNumber}`)}
                              title={localize('Delete Voyage (Super Admin)', 'حذف الرحلة (مدير النظام الأعلى)')}
                              className="rounded-md border border-status-critical/35 bg-status-critical/10 p-1.5 text-status-critical transition-colors hover:bg-status-critical/20"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Voyage Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="voyage-modal-title"
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-border bg-card shadow-2xl"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-card px-5 py-4">
              <div className="flex items-center gap-2">
                <Navigation className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2 id="voyage-modal-title" className="text-sm font-semibold text-foreground">
                  {editingVoyage
                    ? localize('Edit Voyage Schedule', 'تعديل جدول الرحلة')
                    : localize('Schedule New Voyage', 'جدولة رحلة بحرية جديدة')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label={localize('Close modal', 'إغلاق')}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5 text-xs">
              {formError && (
                <div role="alert" className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-status-critical">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Vessel *', 'السفينة *')}
                  </label>
                  <select
                    value={vesselId}
                    onChange={(e) => setVesselId(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                  >
                    {vessels.map((v) => (
                      <option key={v.id} value={v.id}>
                        {locale === 'ar' ? (v.nameAr ?? v.name) : v.name} (IMO {v.imoNumber})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Voyage Number *', 'رقم الرحلة *')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={voyageNumber}
                    onChange={(e) => setVoyageNumber(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono uppercase text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Service Line', 'الخط الملاحي')}
                  </label>
                  <input
                    type="text"
                    value={serviceLine}
                    onChange={(e) => setServiceLine(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Voyage Status', 'حالة الرحلة')}
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as VoyageStatus)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                  >
                    {VOYAGE_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {getVoyageStatusMeta(st, localize).label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Origin Port Code (UN/LOCODE) *', 'رمز ميناء المغادرة *')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={originPortCode}
                    onChange={(e) => setOriginPortCode(e.target.value.toUpperCase())}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono uppercase text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Origin Port Name (EN)', 'اسم ميناء المغادرة')}
                  </label>
                  <input
                    type="text"
                    value={originPortNameEn}
                    onChange={(e) => setOriginPortNameEn(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Destination Port Code *', 'رمز ميناء الوجهة *')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={destinationPortCode}
                    onChange={(e) => setDestinationPortCode(e.target.value.toUpperCase())}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono uppercase text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Destination Port Name (EN)', 'اسم ميناء الوجهة')}
                  </label>
                  <input
                    type="text"
                    value={destinationPortNameEn}
                    onChange={(e) => setDestinationPortNameEn(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Previous Intermediate Ports (CSV)', 'الموانئ السابقة (مفصولة بفاصلة)')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={previousPortsCsv}
                    onChange={(e) => setPreviousPortsCsv(e.target.value)}
                    placeholder="AEJEA, OMSLM"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono uppercase text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Next Intermediate Ports (CSV)', 'الموانئ التالية (مفصولة بفاصلة)')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={nextPortsCsv}
                    onChange={(e) => setNextPortsCsv(e.target.value)}
                    placeholder="DJJIB, SAJED"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono uppercase text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('ETA Aden (AST) *', 'الوصول المتوقع ETA (توقيت عدن) *')}
                  </label>
                  <input
                    type="datetime-local"
                    dir="ltr"
                    value={etaLocal}
                    onChange={(e) => setEtaLocal(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('ETD Aden (AST)', 'المغادرة المتوقعة ETD (توقيت عدن)')}
                  </label>
                  <input
                    type="datetime-local"
                    dir="ltr"
                    value={etdLocal}
                    onChange={(e) => setEtdLocal(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('ATA Actual Arrival (AST)', 'الوصول الفعلي ATA')}
                  </label>
                  <input
                    type="datetime-local"
                    dir="ltr"
                    value={ataLocal}
                    onChange={(e) => setAtaLocal(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('ATD Actual Departure (AST)', 'المغادرة الفعلية ATD')}
                  </label>
                  <input
                    type="datetime-local"
                    dir="ltr"
                    value={atdLocal}
                    onChange={(e) => setAtdLocal(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <label className="flex items-center gap-2 text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={isPublicSchedule}
                    onChange={(e) => setIsPublicSchedule(e.target.checked)}
                    className="h-4 w-4 rounded border-input accent-primary"
                  />
                  <span>{localize('Visible on public schedule', 'ظهور في الجدول العام')}</span>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="rounded-md border border-border bg-background px-3.5 py-2 font-medium text-foreground hover:bg-muted"
                  >
                    {localize('Cancel', 'إلغاء')}
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60"
                  >
                    {isSaving
                      ? localize('Saving...', 'جارٍ الحفظ...')
                      : localize('Save Voyage', 'حفظ الرحلة')}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {isSuperAdmin && (
        <DeleteConfirmModal
          isOpen={Boolean(deletingVoyage)}
          titleEn="Delete Voyage Record"
          titleAr="حذف سجل الرحلة"
          itemLabel={
            deletingVoyage
              ? `${deletingVoyage.voyageNumber} — ${deletingVoyage.vesselName}`
              : ''
          }
          itemReference={
            deletingVoyage
              ? `${deletingVoyage.originPortCode} → YEADE → ${deletingVoyage.destinationPortCode}`
              : undefined
          }
          consequenceEn="Any port calls tied to this voyage will be removed and occupied berths will be released to available."
          consequenceAr="سيتم حذف طلبات الرسو المرتبطة بهذه الرحلة وتحرير الأرصفة المشغولة تلقائياً إلى حالة متاح."
          onClose={() => setDeletingVoyage(null)}
          onConfirm={async () => {
            if (!deletingVoyage) return;
            const actorName = locale === 'ar' ? user.fullNameAr : user.fullNameEn;
            const res = await deleteService.deleteVoyage(deletingVoyage, session, actorName);
            setVoyages((prev) => prev.filter((item) => item.id !== deletingVoyage.id));
            showToast({
              title: localize('Voyage Deleted', 'تم حذف الرحلة'),
              description: localize(res.summaryEn, res.summaryAr),
              variant: 'success',
            });
          }}
        />
      )}
    </div>
  );
}
