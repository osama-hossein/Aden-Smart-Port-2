import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Boxes,
  Building2,
  Container as ContainerIcon,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Snowflake,
  Trash2,
  UserCheck,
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
  cargoItemsService,
  containersService,
  deleteService,
  manifestsService,
  organizationsService,
  shipmentsService,
} from '../../services';
import {
  UserRole,
  type CargoItem,
  type Container,
  type CurrencyCode,
  type Manifest,
  type ManifestDirection,
  type Organization,
  type Shipment,
  type ShipmentStatus,
} from '../../types/database';
import {
  formatCurrencyUsd,
  getCargoCategoryLabel,
  getContainerStatusMeta,
  getShipmentStatusMeta,
  SHIPMENT_WORKFLOW_STATUSES,
} from './cargoFormatters';
import { recomputeManifestTotals, validateShipmentInput } from './cargoLogic';

function matchesWorkflowTab(status: ShipmentStatus, filter: 'all' | ShipmentStatus): boolean {
  if (filter === 'all') return true;
  if (status === filter) return true;
  if (filter === 'expected' && status === 'manifested') return true;
  if (filter === 'in_yard' && status === 'in_storage') return true;
  if (filter === 'under_inspection' && status === 'pending_clearance') return true;
  if (filter === 'on_hold' && status === 'customs_hold') return true;
  if (filter === 'released' && status === 'cleared') return true;
  return false;
}

export function ShipmentsPage() {
  const { localize, locale } = useLocale();
  const { role, user, can } = useAuth();
  const { showToast } = useToast();
  const roleDef = getRoleDefinition(role);

  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [manifests, setManifests] = useState<Manifest[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);
  const [cargoItems, setCargoItems] = useState<CargoItem[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(
    () => searchParams.get('search') ?? searchParams.get('q') ?? ''
  );
  const [statusFilter, setStatusFilter] = useState<'all' | ShipmentStatus>('all');
  const [selectedShipmentId, setSelectedShipmentId] = useState<string | null>(null);
  const [deletingShipment, setDeletingShipment] = useState<Shipment | null>(null);

  useEffect(() => {
    const param = searchParams.get('search') ?? searchParams.get('q');
    if (param !== null) {
      setSearch(param);
    }
  }, [searchParams]);

  // Create/Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingShipment, setEditingShipment] = useState<Shipment | null>(null);

  const [shipmentRef, setShipmentRef] = useState('');
  const [billOfLadingNumber, setBillOfLadingNumber] = useState('');
  const [manifestId, setManifestId] = useState('');
  const [direction, setDirection] = useState<ManifestDirection>('import');
  const [status, setStatus] = useState<ShipmentStatus>('expected');
  const [incoterms, setIncoterms] = useState<Shipment['incoterms']>('CIF');
  const [originPortCode, setOriginPortCode] = useState('AEJEA');
  const [destinationPortCode, setDestinationPortCode] = useState('YEADE');
  const [shipperName, setShipperName] = useState('');

  // Explicitly separated 5 parties
  const [importerOrgId, setImporterOrgId] = useState('');
  const [importerNameEn, setImporterNameEn] = useState('');
  const [importerNameAr, setImporterNameAr] = useState('');
  const [consigneeNameEn, setConsigneeNameEn] = useState('');
  const [consigneeNameAr, setConsigneeNameAr] = useState('');
  const [notifyPartyName, setNotifyPartyName] = useState('');
  const [notifyPartyNameAr, setNotifyPartyNameAr] = useState('');
  const [shippingAgentOrgId, setShippingAgentOrgId] = useState('');
  const [shippingAgentNameEn, setShippingAgentNameEn] = useState('');
  const [shippingAgentNameAr, setShippingAgentNameAr] = useState('');
  const [finalBuyerNameEn, setFinalBuyerNameEn] = useState('');
  const [finalBuyerNameAr, setFinalBuyerNameAr] = useState('');

  const [totalPackages, setTotalPackages] = useState('120');
  const [packageType, setPackageType] = useState('PALLETS');
  const [grossWeightMt, setGrossWeightMt] = useState('24.5');
  const [declaredValueUsd, setDeclaredValueUsd] = useState('78000');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [hasHazmat, setHasHazmat] = useState(false);
  const [hasReefer, setHasReefer] = useState(false);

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
      const [shpRes, cntRes, crgRes, orgRes, mnfRes] = await Promise.all([
        shipmentsService.list({ session, pageSize: 200 }),
        containersService.list({ session, pageSize: 250 }),
        cargoItemsService.list({ session, pageSize: 250 }),
        organizationsService.list({ session, pageSize: 100 }),
        roleDef.isInternalStaff
          ? manifestsService.list({ session, pageSize: 100 })
          : Promise.resolve({ items: [] as Manifest[] }),
      ]);
      setShipments(shpRes.items);
      setContainers(cntRes.items);
      setCargoItems(crgRes.items);
      setOrganizations(orgRes.items);
      setManifests(mnfRes.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load shipments.', 'تعذر تحميل سجل الشحنات.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [session, roleDef.isInternalStaff, localize]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!isModalOpen && !selectedShipmentId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isModalOpen) setIsModalOpen(false);
        else setSelectedShipmentId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isModalOpen, selectedShipmentId]);

  const filteredShipments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shipments.filter((s) => {
      if (!matchesWorkflowTab(s.status, statusFilter)) return false;
      if (q) {
        const hay = [
          s.shipmentRef,
          s.billOfLadingNumber,
          s.manifestNumber,
          s.importerNameEn,
          s.importerNameAr,
          s.consigneeNameEn,
          s.consigneeNameAr,
          s.notifyPartyName,
          s.shippingAgentNameEn,
          s.finalBuyerNameEn,
          s.finalBuyerNameAr,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [shipments, search, statusFilter]);

  const selectedShipment = useMemo(
    () => shipments.find((s) => s.id === selectedShipmentId) ?? null,
    [shipments, selectedShipmentId]
  );

  const importerOrgs = useMemo(
    () => organizations.filter((o) => o.type === 'importer' || o.type === 'exporter'),
    [organizations]
  );
  const agentOrgs = useMemo(
    () => organizations.filter((o) => o.type === 'shipping_agent' || o.type === 'customs_broker'),
    [organizations]
  );

  const openCreateModal = () => {
    setEditingShipment(null);
    setFormError(null);
    const defaultMnf = manifests[0];
    const defaultImp = importerOrgs[0];
    const defaultAgent = agentOrgs[0];
    const rnd = Math.floor(2610 + Math.random() * 880);
    setShipmentRef(`SHP-ADN-${rnd}`);
    setBillOfLadingNumber(`BL-ADN-${rnd}01`);
    setManifestId(defaultMnf?.id ?? '');
    setDirection(defaultMnf?.direction ?? 'import');
    setStatus('expected');
    setIncoterms('CIF');
    setOriginPortCode(defaultMnf?.portOfLoadingCode ?? 'AEJEA');
    setDestinationPortCode(defaultMnf?.portOfDischargeCode ?? 'YEADE');
    setShipperName('Gulf Maritime Exports LLC');

    setImporterOrgId(defaultImp?.id ?? '');
    setImporterNameEn(defaultImp?.nameEn ?? '');
    setImporterNameAr(defaultImp?.nameAr ?? '');
    setConsigneeNameEn(defaultImp ? `${defaultImp.nameEn} · Receiving Hub` : '');
    setConsigneeNameAr(defaultImp ? `${defaultImp.nameAr} — مركز الاستلام` : '');
    setNotifyPartyName('Al-Mansoora Clearing Desk');
    setNotifyPartyNameAr('مكتب المنصورة للتخليص');
    setShippingAgentOrgId(defaultAgent?.id ?? '');
    setShippingAgentNameEn(defaultAgent?.nameEn ?? 'Aden Gulf Maritime Agencies');
    setShippingAgentNameAr(defaultAgent?.nameAr ?? 'وكالات عدن الخليج الملاحية');
    setFinalBuyerNameEn('Aden Regional Distribution Co.');
    setFinalBuyerNameAr('شركة التوزيع الإقليمية — عدن');

    setTotalPackages('240');
    setPackageType('CARTONS');
    setGrossWeightMt('28.4');
    setDeclaredValueUsd('84000');
    setCurrency('USD');
    setHasHazmat(false);
    setHasReefer(false);
    setIsModalOpen(true);
  };

  const openEditModal = (s: Shipment) => {
    setEditingShipment(s);
    setFormError(null);
    setShipmentRef(s.shipmentRef ?? `SHP-${s.billOfLadingNumber.slice(-4)}`);
    setBillOfLadingNumber(s.billOfLadingNumber);
    setManifestId(s.manifestId);
    setDirection(s.direction);
    setStatus(s.status);
    setIncoterms(s.incoterms ?? 'CIF');
    setOriginPortCode(s.originPortCode);
    setDestinationPortCode(s.destinationPortCode);
    setShipperName(s.shipperName);

    setImporterOrgId(s.importerOrgId ?? s.consigneeOrgId);
    setImporterNameEn(s.importerNameEn ?? s.consigneeNameEn);
    setImporterNameAr(s.importerNameAr ?? s.consigneeNameAr);
    setConsigneeNameEn(s.consigneeNameEn);
    setConsigneeNameAr(s.consigneeNameAr);
    setNotifyPartyName(s.notifyPartyName ?? '');
    setNotifyPartyNameAr(s.notifyPartyNameAr ?? '');
    setShippingAgentOrgId(s.shippingAgentOrgId ?? '');
    setShippingAgentNameEn(s.shippingAgentNameEn ?? '');
    setShippingAgentNameAr(s.shippingAgentNameAr ?? '');
    setFinalBuyerNameEn(s.finalBuyerNameEn ?? '');
    setFinalBuyerNameAr(s.finalBuyerNameAr ?? '');

    setTotalPackages(String(s.totalPackages));
    setPackageType(s.packageType);
    setGrossWeightMt(String(s.grossWeightMt));
    setDeclaredValueUsd(String(s.declaredValueUsd));
    setCurrency(s.currency);
    setHasHazmat(s.hasHazmat);
    setHasReefer(s.hasReefer);
    setIsModalOpen(true);
  };

  const handleImporterOrgSelect = (orgId: string) => {
    setImporterOrgId(orgId);
    const org = organizations.find((o) => o.id === orgId);
    if (org) {
      setImporterNameEn(org.nameEn);
      setImporterNameAr(org.nameAr);
    }
  };

  const handleAgentOrgSelect = (orgId: string) => {
    setShippingAgentOrgId(orgId);
    const org = organizations.find((o) => o.id === orgId);
    if (org) {
      setShippingAgentNameEn(org.nameEn);
      setShippingAgentNameAr(org.nameAr);
    }
  };

  const handleManifestSelect = (nextMnfId: string) => {
    setManifestId(nextMnfId);
    const mnf = manifests.find((m) => m.id === nextMnfId);
    if (mnf) {
      setOriginPortCode(mnf.portOfLoadingCode);
      setDestinationPortCode(mnf.portOfDischargeCode);
      setDirection(mnf.direction);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parentManifest = manifests.find((m) => m.id === manifestId);
    const packagesNum = Number(totalPackages);
    const weightNum = Number(grossWeightMt);
    const valueNum = Number(declaredValueUsd);

    const validation = validateShipmentInput(
      {
        shipmentRef,
        billOfLadingNumber,
        manifestId,
        importerNameEn,
        consigneeNameEn,
        notifyPartyName,
        shippingAgentNameEn,
        finalBuyerNameEn,
        totalPackages: packagesNum,
        grossWeightMt: weightNum,
        declaredValueUsd: valueNum,
      },
      shipments,
      editingShipment?.id
    );

    if (!validation.valid) {
      setFormError(validation.errors.map((err) => localize(err.en, err.ar)).join(' '));
      return;
    }

    if (!parentManifest) {
      setFormError(localize('Select a valid parent Manifest.', 'اختر قائمة شحن صالحة.'));
      return;
    }

    setIsSaving(true);
    try {
      const cleanBl = billOfLadingNumber.trim().toUpperCase();
      const cleanRef = shipmentRef.trim().toUpperCase();
      const orgId = importerOrgId || editingShipment?.consigneeOrgId || 'org-redsea-trading';

      const nowIso = new Date().toISOString();
      let savedShipment: Shipment;
      if (editingShipment) {
        savedShipment = await shipmentsService.update(
          editingShipment.id,
          {
            shipmentRef: cleanRef,
            billOfLadingNumber: cleanBl,
            manifestId: parentManifest.id,
            manifestNumber: parentManifest.manifestNumber,
            portCallId: parentManifest.portCallId,
            shipperName: shipperName.trim() || 'International Consignor',
            importerOrgId: orgId,
            importerNameEn: importerNameEn.trim(),
            importerNameAr: importerNameAr.trim() || importerNameEn.trim(),
            consigneeOrgId: orgId,
            consigneeNameEn: consigneeNameEn.trim(),
            consigneeNameAr: consigneeNameAr.trim() || consigneeNameEn.trim(),
            notifyPartyName: notifyPartyName.trim(),
            notifyPartyNameAr: notifyPartyNameAr.trim() || notifyPartyName.trim(),
            shippingAgentOrgId: shippingAgentOrgId || parentManifest.agentOrgId,
            shippingAgentNameEn: shippingAgentNameEn.trim(),
            shippingAgentNameAr: shippingAgentNameAr.trim() || shippingAgentNameEn.trim(),
            finalBuyerNameEn: finalBuyerNameEn.trim(),
            finalBuyerNameAr: finalBuyerNameAr.trim() || finalBuyerNameEn.trim(),
            direction,
            incoterms,
            originPortCode: originPortCode.trim().toUpperCase(),
            destinationPortCode: destinationPortCode.trim().toUpperCase(),
            totalPackages: packagesNum,
            packageType: packageType.trim().toUpperCase() || 'PACKAGES',
            grossWeightMt: weightNum,
            declaredValueUsd: valueNum,
            currency,
            status,
            hasHazmat,
            hasReefer,
            updatedAt: nowIso,
            updatedBy: user.uid,
          },
          session
        );
      } else {
        savedShipment = await shipmentsService.create(
          {
            id: `shp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            shipmentRef: cleanRef,
            billOfLadingNumber: cleanBl,
            manifestId: parentManifest.id,
            manifestNumber: parentManifest.manifestNumber,
            portCallId: parentManifest.portCallId,
            shipperName: shipperName.trim() || 'International Consignor',
            importerOrgId: orgId,
            importerNameEn: importerNameEn.trim(),
            importerNameAr: importerNameAr.trim() || importerNameEn.trim(),
            consigneeOrgId: orgId,
            consigneeNameEn: consigneeNameEn.trim(),
            consigneeNameAr: consigneeNameAr.trim() || consigneeNameEn.trim(),
            notifyPartyName: notifyPartyName.trim(),
            notifyPartyNameAr: notifyPartyNameAr.trim() || notifyPartyName.trim(),
            shippingAgentOrgId: shippingAgentOrgId || parentManifest.agentOrgId,
            shippingAgentNameEn: shippingAgentNameEn.trim(),
            shippingAgentNameAr: shippingAgentNameAr.trim() || shippingAgentNameEn.trim(),
            finalBuyerNameEn: finalBuyerNameEn.trim(),
            finalBuyerNameAr: finalBuyerNameAr.trim() || finalBuyerNameEn.trim(),
            direction,
            incoterms,
            originPortCode: originPortCode.trim().toUpperCase(),
            destinationPortCode: destinationPortCode.trim().toUpperCase(),
            totalPackages: packagesNum,
            packageType: packageType.trim().toUpperCase() || 'PACKAGES',
            grossWeightMt: weightNum,
            declaredValueUsd: valueNum,
            currency,
            status,
            hasHazmat,
            hasReefer,
            containerCount: 0,
            estimatedDemurrageUsd: 0,
            createdAt: nowIso,
            updatedAt: nowIso,
            createdBy: user.uid,
            updatedBy: user.uid,
            isSimulated: true,
          },
          session
        );
      }

      // Transactional rollup: recompute parent Manifest totals
      const updatedShipments = editingShipment
        ? shipments.map((item) => (item.id === savedShipment.id ? savedShipment : item))
        : [...shipments, savedShipment];
      const totals = recomputeManifestTotals(parentManifest, updatedShipments, containers);
      await manifestsService.update(parentManifest.id, totals, session);

      await auditService.logActivity(
        {
          actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
          action: editingShipment ? 'update' : 'create',
          severity: status === 'on_hold' ? 'warning' : 'info',
          entityType: 'shipment',
          entityId: savedShipment.id,
          entityReference: savedShipment.billOfLadingNumber,
          summaryEn: `${editingShipment ? 'Updated' : 'Registered'} shipment ${savedShipment.billOfLadingNumber} (${savedShipment.shipmentRef}).`,
          summaryAr: `${editingShipment ? 'تحديث' : 'تسجيل'} الشحنة ${savedShipment.billOfLadingNumber}.`,
        },
        session
      );

      setIsModalOpen(false);
      setSelectedShipmentId(savedShipment.id);
      await loadData();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : localize('Unable to save shipment.', 'تعذر حفظ بيانات الشحنة.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleWorkflowStatusChange = async (shp: Shipment, nextStatus: ShipmentStatus) => {
    try {
      await shipmentsService.update(shp.id, { status: nextStatus }, session);
      await auditService.logActivity(
        {
          actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
          action: nextStatus === 'on_hold' ? 'place_hold' : 'status_change',
          severity: nextStatus === 'on_hold' ? 'warning' : 'info',
          entityType: 'shipment',
          entityId: shp.id,
          entityReference: shp.billOfLadingNumber,
          summaryEn: `Transitioned ${shp.billOfLadingNumber} status to ${nextStatus}.`,
          summaryAr: `تغيير حالة الشحنة ${shp.billOfLadingNumber} إلى ${nextStatus}.`,
        },
        session
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update shipment status.');
    }
  };

  const drawerContainers = useMemo(
    () =>
      selectedShipment
        ? containers.filter((c) => c.shipmentId === selectedShipment.id)
        : [],
    [selectedShipment, containers]
  );

  const drawerCargoItems = useMemo(
    () =>
      selectedShipment
        ? cargoItems.filter((ci) => ci.shipmentId === selectedShipment.id)
        : [],
    [selectedShipment, cargoItems]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {localize('Cargo Shipments & Parties', 'سجل الشحنات والأطراف التجارية')}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {localize(
              'Bill of Lading tracking with separated Importer, Consignee, Notify Party, Shipping Agent, and Final Buyer',
              'إدارة بوالص الشحن مع فصل واضح للمستورد والمرسل إليه وطرف الإخطار والوكيل الملاحي والمشتري النهائي'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {roleDef.isInternalStaff && (
            <Link
              to="/manifests"
              className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-muted"
            >
              <span>{localize('Manifest Hierarchy', 'تسلسل المنافيست')}</span>
            </Link>
          )}
          <Link
            to="/containers"
            className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-muted"
          >
            <ContainerIcon className="h-3.5 w-3.5 text-muted-foreground" />
            <span>{localize('Containers', 'الحاويات')}</span>
          </Link>
          {canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground hover:opacity-95"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{localize('New Shipment', 'شحنة جديدة')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Search & 8-Step Status Workflow Tabs */}
      <div className="space-y-3 rounded-lg border bg-card p-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={localize(
              'Search B/L, Shipment Ref, Importer, Consignee, or Final Buyer...',
              'بحث برقم البوليصة أو مرجع الشحنة أو المستورد أو المشتري النهائي...'
            )}
            className="w-full rounded-md border bg-background py-2 ps-9 pe-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={cn(
              'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
              statusFilter === 'all'
                ? 'border-primary bg-primary text-primary-foreground'
                : 'bg-background text-muted-foreground hover:text-foreground'
            )}
          >
            {localize('All', 'الكل')} ({shipments.length})
          </button>
          {SHIPMENT_WORKFLOW_STATUSES.map((st) => {
            const meta = getShipmentStatusMeta(st, localize);
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'bg-background text-muted-foreground hover:text-foreground'
                )}
              >
                {meta.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-status-critical/40 bg-status-critical/10 px-4 py-3 text-sm text-status-critical">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Shipments Table */}
      <div className="overflow-hidden rounded-lg border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-start text-sm">
            <thead>
              <tr className="border-b bg-surface-sunken/60 text-xs font-medium text-muted-foreground">
                <th className="px-4 py-3 text-start">{localize('B/L & Ref', 'البوليصة والمرجع')}</th>
                <th className="px-4 py-3 text-start">{localize('Importer', 'المستورد')}</th>
                <th className="px-4 py-3 text-start">{localize('Final Buyer', 'المشتري النهائي')}</th>
                <th className="px-4 py-3 text-start">{localize('Shipping Agent', 'الوكيل الملاحي')}</th>
                <th className="px-4 py-3 text-start">{localize('Volume & CNTR', 'الوزن والحاويات')}</th>
                <th className="px-4 py-3 text-start">{localize('Workflow Status', 'حالة الشحنة')}</th>
                <th className="px-4 py-3 text-end">{localize('Actions', 'إجراءات')}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-muted-foreground">
                    {localize('Loading shipments...', 'جاري تحميل الشحنات...')}
                  </td>
                </tr>
              ) : filteredShipments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-muted-foreground">
                    {localize('No shipments found.', 'لا توجد شحنات مطابقة.')}
                  </td>
                </tr>
              ) : (
                filteredShipments.map((s) => {
                  const meta = getShipmentStatusMeta(s.status, localize);
                  const StatusIcon = meta.icon;
                  const linkedCntCount = containers.filter((c) => c.shipmentId === s.id).length;
                  return (
                    <tr
                      key={s.id}
                      onClick={() => setSelectedShipmentId(s.id)}
                      className="cursor-pointer transition-colors hover:bg-muted/40"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span dir="ltr" className="font-mono text-xs font-semibold text-foreground">
                            {s.billOfLadingNumber}
                          </span>
                          {s.hasReefer && (
                            <span title={localize('Reefer Cargo', 'بضاعة مبردة')}>
                              <Snowflake className="h-3.5 w-3.5 text-status-info" />
                            </span>
                          )}
                          {s.hasHazmat && (
                            <span title={localize('Hazmat', 'مواد خطرة')}>
                              <ShieldAlert className="h-3.5 w-3.5 text-status-warning" />
                            </span>
                          )}
                        </div>
                        <p dir="ltr" className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                          {s.shipmentRef ?? s.manifestNumber} · {s.originPortCode} → {s.destinationPortCode}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-xs font-medium text-foreground">
                        {locale === 'ar'
                          ? s.importerNameAr ?? s.consigneeNameAr
                          : s.importerNameEn ?? s.consigneeNameEn}
                      </td>

                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {locale === 'ar'
                          ? s.finalBuyerNameAr ?? s.consigneeNameAr
                          : s.finalBuyerNameEn ?? s.consigneeNameEn}
                      </td>

                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {locale === 'ar'
                          ? s.shippingAgentNameAr ?? '—'
                          : s.shippingAgentNameEn ?? '—'}
                      </td>

                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-foreground">
                        {s.grossWeightMt.toLocaleString()} MT · {linkedCntCount || s.containerCount}{' '}
                        {localize('CNTR', 'حاوية')}
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 text-xs font-medium',
                            meta.colorClass
                          )}
                        >
                          <StatusIcon className="h-3.5 w-3.5 shrink-0" />
                          <span>{meta.label}</span>
                        </span>
                      </td>

                      <td className="px-4 py-3 text-end" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-2">
                          <Link
                            to={`/tracking?q=${encodeURIComponent(s.billOfLadingNumber)}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                          >
                            <span>{localize('Track', 'تتبع')}</span>
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                          {canUpdate && (
                            <button
                              type="button"
                              onClick={() => openEditModal(s)}
                              aria-label={localize('Edit Shipment', 'تعديل الشحنة')}
                              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeletingShipment(s)}
                              aria-label={localize(`Delete shipment ${s.billOfLadingNumber}`, `حذف الشحنة ${s.billOfLadingNumber}`)}
                              title={localize('Delete Shipment (Super Admin)', 'حذف الشحنة (مدير النظام الأعلى)')}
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

      {/* Shipment Detail Drawer — Explicitly Separated 5 Parties & Containers */}
      {selectedShipment && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-black/50 backdrop-blur-xs"
          onClick={() => setSelectedShipmentId(null)}
        >
          <aside
            className="h-full w-full max-w-2xl overflow-y-auto border-s bg-card p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            aria-label={localize('Shipment Details', 'تفاصيل الشحنة')}
          >
            <div className="flex items-start justify-between gap-3 border-b pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span dir="ltr" className="font-mono text-lg font-semibold text-foreground">
                    {selectedShipment.billOfLadingNumber}
                  </span>
                  {selectedShipment.shipmentRef && (
                    <span dir="ltr" className="font-mono text-xs text-muted-foreground">
                      · {selectedShipment.shipmentRef}
                    </span>
                  )}
                </div>
                <p dir="ltr" className="mt-1 font-mono text-xs text-muted-foreground">
                  {selectedShipment.manifestNumber} · {selectedShipment.originPortCode} →{' '}
                  {selectedShipment.destinationPortCode} · {selectedShipment.incoterms ?? 'CIF'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedShipmentId(null)}
                aria-label={localize('Close Drawer', 'إغلاق')}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-5">
              {/* Workflow Status & Quick Update */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-surface-sunken/50 p-3.5">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    {localize('Operational Status', 'الحالة التشغيلية')}
                  </span>
                  {(() => {
                    const meta = getShipmentStatusMeta(selectedShipment.status, localize);
                    const Icon = meta.icon;
                    return (
                      <div className={cn('mt-1 flex items-center gap-1.5 text-sm font-semibold', meta.colorClass)}>
                        <Icon className="h-4 w-4" />
                        <span>{meta.label}</span>
                      </div>
                    );
                  })()}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canUpdate && (
                    <select
                      aria-label={localize('Change Status', 'تغيير الحالة')}
                      value={selectedShipment.status}
                      onChange={(e) =>
                        void handleWorkflowStatusChange(
                          selectedShipment,
                          e.target.value as ShipmentStatus
                        )
                      }
                      className="rounded-md border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-ring focus:outline-none"
                    >
                      {SHIPMENT_WORKFLOW_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {getShipmentStatusMeta(st, localize).label}
                        </option>
                      ))}
                    </select>
                  )}
                  <Link
                    to={`/tracking?q=${encodeURIComponent(selectedShipment.billOfLadingNumber)}`}
                    className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
                  >
                    <span>{localize('9-Step Tracking', 'تتبع 9 مراحل')}</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => setDeletingShipment(selectedShipment)}
                      className="inline-flex items-center gap-1 rounded-md border border-status-critical/40 bg-status-critical/10 px-2.5 py-1.5 text-xs font-semibold text-status-critical hover:bg-status-critical/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{localize('Delete', 'حذف')}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 5 Explicitly Separated Commercial & Operational Parties */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <UserCheck className="h-3.5 w-3.5 text-primary" />
                  <span>
                    {localize(
                      'Separated Commercial & Port Parties (5 Roles)',
                      'الأطراف التجارية والتشغيلية المنفصلة (5 جهات)'
                    )}
                  </span>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div className="rounded-md border bg-background p-3">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      1. {localize('Importer of Record', 'المستورد الرسمي')}
                    </span>
                    <p className="mt-0.5 text-xs font-semibold text-foreground">
                      {locale === 'ar'
                        ? selectedShipment.importerNameAr ?? selectedShipment.consigneeNameAr
                        : selectedShipment.importerNameEn ?? selectedShipment.consigneeNameEn}
                    </p>
                  </div>

                  <div className="rounded-md border bg-background p-3">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      2. {localize('Consignee', 'المرسل إليه')}
                    </span>
                    <p className="mt-0.5 text-xs font-semibold text-foreground">
                      {locale === 'ar'
                        ? selectedShipment.consigneeNameAr
                        : selectedShipment.consigneeNameEn}
                    </p>
                  </div>

                  <div className="rounded-md border bg-background p-3">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      3. {localize('Notify Party', 'طرف الإخطار')}
                    </span>
                    <p className="mt-0.5 text-xs font-semibold text-foreground">
                      {locale === 'ar'
                        ? selectedShipment.notifyPartyNameAr ?? selectedShipment.notifyPartyName ?? '—'
                        : selectedShipment.notifyPartyName ?? '—'}
                    </p>
                  </div>

                  <div className="rounded-md border bg-background p-3">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      4. {localize('Shipping Agent', 'الوكيل الملاحي')}
                    </span>
                    <p className="mt-0.5 text-xs font-semibold text-foreground">
                      {locale === 'ar'
                        ? selectedShipment.shippingAgentNameAr ?? '—'
                        : selectedShipment.shippingAgentNameEn ?? '—'}
                    </p>
                  </div>

                  <div className="rounded-md border bg-background p-3 sm:col-span-2">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      5. {localize('Final Buyer / End Recipient', 'المشتري النهائي / المستفيد')}
                    </span>
                    <p className="mt-0.5 text-xs font-semibold text-foreground">
                      {locale === 'ar'
                        ? selectedShipment.finalBuyerNameAr ?? '—'
                        : selectedShipment.finalBuyerNameEn ?? '—'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Cargo Valuation & Metrics */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-md border bg-background p-3">
                  <span className="text-[11px] text-muted-foreground">
                    {localize('Packages', 'الطرود')}
                  </span>
                  <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-foreground">
                    {selectedShipment.totalPackages.toLocaleString()} {selectedShipment.packageType}
                  </p>
                </div>
                <div className="rounded-md border bg-background p-3">
                  <span className="text-[11px] text-muted-foreground">
                    {localize('Gross Weight', 'الوزن الإجمالي')}
                  </span>
                  <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-foreground">
                    {selectedShipment.grossWeightMt.toLocaleString()} MT
                  </p>
                </div>
                <div className="rounded-md border bg-background p-3">
                  <span className="text-[11px] text-muted-foreground">
                    {localize('Declared Value', 'القيمة المصرحة')}
                  </span>
                  <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-foreground">
                    {formatCurrencyUsd(selectedShipment.declaredValueUsd)}
                  </p>
                </div>
                <div className="rounded-md border bg-background p-3">
                  <span className="text-[11px] text-muted-foreground">
                    {localize('Shipper', 'الشاحن')}
                  </span>
                  <p className="mt-0.5 truncate text-xs font-medium text-foreground">
                    {selectedShipment.shipperName}
                  </p>
                </div>
              </div>

              {/* Cargo Items */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <Boxes className="h-3.5 w-3.5 text-primary" />
                  <span>{localize('Cargo Line Items', 'بنود البضائع')}</span>
                </div>
                {drawerCargoItems.length === 0 ? (
                  <p className="rounded-md border border-dashed p-4 text-xs text-muted-foreground">
                    {localize('No itemized cargo lines recorded yet.', 'لا توجد بنود بضائع مفصلة بعد.')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {drawerCargoItems.map((ci) => (
                      <div key={ci.id} className="rounded-md border bg-background p-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-foreground">
                            {locale === 'ar' ? ci.descriptionAr : ci.descriptionEn}
                          </span>
                          <span dir="ltr" className="font-mono text-[11px] text-primary">
                            HS {ci.hsCode}
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                          {ci.quantity.toLocaleString()} {ci.unit} ·{' '}
                          {(ci.grossWeightKg / 1000).toFixed(1)} MT ·{' '}
                          {getCargoCategoryLabel(ci.category, localize)} ·{' '}
                          {formatCurrencyUsd(ci.declaredValueUsd)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Linked Containers */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <ContainerIcon className="h-3.5 w-3.5 text-primary" />
                  <span>{localize('Linked Containers', 'الحاويات المرتبطة')}</span>
                </div>
                {drawerContainers.length === 0 ? (
                  <p className="rounded-md border border-dashed p-4 text-xs text-muted-foreground">
                    {localize('Breakbulk / bulk hold consignment (0 ISO containers).', 'شحنة بضائع سائبة بدون حاويات.')}
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {drawerContainers.map((cnt) => {
                      const cMeta = getContainerStatusMeta(cnt.status, localize);
                      return (
                        <div key={cnt.id} className="rounded-md border bg-background p-3 text-xs">
                          <div className="flex items-center justify-between">
                            <span dir="ltr" className="font-mono font-semibold text-foreground">
                              {cnt.containerNumber}
                            </span>
                            <span className={cMeta.colorClass}>{cMeta.label}</span>
                          </div>
                          <p dir="ltr" className="mt-1 font-mono text-[11px] text-muted-foreground">
                            {cnt.isoType} · {(cnt.grossWeightKg / 1000).toFixed(1)} MT
                            {cnt.yardLocation
                              ? ` · ${cnt.yardLocation.block}-${cnt.yardLocation.bay}-${cnt.yardLocation.row}`
                              : ''}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Create / Edit Shipment Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shipment-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-lg border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 id="shipment-modal-title" className="text-base font-semibold text-foreground">
                {editingShipment
                  ? localize('Edit Shipment & Parties', 'تعديل بيانات الشحنة والأطراف')
                  : localize('Register New Shipment (B/L)', 'تسجيل شحنة جديدة (بوليصة شحن)')}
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

            <form onSubmit={handleSubmit} className="mt-4 space-y-5">
              {formError && (
                <div className="rounded-md border border-status-critical/40 bg-status-critical/10 px-3 py-2 text-xs text-status-critical">
                  {formError}
                </div>
              )}

              {/* Core B/L & Manifest Linkage */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Shipment Ref', 'مرجع الشحنة')} *
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={shipmentRef}
                    onChange={(e) => setShipmentRef(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm text-foreground focus:border-ring focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Bill of Lading (B/L)', 'رقم بوليصة الشحن')} *
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={billOfLadingNumber}
                    onChange={(e) => setBillOfLadingNumber(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm text-foreground focus:border-ring focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Parent Manifest', 'قائمة الشحن (المنافيست)')} *
                  </label>
                  <select
                    value={manifestId}
                    onChange={(e) => handleManifestSelect(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none"
                  >
                    {manifests.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.manifestNumber} ({m.vesselName})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 5 Separated Parties Section */}
              <div className="space-y-3 rounded-md border bg-surface-sunken/40 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Building2 className="h-3.5 w-3.5 text-primary" />
                  <span>
                    {localize(
                      'Separated Commercial & Operational Parties',
                      'بيانات الأطراف التجارية والتشغيلية المنفصلة'
                    )}
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      1. {localize('Importer Organization', 'المستورد (المؤسسة)')} *
                    </label>
                    <select
                      value={importerOrgId}
                      onChange={(e) => handleImporterOrgSelect(e.target.value)}
                      className="mb-1.5 w-full rounded-md border bg-background px-2.5 py-1.5 text-xs text-foreground"
                    >
                      <option value="">{localize('Custom / Manual', 'إدخال يدوي')}</option>
                      {importerOrgs.map((o) => (
                        <option key={o.id} value={o.id}>
                          {locale === 'ar' ? o.nameAr : o.nameEn}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      placeholder={localize('Importer Name (EN)', 'اسم المستورد')}
                      value={importerNameEn}
                      onChange={(e) => setImporterNameEn(e.target.value)}
                      className="w-full rounded-md border bg-background px-3 py-1.5 text-xs text-foreground focus:border-ring focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      2. {localize('Consignee (Receiving Entity)', 'المرسل إليه')} *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={localize('Consignee Name (EN)', 'اسم المرسل إليه')}
                      value={consigneeNameEn}
                      onChange={(e) => setConsigneeNameEn(e.target.value)}
                      className="mb-1.5 w-full rounded-md border bg-background px-3 py-1.5 text-xs text-foreground focus:border-ring focus:outline-none"
                    />
                    <input
                      type="text"
                      placeholder={localize('Consignee Name (AR)', 'اسم المرسل إليه بالعربية')}
                      value={consigneeNameAr}
                      onChange={(e) => setConsigneeNameAr(e.target.value)}
                      className="w-full rounded-md border bg-background px-3 py-1.5 text-xs text-foreground focus:border-ring focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      3. {localize('Notify Party', 'طرف الإخطار')} *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={localize('Notify Party (EN)', 'اسم طرف الإخطار')}
                      value={notifyPartyName}
                      onChange={(e) => setNotifyPartyName(e.target.value)}
                      className="w-full rounded-md border bg-background px-3 py-1.5 text-xs text-foreground focus:border-ring focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      4. {localize('Shipping Agent', 'الوكيل الملاحي')} *
                    </label>
                    <select
                      value={shippingAgentOrgId}
                      onChange={(e) => handleAgentOrgSelect(e.target.value)}
                      className="mb-1.5 w-full rounded-md border bg-background px-2.5 py-1.5 text-xs text-foreground"
                    >
                      <option value="">{localize('Custom / Manual', 'إدخال يدوي')}</option>
                      {agentOrgs.map((o) => (
                        <option key={o.id} value={o.id}>
                          {locale === 'ar' ? o.nameAr : o.nameEn}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      placeholder={localize('Shipping Agent Name', 'اسم الوكيل الملاحي')}
                      value={shippingAgentNameEn}
                      onChange={(e) => setShippingAgentNameEn(e.target.value)}
                      className="w-full rounded-md border bg-background px-3 py-1.5 text-xs text-foreground focus:border-ring focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      5. {localize('Final Buyer / End Recipient', 'المشتري النهائي')} *
                    </label>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        required
                        placeholder={localize('Final Buyer (EN)', 'اسم المشتري النهائي (EN)')}
                        value={finalBuyerNameEn}
                        onChange={(e) => setFinalBuyerNameEn(e.target.value)}
                        className="w-full rounded-md border bg-background px-3 py-1.5 text-xs text-foreground focus:border-ring focus:outline-none"
                      />
                      <input
                        type="text"
                        placeholder={localize('Final Buyer (AR)', 'اسم المشتري النهائي (AR)')}
                        value={finalBuyerNameAr}
                        onChange={(e) => setFinalBuyerNameAr(e.target.value)}
                        className="w-full rounded-md border bg-background px-3 py-1.5 text-xs text-foreground focus:border-ring focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Cargo Specs & Status */}
              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Status', 'الحالة')}
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ShipmentStatus)}
                    className="w-full rounded-md border bg-background px-2.5 py-2 text-xs text-foreground"
                  >
                    {SHIPMENT_WORKFLOW_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {getShipmentStatusMeta(st, localize).label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Packages', 'الطرود')} *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={totalPackages}
                    onChange={(e) => setTotalPackages(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 font-mono text-xs text-foreground"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Gross Weight (MT)', 'الوزن (طن)')} *
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0.1}
                    required
                    value={grossWeightMt}
                    onChange={(e) => setGrossWeightMt(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 font-mono text-xs text-foreground"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {localize('Declared Value (USD)', 'القيمة (دولار)')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={declaredValueUsd}
                    onChange={(e) => setDeclaredValueUsd(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 font-mono text-xs text-foreground"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-foreground">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={hasReefer}
                    onChange={(e) => setHasReefer(e.target.checked)}
                    className="rounded border"
                  />
                  <span>{localize('Requires Reefer Plug', 'شحنة مبردة')}</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={hasHazmat}
                    onChange={(e) => setHasHazmat(e.target.checked)}
                    className="rounded border"
                  />
                  <span>{localize('Contains Dangerous Goods (IMDG)', 'مواد خطرة (IMDG)')}</span>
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
                    : editingShipment
                      ? localize('Save Shipment', 'حفظ التعديلات')
                      : localize('Register Shipment', 'تسجيل الشحنة')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isSuperAdmin && (
        <DeleteConfirmModal
          isOpen={Boolean(deletingShipment)}
          titleEn="Delete Shipment (B/L)"
          titleAr="حذف سجل الشحنة (بوليصة الشحن)"
          itemLabel={
            deletingShipment
              ? `${deletingShipment.billOfLadingNumber} — ${locale === 'ar' ? deletingShipment.consigneeNameAr : deletingShipment.consigneeNameEn}`
              : ''
          }
          itemReference={
            deletingShipment
              ? `${deletingShipment.shipmentRef ?? deletingShipment.manifestNumber} · ${deletingShipment.originPortCode} → ${deletingShipment.destinationPortCode}`
              : undefined
          }
          consequenceEn="Linked containers will be cleanly unlinked to empty stock, associated cargo items, clearance/delivery orders, and shipment documents will be removed, and parent manifest totals will be recalculated."
          consequenceAr="سيتم فك ارتباط الحاويات بأمان وحذف بنود البضائع وسجلات التخليص وأذون التسليم والوثائق المرتبطة وإعادة احتساب إجماليات المنافيست."
          onClose={() => setDeletingShipment(null)}
          onConfirm={async () => {
            if (!deletingShipment) return;
            const actorName = locale === 'ar' ? user.fullNameAr : user.fullNameEn;
            const res = await deleteService.deleteShipment(
              deletingShipment,
              session,
              actorName
            );
            if (selectedShipmentId === deletingShipment.id) {
              setSelectedShipmentId(null);
            }
            await loadData();
            showToast({
              title: localize('Shipment Deleted', 'تم حذف الشحنة'),
              description: localize(res.summaryEn, res.summaryAr),
              variant: 'success',
            });
          }}
        />
      )}
    </div>
  );
}
