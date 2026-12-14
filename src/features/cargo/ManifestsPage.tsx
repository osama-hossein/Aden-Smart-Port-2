import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Anchor,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  Container as ContainerIcon,
  FileCheck2,
  FileSpreadsheet,
  Package,
  Pencil,
  Plus,
  Route as RouteIcon,
  Search,
  ShieldAlert,
  Ship,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { getRoleDefinition } from '../../lib/rbac/permissions';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import {
  auditService,
  cargoItemsService,
  containersService,
  manifestsService,
  organizationsService,
  portCallsService,
  shipmentsService,
  vesselsService,
  voyagesService,
} from '../../services';
import type {
  CargoItem,
  Container,
  Manifest,
  ManifestDirection,
  ManifestStatus,
  Organization,
  PortCall,
  Shipment,
  Vessel,
  Voyage,
} from '../../types/database';
import { formatAstDateTime } from '../maritime/maritimeFormatters';
import {
  getCargoCategoryLabel,
  getContainerStatusMeta,
  getManifestDirectionLabel,
  getManifestStatusMeta,
  getShipmentStatusMeta,
  MANIFEST_STATUS_OPTIONS,
} from './cargoFormatters';
import { recomputeManifestTotals, validateManifestInput } from './cargoLogic';

export function ManifestsPage() {
  const { localize, locale } = useLocale();
  const { role, user, can } = useAuth();
  const roleDef = getRoleDefinition(role);

  const [manifests, setManifests] = useState<Manifest[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);
  const [cargoItems, setCargoItems] = useState<CargoItem[]>([]);
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [voyages, setVoyages] = useState<Voyage[]>([]);
  const [portCalls, setPortCalls] = useState<PortCall[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(
    () => searchParams.get('search') ?? searchParams.get('q') ?? ''
  );
  const [statusFilter, setStatusFilter] = useState<'all' | ManifestStatus>('all');
  const [directionFilter, setDirectionFilter] = useState<'all' | ManifestDirection>('all');
  const [selectedManifestId, setSelectedManifestId] = useState<string | null>(null);

  useEffect(() => {
    const param = searchParams.get('search') ?? searchParams.get('q');
    if (param !== null) {
      setSearch(param);
    }
  }, [searchParams]);

  // Create / Edit modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingManifest, setEditingManifest] = useState<Manifest | null>(null);
  const [manifestNumber, setManifestNumber] = useState('');
  const [portCallId, setPortCallId] = useState('');
  const [direction, setDirection] = useState<ManifestDirection>('import');
  const [status, setStatus] = useState<ManifestStatus>('submitted');
  const [polCode, setPolCode] = useState('AEJEA');
  const [podCode, setPodCode] = useState('YEADE');
  const [discrepancyNotes, setDiscrepancyNotes] = useState('');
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
  const canVerify = roleDef.isInternalStaff && (can('cargo', 'verify') || can('cargo', 'update'));

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    if (!roleDef.isInternalStaff) {
      setIsLoading(false);
      return;
    }
    try {
      const [mnfRes, shpRes, cntRes, crgRes, vslRes, voyRes, pcRes, orgRes] =
        await Promise.all([
          manifestsService.list({ session, pageSize: 100 }),
          shipmentsService.list({ session, pageSize: 200 }),
          containersService.list({ session, pageSize: 250 }),
          cargoItemsService.list({ session, pageSize: 300 }),
          vesselsService.list({ session, pageSize: 100 }),
          voyagesService.list({ session, pageSize: 100 }),
          portCallsService.list({ session, pageSize: 100 }),
          organizationsService.list({ session, pageSize: 100 }),
        ]);
      setManifests(mnfRes.items);
      setShipments(shpRes.items);
      setContainers(cntRes.items);
      setCargoItems(crgRes.items);
      setVessels(vslRes.items);
      setVoyages(voyRes.items);
      setPortCalls(pcRes.items);
      setOrganizations(orgRes.items);
      if (mnfRes.items.length > 0) {
        setSelectedManifestId((prev) =>
          prev && mnfRes.items.some((m) => m.id === prev) ? prev : mnfRes.items[0].id
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load cargo manifests.', 'تعذر تحميل قوائم الشحن (المنافيست).')
      );
    } finally {
      setIsLoading(false);
    }
  }, [roleDef.isInternalStaff, session, localize]);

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

  const filteredManifests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return manifests.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (directionFilter !== 'all' && m.direction !== directionFilter) return false;
      if (q) {
        const hay = `${m.manifestNumber} ${m.vesselName} ${m.portOfLoadingCode} ${m.portOfDischargeCode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [manifests, search, statusFilter, directionFilter]);

  const selectedManifest = useMemo(
    () =>
      filteredManifests.find((m) => m.id === selectedManifestId) ??
      filteredManifests[0] ??
      null,
    [filteredManifests, selectedManifestId]
  );

  const hierarchyContext = useMemo(() => {
    if (!selectedManifest) return null;
    const portCall = portCalls.find((pc) => pc.id === selectedManifest.portCallId);
    const voyage = voyages.find((v) => v.id === selectedManifest.voyageId);
    const vessel = vessels.find((v) => v.id === selectedManifest.vesselId);
    const agent = organizations.find((o) => o.id === selectedManifest.agentOrgId);
    const linkedShipments = shipments.filter((s) => s.manifestId === selectedManifest.id);
    const totals = recomputeManifestTotals(selectedManifest, shipments, containers);
    return {
      manifest: selectedManifest,
      portCall,
      voyage,
      vessel,
      agent,
      linkedShipments,
      totals,
    };
  }, [selectedManifest, portCalls, voyages, vessels, organizations, shipments, containers]);

  const openCreateModal = () => {
    setEditingManifest(null);
    setFormError(null);
    const defaultPc = portCalls[0];
    const defaultVoy = voyages.find((v) => v.id === defaultPc?.voyageId);
    setManifestNumber(`MNF-ADN-${Math.floor(26100 + Math.random() * 800)}`);
    setPortCallId(defaultPc?.id ?? '');
    setDirection('import');
    setStatus('submitted');
    setPolCode(defaultVoy?.originPortCode ?? 'AEJEA');
    setPodCode(defaultVoy?.destinationPortCode ?? 'YEADE');
    setDiscrepancyNotes('');
    setIsModalOpen(true);
  };

  const openEditModal = (m: Manifest) => {
    setEditingManifest(m);
    setFormError(null);
    setManifestNumber(m.manifestNumber);
    setPortCallId(m.portCallId);
    setDirection(m.direction);
    setStatus(m.status);
    setPolCode(m.portOfLoadingCode);
    setPodCode(m.portOfDischargeCode);
    setDiscrepancyNotes(m.discrepancyNotes ?? '');
    setIsModalOpen(true);
  };

  const handlePortCallSelection = (nextPcId: string) => {
    setPortCallId(nextPcId);
    const pc = portCalls.find((p) => p.id === nextPcId);
    const voy = voyages.find((v) => v.id === pc?.voyageId);
    if (voy) {
      setPolCode(voy.originPortCode);
      setPodCode(voy.destinationPortCode);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const pc = portCalls.find((p) => p.id === portCallId);
    if (!pc) {
      setFormError(localize('Select a valid Port Call.', 'يرجى اختيار زيارة ميناء صالحة.'));
      return;
    }

    const validation = validateManifestInput(
      {
        manifestNumber,
        portCallId: pc.id,
        voyageId: pc.voyageId,
        vesselId: pc.vesselId,
        portOfLoadingCode: polCode,
        portOfDischargeCode: podCode,
      },
      manifests,
      editingManifest?.id
    );

    if (!validation.valid) {
      setFormError(validation.errors.map((err) => localize(err.en, err.ar)).join(' '));
      return;
    }

    setIsSaving(true);
    try {
      const normalizedMnf = manifestNumber.trim().toUpperCase();
      const normalizedPol = polCode.trim().toUpperCase();
      const normalizedPod = podCode.trim().toUpperCase();
      const nowIso = new Date().toISOString();

      if (editingManifest) {
        const totals = recomputeManifestTotals(editingManifest, shipments, containers);
        const updated = await manifestsService.update(
          editingManifest.id,
          {
            manifestNumber: normalizedMnf,
            portCallId: pc.id,
            voyageId: pc.voyageId,
            vesselId: pc.vesselId,
            vesselName: pc.vesselName,
            agentOrgId: pc.agentOrgId,
            direction,
            status,
            portOfLoadingCode: normalizedPol,
            portOfDischargeCode: normalizedPod,
            discrepancyNotes: discrepancyNotes.trim() || undefined,
            verifiedAt: status === 'verified' ? editingManifest.verifiedAt ?? nowIso : editingManifest.verifiedAt,
            verifiedByUserId: status === 'verified' ? user.uid : editingManifest.verifiedByUserId,
            updatedAt: nowIso,
            updatedBy: user.uid,
            ...totals,
          },
          session
        );
        await auditService.logActivity(
          {
            actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
            action: 'update',
            severity: status === 'discrepancy' ? 'warning' : 'info',
            entityType: 'manifest',
            entityId: updated.id,
            entityReference: updated.manifestNumber,
            summaryEn: `Updated manifest ${updated.manifestNumber} (${updated.status}).`,
            summaryAr: `تحديث المنافيست ${updated.manifestNumber} (${updated.status}).`,
          },
          session
        );
        setSelectedManifestId(updated.id);
      } else {
        const created = await manifestsService.create(
          {
            id: `mnf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            manifestNumber: normalizedMnf,
            portCallId: pc.id,
            voyageId: pc.voyageId,
            vesselId: pc.vesselId,
            vesselName: pc.vesselName,
            agentOrgId: pc.agentOrgId,
            direction,
            status,
            submittedAt: status !== 'draft' ? nowIso : undefined,
            verifiedAt: status === 'verified' ? nowIso : undefined,
            verifiedByUserId: status === 'verified' ? user.uid : undefined,
            totalShipments: 0,
            totalContainers: 0,
            totalPackages: 0,
            totalGrossWeightMt: 0,
            portOfLoadingCode: normalizedPol,
            portOfDischargeCode: normalizedPod,
            discrepancyNotes: discrepancyNotes.trim() || undefined,
            createdAt: nowIso,
            updatedAt: nowIso,
            createdBy: user.uid,
            updatedBy: user.uid,
            isSimulated: true,
          },
          session
        );
        await auditService.logActivity(
          {
            actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
            action: 'create',
            severity: 'info',
            entityType: 'manifest',
            entityId: created.id,
            entityReference: created.manifestNumber,
            summaryEn: `Lodged manifest ${created.manifestNumber} for ${pc.vesselName}.`,
            summaryAr: `إيداع المنافيست ${created.manifestNumber} للسفينة ${pc.vesselName}.`,
          },
          session
        );
        setSelectedManifestId(created.id);
      }
      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : localize('Unable to save manifest.', 'تعذر حفظ بيانات المنافيست.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickVerify = async (m: Manifest) => {
    try {
      const totals = recomputeManifestTotals(m, shipments, containers);
      await manifestsService.update(
        m.id,
        {
          status: 'verified',
          verifiedAt: new Date().toISOString(),
          verifiedByUserId: user.uid,
          ...totals,
        },
        session
      );
      await auditService.logActivity(
        {
          actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
          action: 'verify_document',
          severity: 'info',
          entityType: 'manifest',
          entityId: m.id,
          entityReference: m.manifestNumber,
          summaryEn: `Verified cargo manifest ${m.manifestNumber} (${totals.totalShipments} B/Ls).`,
          summaryAr: `اعتماد المنافيست ${m.manifestNumber} (${totals.totalShipments} بوالص).`,
        },
        session
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify manifest.');
    }
  };

  if (!roleDef.isInternalStaff) {
    return (
      <div className="space-y-6">
        <div className="rounded-lg border bg-card p-6">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-status-warning" />
            <div className="space-y-2">
              <h1 className="text-lg font-semibold text-foreground">
                {localize(
                  'Internal Cargo Manifests Registry',
                  'سجل المنافيست الجمركي الداخلي'
                )}
              </h1>
              <p className="text-sm text-muted-foreground">
                {localize(
                  'Full vessel cargo manifests contain multi-consignee commercial declarations restricted to internal port staff. Use Shipments, Containers, or Shipment Tracking to view your authorized cargo.',
                  'تحتوي قوائم الشحن الكاملة على بيانات مستوردين متعددين وهي مخصصة لموظفي الميناء. استخدم شاشات الشحنات أو الحاويات أو التتبع لمتابعة بضائعك.'
                )}
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                <Link
                  to="/shipments"
                  className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
                >
                  <Package className="h-3.5 w-3.5" />
                  <span>{localize('Open My Shipments', 'فتح الشحنات')}</span>
                </Link>
                <Link
                  to="/tracking"
                  className="inline-flex items-center gap-1.5 rounded-md border bg-surface-elevated px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                >
                  <span>{localize('Cargo Tracking', 'تتبع الشحنات')}</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {localize('Cargo Manifests & Hierarchy', 'قوائم الشحن (المنافيست) والتسلسل التشغيلي')}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {localize(
              'Vessel → Voyage → Manifest → Shipments → Cargo Items & Containers transactional hierarchy',
              'التسلسل الترابطي: السفينة ← الرحلة ← المنافيست ← الشحنات ← بنود البضائع والحاويات'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/shipments"
            className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Package className="h-3.5 w-3.5 text-muted-foreground" />
            <span>{localize('Shipments', 'الشحنات')}</span>
          </Link>
          <Link
            to="/containers"
            className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            <ContainerIcon className="h-3.5 w-3.5 text-muted-foreground" />
            <span>{localize('Containers', 'الحاويات')}</span>
          </Link>
          {canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-95"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{localize('Lodge Manifest', 'إيداع منافيست')}</span>
            </button>
          )}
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
              'Search Manifest #, Vessel, or UN/LOCODE...',
              'بحث برقم المنافيست أو السفينة أو رمز الميناء...'
            )}
            className="w-full rounded-md border bg-background py-2 ps-9 pe-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={localize('Status Filter', 'تصفية الحالة')}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ManifestStatus)}
            className="rounded-md border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-ring focus:outline-none"
          >
            <option value="all">{localize('All Statuses', 'جميع الحالات')}</option>
            {MANIFEST_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {getManifestStatusMeta(st, localize).label}
              </option>
            ))}
          </select>

          <select
            aria-label={localize('Direction Filter', 'تصفية الاتجاه')}
            value={directionFilter}
            onChange={(e) =>
              setDirectionFilter(e.target.value as 'all' | ManifestDirection)
            }
            className="rounded-md border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-ring focus:outline-none"
          >
            <option value="all">{localize('All Directions', 'جميع الاتجاهات')}</option>
            <option value="import">{localize('Import', 'استيراد')}</option>
            <option value="export">{localize('Export', 'تصدير')}</option>
            <option value="transshipment">{localize('Transshipment', 'ترانزيت')}</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-status-critical/40 bg-status-critical/10 px-4 py-3 text-sm text-status-critical">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Split Explorer: Left Manifest List / Right Transactional Hierarchy */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Manifests Registry List */}
        <div className="space-y-2.5 lg:col-span-5">
          {isLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-lg border bg-card" />
              ))}
            </div>
          ) : filteredManifests.length === 0 ? (
            <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
              {localize(
                'No manifests match the current filters.',
                'لا توجد قوائم شحن تطابق معايير البحث.'
              )}
            </div>
          ) : (
            filteredManifests.map((m) => {
              const meta = getManifestStatusMeta(m.status, localize);
              const StatusIcon = meta.icon;
              const totals = recomputeManifestTotals(m, shipments, containers);
              const active = selectedManifest?.id === m.id;
              return (
                <div
                  key={m.id}
                  onClick={() => setSelectedManifestId(m.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedManifestId(m.id);
                    }
                  }}
                  className={cn(
                    'cursor-pointer rounded-lg border p-4 transition-colors',
                    active
                      ? 'border-primary bg-accent/40'
                      : 'bg-card hover:bg-muted/40'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <FileSpreadsheet className="h-4 w-4 text-primary" />
                        <span dir="ltr" className="font-mono text-sm font-semibold text-foreground">
                          {m.manifestNumber}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-medium text-foreground">
                        {m.vesselName}
                      </p>
                    </div>
                    <span className={cn('inline-flex items-center gap-1 text-xs font-medium', meta.colorClass)}>
                      <StatusIcon className="h-3.5 w-3.5" />
                      <span>{meta.label}</span>
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-[11px] text-muted-foreground">
                    <span dir="ltr" className="font-mono">
                      {m.portOfLoadingCode} → {m.portOfDischargeCode} ·{' '}
                      {getManifestDirectionLabel(m.direction, localize)}
                    </span>
                    <span className="font-tabular">
                      {totals.totalShipments} {localize('B/Ls', 'بوالص')} ·{' '}
                      {totals.totalContainers} {localize('CNTR', 'حاوية')} ·{' '}
                      {totals.totalGrossWeightMt.toLocaleString()} MT
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Hierarchical Drilldown Panel */}
        <div className="lg:col-span-7">
          {!hierarchyContext ? (
            <div className="rounded-lg border bg-card p-10 text-center text-sm text-muted-foreground">
              {localize(
                'Select a manifest to inspect its full Vessel → Voyage → Shipments → Containers hierarchy.',
                'اختر قائمة شحن لعرض التسلسل الكامل من السفينة والرحلة إلى الشحنات والحاويات.'
              )}
            </div>
          ) : (
            <div className="space-y-4 rounded-lg border bg-card p-5">
              {/* Top Action Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span dir="ltr" className="font-mono text-lg font-semibold text-foreground">
                      {hierarchyContext.manifest.manifestNumber}
                    </span>
                    <span className="text-xs text-muted-foreground">·</span>
                    <span className="text-xs font-medium text-muted-foreground">
                      {getManifestDirectionLabel(hierarchyContext.manifest.direction, localize)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {localize('Shipping Agent:', 'الوكيل الملاحي:')}{' '}
                    <span className="font-medium text-foreground">
                      {locale === 'ar'
                        ? hierarchyContext.agent?.nameAr ?? '—'
                        : hierarchyContext.agent?.nameEn ?? '—'}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canVerify && hierarchyContext.manifest.status !== 'verified' && (
                    <button
                      type="button"
                      onClick={() => void handleQuickVerify(hierarchyContext.manifest)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-status-nominal/40 bg-status-nominal/10 px-2.5 py-1.5 text-xs font-medium text-status-nominal hover:bg-status-nominal/20"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{localize('Verify Manifest', 'اعتماد المنافيست')}</span>
                    </button>
                  )}
                  {canUpdate && (
                    <button
                      type="button"
                      onClick={() => openEditModal(hierarchyContext.manifest)}
                      className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>{localize('Edit', 'تعديل')}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Hierarchy Chain Cards: Vessel -> Voyage -> Port Call -> Totals */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-md border bg-surface-sunken/50 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    <Ship className="h-3.5 w-3.5 text-primary" />
                    <span>{localize('1. Vessel', '1. السفينة')}</span>
                  </div>
                  <Link
                    to={`/vessels/${hierarchyContext.manifest.vesselId}`}
                    className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-foreground hover:text-primary"
                  >
                    <span>{hierarchyContext.manifest.vesselName}</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                  <p dir="ltr" className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                    IMO {hierarchyContext.vessel?.imoNumber ?? '—'}
                  </p>
                </div>

                <div className="rounded-md border bg-surface-sunken/50 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    <RouteIcon className="h-3.5 w-3.5 text-primary" />
                    <span>{localize('2. Voyage Route', '2. الرحلة البحرية')}</span>
                  </div>
                  <p dir="ltr" className="mt-1 font-mono text-xs font-semibold text-foreground">
                    {hierarchyContext.voyage?.voyageNumber ?? '—'}
                  </p>
                  <p dir="ltr" className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                    {hierarchyContext.manifest.portOfLoadingCode} →{' '}
                    {hierarchyContext.manifest.portOfDischargeCode}
                  </p>
                </div>

                <div className="rounded-md border bg-surface-sunken/50 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    <Anchor className="h-3.5 w-3.5 text-primary" />
                    <span>{localize('3. Port Call & Berth', '3. زيارة الميناء والرصيف')}</span>
                  </div>
                  <p dir="ltr" className="mt-1 font-mono text-xs font-semibold text-foreground">
                    {hierarchyContext.portCall?.callReference ?? '—'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {hierarchyContext.portCall?.terminalCode ?? '—'} ·{' '}
                    {hierarchyContext.portCall?.berthCode ?? localize('Unassigned', 'غير مخصص')}
                  </p>
                </div>
              </div>

              {/* Rollup Telemetry Strip */}
              <div className="grid grid-cols-2 gap-2 rounded-md border bg-background px-3 py-2.5 sm:grid-cols-4">
                <div>
                  <span className="text-[11px] text-muted-foreground">
                    {localize('Shipments (B/Ls)', 'الشحنات (البوالص)')}
                  </span>
                  <p className="font-mono text-sm font-semibold tabular-nums text-foreground">
                    {hierarchyContext.totals.totalShipments}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground">
                    {localize('Containers', 'الحاويات')}
                  </span>
                  <p className="font-mono text-sm font-semibold tabular-nums text-foreground">
                    {hierarchyContext.totals.totalContainers}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground">
                    {localize('Packages', 'الطرود')}
                  </span>
                  <p className="font-mono text-sm font-semibold tabular-nums text-foreground">
                    {hierarchyContext.totals.totalPackages.toLocaleString()}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground">
                    {localize('Gross Weight', 'الوزن الإجمالي')}
                  </span>
                  <p className="font-mono text-sm font-semibold tabular-nums text-foreground">
                    {hierarchyContext.totals.totalGrossWeightMt.toLocaleString()} MT
                  </p>
                </div>
              </div>

              {hierarchyContext.manifest.verifiedAt && (
                <p className="text-[11px] text-muted-foreground">
                  {localize('Verified at:', 'تاريخ الاعتماد:')}{' '}
                  <span dir="ltr" className="font-mono">
                    {formatAstDateTime(hierarchyContext.manifest.verifiedAt)} AST
                  </span>
                </p>
              )}

              {/* Child Shipments -> Cargo Items & Containers */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {localize(
                      '4. Linked Shipments, Cargo Items & Containers',
                      '4. الشحنات وبنود البضائع والحاويات المرتبطة'
                    )}
                  </h2>
                  <Link
                    to="/shipments"
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    {localize('Manage Shipments →', 'إدارة الشحنات ←')}
                  </Link>
                </div>

                {hierarchyContext.linkedShipments.length === 0 ? (
                  <div className="rounded-md border border-dashed p-6 text-center text-xs text-muted-foreground">
                    {localize(
                      'No shipments attached to this manifest yet.',
                      'لا توجد شحنات مضافة على هذا المنافيست بعد.'
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {hierarchyContext.linkedShipments.map((shp) => {
                      const shpMeta = getShipmentStatusMeta(shp.status, localize);
                      const ShpIcon = shpMeta.icon;
                      const shpItems = cargoItems.filter((ci) => ci.shipmentId === shp.id);
                      const shpContainers = containers.filter((c) => c.shipmentId === shp.id);
                      return (
                        <div
                          key={shp.id}
                          className="rounded-md border bg-background p-3.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span dir="ltr" className="font-mono text-xs font-semibold text-foreground">
                                  {shp.billOfLadingNumber}
                                </span>
                                {shp.shipmentRef && (
                                  <span dir="ltr" className="font-mono text-[11px] text-muted-foreground">
                                    · {shp.shipmentRef}
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {localize('Importer:', 'المستورد:')}{' '}
                                <span className="font-medium text-foreground">
                                  {locale === 'ar'
                                    ? shp.importerNameAr ?? shp.consigneeNameAr
                                    : shp.importerNameEn ?? shp.consigneeNameEn}
                                </span>{' '}
                                · {localize('Final Buyer:', 'المشتري النهائي:')}{' '}
                                <span className="font-medium text-foreground">
                                  {locale === 'ar'
                                    ? shp.finalBuyerNameAr ?? shp.consigneeNameAr
                                    : shp.finalBuyerNameEn ?? shp.consigneeNameEn}
                                </span>
                              </p>
                            </div>

                            <div className="flex items-center gap-3">
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1 text-xs font-medium',
                                  shpMeta.colorClass
                                )}
                              >
                                <ShpIcon className="h-3.5 w-3.5" />
                                <span>{shpMeta.label}</span>
                              </span>
                              <Link
                                to={`/tracking?q=${encodeURIComponent(shp.billOfLadingNumber)}`}
                                className="text-xs font-medium text-primary hover:underline"
                              >
                                {localize('Track', 'تتبع')}
                              </Link>
                            </div>
                          </div>

                          {/* Cargo Items */}
                          {shpItems.length > 0 && (
                            <div className="mt-3 space-y-1.5 border-t pt-2.5">
                              <div className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                                <Boxes className="h-3.5 w-3.5" />
                                <span>{localize('Cargo Items', 'بنود البضائع')}</span>
                              </div>
                              {shpItems.map((ci) => (
                                <div
                                  key={ci.id}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded bg-surface-sunken/60 px-2.5 py-1.5 text-xs"
                                >
                                  <div>
                                    <span dir="ltr" className="font-mono text-[11px] text-primary">
                                      HS {ci.hsCode}
                                    </span>{' '}
                                    <span className="text-foreground">
                                      {locale === 'ar' ? ci.descriptionAr : ci.descriptionEn}
                                    </span>
                                  </div>
                                  <span className="font-mono text-[11px] text-muted-foreground">
                                    {ci.quantity.toLocaleString()} {ci.unit} ·{' '}
                                    {(ci.grossWeightKg / 1000).toFixed(1)} MT ·{' '}
                                    {getCargoCategoryLabel(ci.category, localize)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Containers */}
                          {shpContainers.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-2 border-t pt-2.5">
                              {shpContainers.map((cnt) => {
                                const cMeta = getContainerStatusMeta(cnt.status, localize);
                                return (
                                  <div
                                    key={cnt.id}
                                    className="inline-flex items-center gap-2 rounded border bg-card px-2.5 py-1 text-[11px]"
                                  >
                                    <ContainerIcon className="h-3.5 w-3.5 text-muted-foreground" />
                                    <span dir="ltr" className="font-mono font-semibold text-foreground">
                                      {cnt.containerNumber}
                                    </span>
                                    <span dir="ltr" className="font-mono text-muted-foreground">
                                      {cnt.isoType}
                                    </span>
                                    <span className={cMeta.colorClass}>· {cMeta.label}</span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit Manifest Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="manifest-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 id="manifest-modal-title" className="text-base font-semibold text-foreground">
                {editingManifest
                  ? localize('Edit Cargo Manifest', 'تعديل المنافيست')
                  : localize('Lodge New Cargo Manifest', 'إيداع منافيست شحن جديد')}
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

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Manifest Number', 'رقم المنافيست')} *
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={manifestNumber}
                    onChange={(e) => setManifestNumber(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm text-foreground focus:border-ring focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Port Call & Vessel', 'زيارة الميناء والسفينة')} *
                  </label>
                  <select
                    value={portCallId}
                    onChange={(e) => handlePortCallSelection(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none"
                  >
                    {portCalls.map((pc) => (
                      <option key={pc.id} value={pc.id}>
                        {pc.callReference} — {pc.vesselName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Direction', 'الاتجاه')}
                  </label>
                  <select
                    value={direction}
                    onChange={(e) => setDirection(e.target.value as ManifestDirection)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none"
                  >
                    <option value="import">{localize('Import', 'استيراد')}</option>
                    <option value="export">{localize('Export', 'تصدير')}</option>
                    <option value="transshipment">{localize('Transshipment', 'ترانزيت')}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Manifest Status', 'حالة المنافيست')}
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ManifestStatus)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none"
                  >
                    {MANIFEST_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {getManifestStatusMeta(st, localize).label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Port of Loading (UN/LOCODE)', 'ميناء الشحن')} *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={5}
                    dir="ltr"
                    value={polCode}
                    onChange={(e) => setPolCode(e.target.value.toUpperCase())}
                    className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm text-foreground focus:border-ring focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Port of Discharge (UN/LOCODE)', 'ميناء التفريغ')} *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={5}
                    dir="ltr"
                    value={podCode}
                    onChange={(e) => setPodCode(e.target.value.toUpperCase())}
                    className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm text-foreground focus:border-ring focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  {localize('Verification / Discrepancy Notes', 'ملاحظات المراجعة أو التباين')}
                </label>
                <textarea
                  rows={2}
                  value={discrepancyNotes}
                  onChange={(e) => setDiscrepancyNotes(e.target.value)}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none"
                />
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
                    : editingManifest
                      ? localize('Save Changes', 'حفظ التعديلات')
                      : localize('Create Manifest', 'إنشاء المنافيست')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
