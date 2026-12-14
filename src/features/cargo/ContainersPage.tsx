import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Container as ContainerIcon,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Snowflake,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { useToast } from '../../app/providers/ToastProvider';
import { DeleteConfirmModal } from '../../components/common/DeleteConfirmModal';
import { getRoleDefinition } from '../../lib/rbac/permissions';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import {
  auditService,
  containersService,
  deleteService,
  manifestsService,
  shipmentsService,
  terminalsService,
} from '../../services';
import {
  UserRole,
  type Container,
  type ContainerIsoType,
  type ContainerLoadStatus,
  type ContainerStatus,
  type Manifest,
  type Shipment,
  type Terminal,
} from '../../types/database';
import {
  CONTAINER_STATUS_OPTIONS,
  getContainerStatusMeta,
  ISO_TYPE_OPTIONS,
} from './cargoFormatters';
import {
  recomputeManifestTotals,
  recomputeShipmentContainerCount,
  validateContainerInput,
} from './cargoLogic';

export function ContainersPage() {
  const { localize, locale } = useLocale();
  const { role, user, can } = useAuth();
  const { showToast } = useToast();
  const roleDef = getRoleDefinition(role);

  const [containers, setContainers] = useState<Container[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [manifests, setManifests] = useState<Manifest[]>([]);
  const [terminals, setTerminals] = useState<Terminal[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(
    () => searchParams.get('search') ?? searchParams.get('q') ?? ''
  );
  const [statusFilter, setStatusFilter] = useState<'all' | ContainerStatus>('all');
  const [isoFilter, setIsoFilter] = useState<'all' | ContainerIsoType>('all');
  const [reeferOnly, setReeferOnly] = useState(false);

  useEffect(() => {
    const param = searchParams.get('search') ?? searchParams.get('q');
    if (param !== null) {
      setSearch(param);
    }
  }, [searchParams]);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingContainer, setEditingContainer] = useState<Container | null>(null);
  const [deletingContainer, setDeletingContainer] = useState<Container | null>(null);

  const [containerNumber, setContainerNumber] = useState('');
  const [isoType, setIsoType] = useState<ContainerIsoType>('40HC');
  const [loadStatus, setLoadStatus] = useState<ContainerLoadStatus>('full');
  const [status, setStatus] = useState<ContainerStatus>('in_yard');
  const [shipmentId, setShipmentId] = useState('');
  const [terminalId, setTerminalId] = useState('term-act');
  const [block, setBlock] = useState('A4');
  const [bay, setBay] = useState('10');
  const [row, setRow] = useState('03');
  const [tier, setTier] = useState('1');
  const [sealNumber, setSealNumber] = useState('SL-884120');
  const [tareWeightKg, setTareWeightKg] = useState('3900');
  const [grossWeightKg, setGrossWeightKg] = useState('24600');
  const [isReefer, setIsReefer] = useState(false);
  const [setTemperatureC, setSetTemperatureC] = useState('-18');
  const [isHazmat, setIsHazmat] = useState(false);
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

  const canCreate = roleDef.isInternalStaff && can('cargo', 'create');
  const canUpdate = roleDef.isInternalStaff && can('cargo', 'update');
  const isSuperAdmin = role === UserRole.SUPER_ADMIN;

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [cntRes, shpRes, termRes, mnfRes] = await Promise.all([
        containersService.list({ session, pageSize: 250 }),
        shipmentsService.list({ session, pageSize: 200 }),
        terminalsService.list({ session, pageSize: 50 }),
        roleDef.isInternalStaff
          ? manifestsService.list({ session, pageSize: 100 })
          : Promise.resolve({ items: [] as Manifest[] }),
      ]);
      setContainers(cntRes.items);
      setShipments(shpRes.items);
      setTerminals(termRes.items);
      setManifests(mnfRes.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load containers.', 'تعذر تحميل سجل الحاويات.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [session, roleDef.isInternalStaff, localize]);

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

  const filteredContainers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return containers.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (isoFilter !== 'all' && c.isoType !== isoFilter) return false;
      if (reeferOnly && !c.isReefer) return false;
      if (q) {
        const hay = `${c.containerNumber} ${c.billOfLadingNumber ?? ''} ${c.vesselName ?? ''} ${c.sealNumber ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [containers, search, statusFilter, isoFilter, reeferOnly]);

  const summary = useMemo(() => {
    return {
      total: containers.length,
      inYard: containers.filter((c) => c.status === 'in_yard').length,
      reefers: containers.filter((c) => c.isReefer).length,
      holds: containers.filter((c) => c.status === 'customs_hold' || c.status === 'inspection')
        .length,
    };
  }, [containers]);

  const openCreateModal = () => {
    setEditingContainer(null);
    setFormError(null);
    const num = Math.floor(1000000 + Math.random() * 8999999);
    setContainerNumber(`MSCU${num}`);
    setIsoType('40HC');
    setLoadStatus('full');
    setStatus('in_yard');
    setShipmentId(shipments[0]?.id ?? '');
    setTerminalId(terminals[0]?.id ?? 'term-act');
    setBlock('B2');
    setBay('14');
    setRow('05');
    setTier('1');
    setSealNumber(`SL-${Math.floor(100000 + Math.random() * 899999)}`);
    setTareWeightKg('3900');
    setGrossWeightKg('24800');
    setIsReefer(false);
    setSetTemperatureC('-18');
    setIsHazmat(false);
    setIsModalOpen(true);
  };

  const openEditModal = (c: Container) => {
    setEditingContainer(c);
    setFormError(null);
    setContainerNumber(c.containerNumber);
    setIsoType(c.isoType);
    setLoadStatus(c.loadStatus);
    setStatus(c.status);
    setShipmentId(c.shipmentId ?? '');
    setTerminalId(c.terminalId ?? 'term-act');
    setBlock(c.yardLocation?.block ?? 'A1');
    setBay(c.yardLocation?.bay ?? '01');
    setRow(c.yardLocation?.row ?? '01');
    setTier(String(c.yardLocation?.tier ?? 1));
    setSealNumber(c.sealNumber ?? '');
    setTareWeightKg(String(c.tareWeightKg));
    setGrossWeightKg(String(c.grossWeightKg));
    setIsReefer(c.isReefer);
    setSetTemperatureC(String(c.setTemperatureC ?? -18));
    setIsHazmat(c.isHazmat);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const tare = Number(tareWeightKg);
    const gross = Number(grossWeightKg);
    const temp = isReefer ? Number(setTemperatureC) : undefined;

    const validation = validateContainerInput(
      {
        containerNumber,
        tareWeightKg: tare,
        grossWeightKg: gross,
        isReefer,
        setTemperatureC: temp,
      },
      containers,
      editingContainer?.id
    );

    if (!validation.valid) {
      setFormError(validation.errors.map((err) => localize(err.en, err.ar)).join(' '));
      return;
    }

    setIsSaving(true);
    try {
      const cleanIso = containerNumber.trim().toUpperCase();
      const linkedShipment = shipments.find((s) => s.id === shipmentId);
      const linkedManifest = linkedShipment
        ? manifests.find((m) => m.id === linkedShipment.manifestId)
        : undefined;

      const payload = {
        containerNumber: cleanIso,
        isoType,
        loadStatus,
        status,
        shipmentId: linkedShipment?.id,
        manifestId: linkedShipment?.manifestId,
        billOfLadingNumber: linkedShipment?.billOfLadingNumber,
        portCallId: linkedShipment?.portCallId,
        vesselName: linkedManifest?.vesselName ?? editingContainer?.vesselName,
        terminalId,
        yardLocation:
          status === 'in_yard' || status === 'customs_hold' || status === 'cleared'
            ? {
                block: block.trim().toUpperCase() || 'A1',
                bay: bay.trim().padStart(2, '0'),
                row: row.trim().padStart(2, '0'),
                tier: Math.max(1, Number(tier) || 1),
              }
            : editingContainer?.yardLocation,
        sealNumber: loadStatus === 'full' ? sealNumber.trim() || undefined : undefined,
        tareWeightKg: tare,
        grossWeightKg: gross,
        vgmKg: gross,
        isReefer,
        setTemperatureC: isReefer ? temp : undefined,
        currentTemperatureC: isReefer ? temp : undefined,
        isHazmat,
        consigneeOrgId: linkedShipment?.consigneeOrgId,
        dwellDays: editingContainer?.dwellDays ?? 0,
      };

      const nowIso = new Date().toISOString();
      let savedContainer: Container;
      if (editingContainer) {
        savedContainer = await containersService.update(
          editingContainer.id,
          { ...payload, updatedAt: nowIso, updatedBy: user.uid },
          session
        );
      } else {
        savedContainer = await containersService.create(
          {
            id: `cnt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            ...payload,
            createdAt: nowIso,
            updatedAt: nowIso,
            createdBy: user.uid,
            updatedBy: user.uid,
            isSimulated: true,
          },
          session
        );
      }

      // Transactional Rollup: sync Shipment containerCount & Manifest totalContainers
      const nextContainers = editingContainer
        ? containers.map((c) => (c.id === savedContainer.id ? savedContainer : c))
        : [...containers, savedContainer];

      if (linkedShipment) {
        const cntCount = recomputeShipmentContainerCount(linkedShipment.id, nextContainers);
        await shipmentsService.update(linkedShipment.id, { containerCount: cntCount }, session);
      }
      if (linkedManifest) {
        const mnfTotals = recomputeManifestTotals(linkedManifest, shipments, nextContainers);
        await manifestsService.update(linkedManifest.id, mnfTotals, session);
      }

      await auditService.logActivity(
        {
          actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
          action: editingContainer ? 'update' : 'create',
          severity: status === 'customs_hold' ? 'warning' : 'info',
          entityType: 'container',
          entityId: savedContainer.id,
          entityReference: savedContainer.containerNumber,
          summaryEn: `${editingContainer ? 'Updated' : 'Registered'} container ${savedContainer.containerNumber} (${savedContainer.isoType}).`,
          summaryAr: `${editingContainer ? 'تحديث' : 'تسجيل'} الحاوية ${savedContainer.containerNumber} (${savedContainer.isoType}).`,
        },
        session
      );

      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : localize('Unable to save container.', 'تعذر حفظ بيانات الحاوية.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {localize('Containers Inventory & Yard Slots', 'سجل الحاويات وتوزيع الساحات')}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {localize(
              'ISO 6346 container fleet, reefer telemetry, VGM weights, and terminal yard coordinates',
              'إدارة الحاويات وفق ISO 6346 ومراقبة التبريد والأوزان المعتمدة (VGM) ومواقع الساحات'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/shipments"
            className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-muted"
          >
            <span>{localize('Shipments', 'الشحنات')}</span>
          </Link>
          {canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground hover:opacity-95"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{localize('Add Container', 'إضافة حاوية')}</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border bg-card p-3.5">
          <span className="text-[11px] font-medium text-muted-foreground">
            {localize('Tracked Containers', 'إجمالي الحاويات')}
          </span>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
            {summary.total}
          </p>
        </div>
        <div className="rounded-lg border bg-card p-3.5">
          <span className="text-[11px] font-medium text-muted-foreground">
            {localize('Stacked in Yard', 'في ساحة المحطة')}
          </span>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-primary">
            {summary.inYard}
          </p>
        </div>
        <div className="rounded-lg border bg-card p-3.5">
          <span className="text-[11px] font-medium text-muted-foreground">
            {localize('Active Reefers', 'حاويات مبردة')}
          </span>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-status-info">
            {summary.reefers}
          </p>
        </div>
        <div className="rounded-lg border bg-card p-3.5">
          <span className="text-[11px] font-medium text-muted-foreground">
            {localize('Inspection / Hold', 'قيد المعاينة / الحجز')}
          </span>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-status-warning">
            {summary.holds}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 lg:max-w-sm">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={localize(
              'Search ISO Number (e.g. MSCU4829104) or B/L...',
              'بحث برقم الحاوية (مثل MSCU4829104) أو البوليصة...'
            )}
            className="w-full rounded-md border bg-background py-2 ps-9 pe-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={localize('Status Filter', 'تصفية الحالة')}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ContainerStatus)}
            className="rounded-md border bg-background px-2.5 py-1.5 text-xs text-foreground"
          >
            <option value="all">{localize('All Statuses', 'جميع الحالات')}</option>
            {CONTAINER_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {getContainerStatusMeta(st, localize).label}
              </option>
            ))}
          </select>

          <select
            aria-label={localize('ISO Type Filter', 'تصفية نوع ISO')}
            value={isoFilter}
            onChange={(e) => setIsoFilter(e.target.value as 'all' | ContainerIsoType)}
            className="rounded-md border bg-background px-2.5 py-1.5 text-xs text-foreground"
          >
            <option value="all">{localize('All ISO Types', 'جميع الأنواع')}</option>
            {ISO_TYPE_OPTIONS.map((iso) => (
              <option key={iso} value={iso}>
                {iso}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setReeferOnly((prev) => !prev)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors',
              reeferOnly
                ? 'border-status-info bg-status-info/15 text-status-info'
                : 'bg-background text-muted-foreground hover:text-foreground'
            )}
          >
            <Snowflake className="h-3.5 w-3.5" />
            <span>{localize('Reefers Only', 'المبردة فقط')}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-status-critical/40 bg-status-critical/10 px-4 py-3 text-sm text-status-critical">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Containers Table */}
      <div className="overflow-hidden rounded-lg border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-start text-sm">
            <thead>
              <tr className="border-b bg-surface-sunken/60 text-xs font-medium text-muted-foreground">
                <th className="px-4 py-3 text-start">{localize('Container ISO', 'رقم الحاوية')}</th>
                <th className="px-4 py-3 text-start">{localize('Type / Load', 'النوع والحمولة')}</th>
                <th className="px-4 py-3 text-start">{localize('B/L & Vessel', 'البوليصة والسفينة')}</th>
                <th className="px-4 py-3 text-start">{localize('Yard Slot', 'موقع الساحة')}</th>
                <th className="px-4 py-3 text-start">{localize('VGM & Telemetry', 'الوزن والتبريد')}</th>
                <th className="px-4 py-3 text-start">{localize('Dwell', 'فترة المكوث')}</th>
                <th className="px-4 py-3 text-start">{localize('Status', 'الحالة')}</th>
                <th className="px-4 py-3 text-end">{localize('Actions', 'إجراءات')}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-xs text-muted-foreground">
                    {localize('Loading containers...', 'جاري تحميل الحاويات...')}
                  </td>
                </tr>
              ) : filteredContainers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-xs text-muted-foreground">
                    {localize('No containers match your query.', 'لا توجد حاويات مطابقة.')}
                  </td>
                </tr>
              ) : (
                filteredContainers.map((c) => {
                  const meta = getContainerStatusMeta(c.status, localize);
                  const StatusIcon = meta.icon;
                  const tempDrift =
                    c.isReefer &&
                    c.setTemperatureC !== undefined &&
                    c.currentTemperatureC !== undefined &&
                    Math.abs(c.currentTemperatureC - c.setTemperatureC) > 1.2;
                  return (
                    <tr key={c.id} className="transition-colors hover:bg-muted/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <ContainerIcon className="h-3.5 w-3.5 text-primary" />
                          <span dir="ltr" className="font-mono text-xs font-semibold text-foreground">
                            {c.containerNumber}
                          </span>
                          {c.isReefer && <Snowflake className="h-3.5 w-3.5 text-status-info" />}
                          {c.isHazmat && <ShieldAlert className="h-3.5 w-3.5 text-status-warning" />}
                        </div>
                        {c.sealNumber && (
                          <p dir="ltr" className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                            Seal {c.sealNumber}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3 text-xs">
                        <span dir="ltr" className="font-mono font-medium text-foreground">
                          {c.isoType}
                        </span>{' '}
                        <span className="text-muted-foreground">
                          · {c.loadStatus === 'full' ? localize('Full', 'مملوءة') : localize('Empty', 'فارغة')}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-xs">
                        <p dir="ltr" className="font-mono font-medium text-foreground">
                          {c.billOfLadingNumber ?? localize('Empty Stock', 'مخزون فارغ')}
                        </p>
                        <p className="text-[11px] text-muted-foreground">{c.vesselName ?? '—'}</p>
                      </td>

                      <td className="px-4 py-3 font-mono text-xs text-foreground">
                        {c.yardLocation ? (
                          <span dir="ltr">
                            {c.yardLocation.block}-{c.yardLocation.bay}-{c.yardLocation.row} · T
                            {c.yardLocation.tier}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-xs">
                        <span dir="ltr" className="font-mono tabular-nums text-foreground">
                          {(c.grossWeightKg / 1000).toFixed(1)} t
                        </span>
                        {c.isReefer && (
                          <p
                            dir="ltr"
                            className={cn(
                              'font-mono text-[11px]',
                              tempDrift ? 'text-status-warning' : 'text-status-info'
                            )}
                          >
                            Set {c.setTemperatureC}°C / Now {c.currentTemperatureC ?? c.setTemperatureC}°C
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-muted-foreground">
                        {c.dwellDays}d
                      </td>

                      <td className="px-4 py-3">
                        <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium', meta.colorClass)}>
                          <StatusIcon className="h-3.5 w-3.5 shrink-0" />
                          <span>{meta.label}</span>
                        </span>
                      </td>

                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            to={`/tracking?q=${encodeURIComponent(c.containerNumber)}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                          >
                            <span>{localize('Track', 'تتبع')}</span>
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                          {canUpdate && (
                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              aria-label={localize('Edit Container', 'تعديل الحاوية')}
                              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeletingContainer(c)}
                              aria-label={localize(`Delete container ${c.containerNumber}`, `حذف الحاوية ${c.containerNumber}`)}
                              title={localize('Delete Container (Super Admin)', 'حذف الحاوية (مدير النظام الأعلى)')}
                              className="rounded border border-status-critical/35 bg-status-critical/10 p-1 text-status-critical hover:bg-status-critical/20"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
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

      {/* Create / Edit Container Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="container-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 id="container-modal-title" className="text-base font-semibold text-foreground">
                {editingContainer
                  ? localize('Edit Container Record', 'تعديل بيانات الحاوية')
                  : localize('Register Container (ISO 6346)', 'تسجيل حاوية جديدة (ISO 6346)')}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label={localize('Close', 'إغلاق')}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {formError && (
                <div className="rounded-md border border-status-critical/40 bg-status-critical/10 px-3 py-2 text-xs text-status-critical">
                  {formError}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Container ISO Number', 'رقم الحاوية (ISO 6346)')} *
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    maxLength={11}
                    placeholder="MSCU4829104"
                    value={containerNumber}
                    onChange={(e) => setContainerNumber(e.target.value.toUpperCase())}
                    className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm text-foreground focus:border-ring focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('ISO Size / Type', 'النوع والمقاس')}
                  </label>
                  <select
                    value={isoType}
                    onChange={(e) => {
                      const next = e.target.value as ContainerIsoType;
                      setIsoType(next);
                      if (next === '20RF' || next === '40RF') setIsReefer(true);
                    }}
                    className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm text-foreground"
                  >
                    {ISO_TYPE_OPTIONS.map((iso) => (
                      <option key={iso} value={iso}>
                        {iso}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Status', 'الحالة')}
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ContainerStatus)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground"
                  >
                    {CONTAINER_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {getContainerStatusMeta(st, localize).label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Linked Shipment (B/L)', 'الشحنة المرتبطة (البوليصة)')}
                  </label>
                  <select
                    value={shipmentId}
                    onChange={(e) => setShipmentId(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-xs text-foreground"
                  >
                    <option value="">{localize('Unlinked / Empty Stock', 'غير مرتبطة (فارغة)')}</option>
                    {shipments.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.billOfLadingNumber} — {locale === 'ar' ? s.consigneeNameAr : s.consigneeNameEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Terminal', 'المحطة')}
                  </label>
                  <select
                    value={terminalId}
                    onChange={(e) => setTerminalId(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-xs text-foreground"
                  >
                    {terminals.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code} — {locale === 'ar' ? t.nameAr : t.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Yard Coordinates & Weights */}
              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Yard Block', 'المربع')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={block}
                    onChange={(e) => setBlock(e.target.value)}
                    className="w-full rounded-md border bg-background px-2.5 py-2 font-mono text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Bay', 'الباي')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={bay}
                    onChange={(e) => setBay(e.target.value)}
                    className="w-full rounded-md border bg-background px-2.5 py-2 font-mono text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Row', 'الصف')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={row}
                    onChange={(e) => setRow(e.target.value)}
                    className="w-full rounded-md border bg-background px-2.5 py-2 font-mono text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Tier', 'الطبقة')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={tier}
                    onChange={(e) => setTier(e.target.value)}
                    className="w-full rounded-md border bg-background px-2.5 py-2 font-mono text-xs text-foreground"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Load Status', 'حالة التعبئة')}
                  </label>
                  <select
                    value={loadStatus}
                    onChange={(e) => setLoadStatus(e.target.value as ContainerLoadStatus)}
                    className="w-full rounded-md border bg-background px-2.5 py-2 text-xs text-foreground"
                  >
                    <option value="full">{localize('Full', 'مملوءة')}</option>
                    <option value="empty">{localize('Empty', 'فارغة')}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Seal Number', 'رقم الختم')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={sealNumber}
                    onChange={(e) => setSealNumber(e.target.value)}
                    className="w-full rounded-md border bg-background px-2.5 py-2 font-mono text-xs text-foreground"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Tare (kg)', 'الوزن الفارغ')} *
                  </label>
                  <input
                    type="number"
                    min={500}
                    required
                    value={tareWeightKg}
                    onChange={(e) => setTareWeightKg(e.target.value)}
                    className="w-full rounded-md border bg-background px-2.5 py-2 font-mono text-xs text-foreground"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Gross VGM (kg)', 'الوزن الإجمالي')} *
                  </label>
                  <input
                    type="number"
                    min={500}
                    required
                    value={grossWeightKg}
                    onChange={(e) => setGrossWeightKg(e.target.value)}
                    className="w-full rounded-md border bg-background px-2.5 py-2 font-mono text-xs text-foreground"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 border-t pt-3 text-xs">
                <label className="inline-flex items-center gap-2 text-foreground">
                  <input
                    type="checkbox"
                    checked={isReefer}
                    onChange={(e) => setIsReefer(e.target.checked)}
                  />
                  <span>{localize('Reefer Temperature Controlled', 'حاوية مبردة')}</span>
                </label>

                {isReefer && (
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">
                      {localize('Setpoint (°C):', 'درجة الحرارة (°م):')}
                    </span>
                    <input
                      type="number"
                      step="0.5"
                      value={setTemperatureC}
                      onChange={(e) => setSetTemperatureC(e.target.value)}
                      className="w-20 rounded-md border bg-background px-2 py-1 font-mono text-xs text-foreground"
                    />
                  </div>
                )}

                <label className="inline-flex items-center gap-2 text-foreground">
                  <input
                    type="checkbox"
                    checked={isHazmat}
                    onChange={(e) => setIsHazmat(e.target.checked)}
                  />
                  <span>{localize('Hazmat / IMDG', 'مواد خطرة')}</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t pt-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-md border px-4 py-2 text-xs font-medium text-muted-foreground hover:bg-muted"
                >
                  {localize('Cancel', 'إلغاء')}
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-md bg-primary px-4 py-2 text-xs font-medium text-primary-foreground hover:opacity-95 disabled:opacity-60"
                >
                  {isSaving
                    ? localize('Saving...', 'جاري الحفظ...')
                    : editingContainer
                      ? localize('Save Container', 'حفظ التعديلات')
                      : localize('Register Container', 'تسجيل الحاوية')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isSuperAdmin && (
        <DeleteConfirmModal
          isOpen={Boolean(deletingContainer)}
          titleEn="Delete Container Record"
          titleAr="حذف سجل الحاوية"
          itemLabel={
            deletingContainer
              ? `${deletingContainer.containerNumber} (${deletingContainer.isoType})`
              : ''
          }
          itemReference={
            deletingContainer?.billOfLadingNumber
              ? `B/L ${deletingContainer.billOfLadingNumber}`
              : undefined
          }
          consequenceEn="Cargo line items assigned to this container will be cleanly unlinked, public tracking entries removed, and parent shipment/manifest container counts recalculated."
          consequenceAr="سيتم فك ارتباط بنود البضائع المسندة لهذه الحاوية وإزالة سجل التتبع العام وإعادة احتساب أعداد الحاويات في الشحنة والمنافيست."
          onClose={() => setDeletingContainer(null)}
          onConfirm={async () => {
            if (!deletingContainer) return;
            const actorName = locale === 'ar' ? user.fullNameAr : user.fullNameEn;
            const res = await deleteService.deleteContainer(
              deletingContainer,
              session,
              actorName
            );
            await loadData();
            showToast({
              title: localize('Container Deleted', 'تم حذف الحاوية'),
              description: localize(res.summaryEn, res.summaryAr),
              variant: 'success',
            });
          }}
        />
      )}
    </div>
  );
}
