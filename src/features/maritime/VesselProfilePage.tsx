import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Compass,
  FileText,
  History,
  Layers,
  Lock,
  Navigation,
  Package,
  Pencil,
  Ship,
  Trash2,
  Anchor,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { useToast } from '../../app/providers/ToastProvider';
import { DeleteConfirmModal } from '../../components/common/DeleteConfirmModal';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import {
  auditService,
  cargoItemsService,
  clearanceWorkflowsService,
  containersService,
  deleteService,
  documentsService,
  manifestsService,
  organizationsService,
  portCallsService,
  shipmentsService,
  vesselsService,
  voyagesService,
} from '../../services';
import {
  UserRole,
  type AuditLog,
  type CargoItem,
  type ClearanceWorkflow,
  type Container,
  type DocumentRecord,
  type Manifest,
  type Organization,
  type PortCall,
  type Shipment,
  type Vessel,
  type Voyage,
} from '../../types/database';
import {
  formatAstDateTime,
  getPortCallStatusMeta,
  getVesselStatusMeta,
  getVesselTypeLabel,
  getVoyageStatusMeta,
} from './maritimeFormatters';
import { VesselFormModal } from './VesselFormModal';
import { VesselSchematicPanel } from './VesselSchematicPanel';
import { Vessel3DInspectorDrawer } from './vessel3d/Vessel3DInspectorDrawer';

type ProfileTab =
  | 'overview'
  | 'schematic'
  | 'voyages'
  | 'port_calls'
  | 'manifests'
  | 'documents'
  | 'audit';

export function VesselProfilePage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { localize, locale, isRtl } = useLocale();
  const { role, user, roleDefinition, can } = useAuth();
  const { showToast } = useToast();

  const [vessel, setVessel] = useState<Vessel | null>(null);
  const [allVessels, setAllVessels] = useState<Vessel[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [voyages, setVoyages] = useState<Voyage[]>([]);
  const [portCalls, setPortCalls] = useState<PortCall[]>([]);
  const [manifests, setManifests] = useState<Manifest[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);
  const [cargoItems, setCargoItems] = useState<CargoItem[]>([]);
  const [clearances, setClearances] = useState<ClearanceWorkflow[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const requestedTab = searchParams.get('tab');
  const initialTab: ProfileTab =
    requestedTab === 'schematic' ||
    requestedTab === 'voyages' ||
    requestedTab === 'port_calls' ||
    requestedTab === 'manifests' ||
    requestedTab === 'documents' ||
    requestedTab === 'audit'
      ? requestedTab
      : 'overview';

  const [activeTab, setActiveTab] = useState<ProfileTab>(initialTab);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [is3DDrawerOpen, setIs3DDrawerOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  useEffect(() => {
    if (requestedTab === 'schematic') {
      setActiveTab('schematic');
    }
  }, [requestedTab]);

  const selectTab = (tab: ProfileTab) => {
    setActiveTab(tab);
    setSearchParams(tab === 'overview' ? {} : { tab }, { replace: true });
  };

  const session: RlsSessionContext = useMemo(
    () => ({
      role,
      userId: user.uid,
      organizationId: user.organizationId,
    }),
    [role, user.uid, user.organizationId]
  );

  const canReadManifests = roleDefinition.isInternalStaff;
  const canReadCargo = role !== UserRole.PUBLIC_VISITOR;
  const canReadClearance =
    role !== UserRole.PUBLIC_VISITOR && role !== UserRole.VESSEL_OPS;
  const canReadDocuments = role !== UserRole.PUBLIC_VISITOR;
  const canReadAudit =
    role === UserRole.SUPER_ADMIN || role === UserRole.PORT_ADMIN;
  const canUpdate = can('vessels', 'update');
  const isSuperAdmin = role === UserRole.SUPER_ADMIN;

  const loadProfile = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    setError(null);
    try {
      const target = await vesselsService.getById(id, session);
      setVessel(target);

      const isPublic = role === UserRole.PUBLIC_VISITOR;
      const [
        vList,
        orgList,
        voyList,
        pcList,
        manList,
        shpList,
        cntList,
        crgList,
        clrList,
        docList,
        audList,
      ] = await Promise.all([
        vesselsService.list({ session, pageSize: 100 }),
        isPublic
          ? Promise.resolve({ items: [] as Organization[] })
          : organizationsService.list({ session, pageSize: 100 }),
        voyagesService.list({ session, pageSize: 100 }),
        portCallsService.list({ session, pageSize: 100 }),
        canReadManifests
          ? manifestsService.list({ session, pageSize: 100 })
          : Promise.resolve({ items: [] as Manifest[] }),
        canReadCargo
          ? shipmentsService.list({ session, pageSize: 100 })
          : Promise.resolve({ items: [] as Shipment[] }),
        canReadCargo
          ? containersService.list({ session, pageSize: 100 })
          : Promise.resolve({ items: [] as Container[] }),
        canReadCargo
          ? cargoItemsService.list({ session, pageSize: 100 })
          : Promise.resolve({ items: [] as CargoItem[] }),
        canReadClearance
          ? clearanceWorkflowsService.list({ session, pageSize: 100 })
          : Promise.resolve({ items: [] as ClearanceWorkflow[] }),
        canReadDocuments
          ? documentsService.list({ session, pageSize: 100 })
          : Promise.resolve({ items: [] as DocumentRecord[] }),
        canReadAudit
          ? auditService.list({
              session,
              pageSize: 100,
              sortBy: 'timestamp',
              sortOrder: 'desc',
            })
          : Promise.resolve({ items: [] as AuditLog[] }),
      ]);

      const vesselVoyages = voyList.items.filter((v) => v.vesselId === target.id);
      const vesselCalls = pcList.items.filter((pc) => pc.vesselId === target.id);
      const linkedEntityIds = new Set<string>([
        target.id,
        ...vesselVoyages.map((v) => v.id),
        ...vesselCalls.map((pc) => pc.id),
      ]);
      const linkedRefs = [
        target.imoNumber,
        target.name,
        ...vesselVoyages.map((v) => v.voyageNumber),
        ...vesselCalls.map((pc) => pc.callReference),
      ];

      setAllVessels(vList.items);
      setOrganizations(orgList.items);
      setVoyages(vesselVoyages);
      setPortCalls(vesselCalls);
      setManifests(manList.items.filter((m) => m.vesselId === target.id));
      setShipments(shpList.items);
      setContainers(cntList.items);
      setCargoItems(crgList.items);
      setClearances(clrList.items);
      setDocuments(
        docList.items.filter(
          (d) =>
            linkedEntityIds.has(d.entityId) ||
            linkedRefs.some((ref) => d.entityReference.includes(ref))
        )
      );
      setAuditLogs(
        audList.items.filter(
          (a) =>
            linkedEntityIds.has(a.entityId) ||
            linkedRefs.some((ref) => a.entityReference.includes(ref))
        )
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load vessel profile.', 'تعذر تحميل ملف السفينة.')
      );
      setVessel(null);
    } finally {
      setIsLoading(false);
    }
  }, [
    id,
    role,
    session,
    canReadManifests,
    canReadCargo,
    canReadClearance,
    canReadDocuments,
    canReadAudit,
    localize,
  ]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const BackIcon = isRtl ? ArrowRight : ArrowLeft;

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-lg border border-border bg-card" />
        <div className="h-64 animate-pulse rounded-lg border border-border bg-card" />
      </div>
    );
  }

  if (error || !vessel) {
    return (
      <div className="space-y-4 rounded-lg border border-border bg-card p-6">
        <p className="text-sm font-medium text-status-critical">
          {error ?? localize('Vessel record was not found.', 'لم يتم العثور على سجل السفينة.')}
        </p>
        <Link
          to="/vessels"
          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
        >
          <BackIcon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{localize('Back to Vessels Registry', 'العودة إلى سجل السفن')}</span>
        </Link>
      </div>
    );
  }

  const statusMeta = getVesselStatusMeta(vessel.status, localize);
  const StatusIcon = statusMeta.icon;

  const tabs: Array<{
    id: ProfileTab;
    label: string;
    count?: number;
  }> = [
    { id: 'overview', label: localize('Overview', 'نظرة عامة') },
    { id: 'schematic', label: localize('Interior & Cargo Schematic', 'المخطط الهندسي والعنابر') },
    { id: 'voyages', label: localize('Voyage History', 'سجل الرحلات'), count: voyages.length },
    { id: 'port_calls', label: localize('Port Calls', 'طلبات الرسو'), count: portCalls.length },
    { id: 'manifests', label: localize('Manifests', 'قوائم الشحن'), count: manifests.length },
    { id: 'documents', label: localize('Documents', 'الوثائق'), count: documents.length },
    { id: 'audit', label: localize('Audit Log', 'سجل التدقيق'), count: auditLogs.length },
  ];

  return (
    <div className="space-y-5">
      {/* Top Profile Banner */}
      <div className="rounded-lg border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <Link
              to="/vessels"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-primary"
            >
              <BackIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{localize('Back to Vessels Registry', 'العودة إلى سجل السفن')}</span>
            </Link>

            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                {locale === 'ar' ? (vessel.nameAr ?? vessel.name) : vessel.name}
              </h1>
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 text-xs font-medium',
                  statusMeta.colorClass
                )}
              >
                <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{statusMeta.label}</span>
              </span>
            </div>

            <p className="text-xs text-muted-foreground">
              <span className="font-mono text-foreground" dir="ltr">
                IMO {vessel.imoNumber}
              </span>
              {' · '}
              <span className="font-mono" dir="ltr">
                MMSI {vessel.mmsi}
              </span>
              {' · '}
              <span className="font-mono" dir="ltr">
                {vessel.callSign}
              </span>
              {' · '}
              {getVesselTypeLabel(vessel.type, localize)}
              {' · '}
              {vessel.carrierName}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIs3DDrawerOpen(true)}
              data-testid="launch-3d-cargo-view-btn"
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 whitespace-nowrap shrink-0"
            >
              <Box className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{localize('Launch 3D Cargo View', 'عرض الشحنة ثلاثي الأبعاد')}</span>
            </button>

            {activeTab !== 'schematic' && (
              <button
                type="button"
                onClick={() => selectTab('schematic')}
                className="inline-flex items-center gap-1.5 rounded-md border border-primary/40 bg-primary/10 px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/20 whitespace-nowrap shrink-0"
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{localize('Open Cargo & Systems Schematic', 'فتح مخطط العنابر والأنظمة')}</span>
              </button>
            )}

            {canUpdate && (
              <button
                type="button"
                onClick={() => setIsEditOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary whitespace-nowrap shrink-0"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{localize('Edit Vessel', 'تعديل السفينة')}</span>
              </button>
            )}

            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setIsDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-status-critical/40 bg-status-critical/10 px-3.5 py-2 text-xs font-semibold text-status-critical transition-colors hover:bg-status-critical/20 whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{localize('Delete Vessel', 'حذف السفينة')}</span>
              </button>
            )}
          </div>
        </div>

        {/* 7-Tab Bar */}
        <div
          role="tablist"
          aria-label={localize('Vessel profile sections', 'أقسام ملف السفينة')}
          className="mt-5 flex flex-wrap gap-1 border-t border-border pt-3"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectTab(tab.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={cn(
                      'font-mono text-[11px] tabular-nums',
                      active ? 'text-primary-foreground/90' : 'text-muted-foreground'
                    )}
                    dir="ltr"
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'schematic' && (
        <VesselSchematicPanel
          vessel={vessel}
          allVessels={allVessels}
          onSwitchVessel={(nextId) => navigate(`/vessels/${nextId}?tab=schematic`)}
          voyages={voyages}
          portCalls={portCalls}
          manifests={manifests}
          shipments={shipments}
          containers={containers}
          cargoItems={cargoItems}
          clearanceWorkflows={clearances}
          isPublicMasked={role === UserRole.PUBLIC_VISITOR}
          viewerOrgId={
            role === UserRole.TRADER_IMPORTER ? user.organizationId : undefined
          }
        />
      )}

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-lg border border-border bg-card p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
              <Ship className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{localize('Technical Particulars', 'المواصفات الفنية والهندسية')}</span>
            </h2>
            <dl className="divide-y divide-border text-xs">
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">{localize('Flag State', 'دولة العلم')}</dt>
                <dd className="font-medium text-foreground">
                  <span className="font-mono" dir="ltr">{vessel.flagCountryCode}</span> ·{' '}
                  {localize(vessel.flagCountryEn, vessel.flagCountryAr)}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">{localize('Length Overall (LOA)', 'الطول الكلي')}</dt>
                <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                  {vessel.lengthOverallMeters.toFixed(1)} m
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">{localize('Beam', 'العرض')}</dt>
                <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                  {vessel.beamMeters.toFixed(1)} m
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">{localize('Maximum Draft', 'أقصى غاطس')}</dt>
                <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                  {vessel.maxDraftMeters.toFixed(1)} m
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">{localize('Gross Tonnage (GT)', 'الحمولة الإجمالية')}</dt>
                <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                  {vessel.grossTonnage.toLocaleString('en-US')}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">{localize('Deadweight Tonnage (DWT)', 'الحمولة الساكنة')}</dt>
                <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                  {vessel.deadweightTonnage.toLocaleString('en-US')} MT
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">{localize('TEU Capacity', 'سعة الحاويات')}</dt>
                <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                  {vessel.teuCapacity ? `${vessel.teuCapacity.toLocaleString('en-US')} TEU` : '—'}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">{localize('Year Built', 'سنة البناء')}</dt>
                <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                  {vessel.yearBuilt}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-lg border border-border bg-card p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
              <Compass className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{localize('Harbor Position & Schedule Summary (Sim)', 'ملخص الموقع والجدول (محاكاة)')}</span>
            </h2>
            <dl className="divide-y divide-border text-xs">
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">{localize('Coordinates', 'الإحداثيات')}</dt>
                <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                  {vessel.lastKnownPosition
                    ? `${vessel.lastKnownPosition.lat.toFixed(4)}° N, ${vessel.lastKnownPosition.lng.toFixed(4)}° E`
                    : '—'}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">{localize('Speed / Course', 'السرعة / الاتجاه')}</dt>
                <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                  {(vessel.speedKnots ?? 0).toFixed(1)} kn · {vessel.headingDegrees ?? 0}°
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">{localize('Active Voyages', 'الرحلات المسجلة')}</dt>
                <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                  {voyages.length}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">{localize('Aden Port Calls', 'طلبات رسو عدن')}</dt>
                <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                  {portCalls.length}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">{localize('Public Schedule', 'الجدول العام')}</dt>
                <dd className="font-medium text-foreground">
                  {vessel.isPublicSchedule
                    ? localize('Published', 'منشور')
                    : localize('Internal Only', 'داخلي فقط')}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">{localize('Last Updated (AST)', 'آخر تحديث')}</dt>
                <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                  {formatAstDateTime(vessel.updatedAt)}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {activeTab === 'voyages' && (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Navigation className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{localize('Voyage History', 'سجل الرحلات البحرية')}</span>
            </h2>
            <Link to="/voyages" className="text-xs font-medium text-primary hover:underline">
              {localize('Open Voyages Module', 'فتح إدارة الرحلات')}
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-[11px] font-semibold uppercase text-muted-foreground">
                  <th className="px-4 py-2.5 text-start">{localize('Voyage #', 'رقم الرحلة')}</th>
                  <th className="px-3 py-2.5 text-start">{localize('Service Line', 'الخط')}</th>
                  <th className="px-3 py-2.5 text-start">{localize('Route', 'المسار')}</th>
                  <th className="px-3 py-2.5 text-start">{localize('ETA / ATA (AST)', 'الوصول')}</th>
                  <th className="px-3 py-2.5 text-start">{localize('ETD / ATD (AST)', 'المغادرة')}</th>
                  <th className="px-4 py-2.5 text-start">{localize('Status', 'الحالة')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {voyages.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                      {localize('No voyage records linked to this vessel.', 'لا توجد رحلات مرتبطة بهذه السفينة.')}
                    </td>
                  </tr>
                ) : (
                  voyages.map((voy) => {
                    const m = getVoyageStatusMeta(voy.status, localize);
                    const Icon = m.icon;
                    return (
                      <tr key={voy.id}>
                        <td className="px-4 py-3 font-mono font-semibold text-foreground" dir="ltr">
                          {voy.voyageNumber}
                        </td>
                        <td className="px-3 py-3 text-muted-foreground">{voy.serviceLine}</td>
                        <td className="px-3 py-3">
                          <span className="font-mono" dir="ltr">
                            {voy.originPortCode} → YEADE → {voy.destinationPortCode}
                          </span>
                        </td>
                        <td className="px-3 py-3 font-mono tabular-nums text-foreground" dir="ltr">
                          {formatAstDateTime(voy.ata ?? voy.eta ?? voy.scheduledArrivalDate)}
                        </td>
                        <td className="px-3 py-3 font-mono tabular-nums text-muted-foreground" dir="ltr">
                          {formatAstDateTime(voy.atd ?? voy.etd)}
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn('inline-flex items-center gap-1.5 font-medium', m.colorClass)}>
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{m.label}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'port_calls' && (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Anchor className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{localize('Aden Port Calls', 'طلبات الرسو في ميناء عدن')}</span>
            </h2>
            <Link to="/port-calls" className="text-xs font-medium text-primary hover:underline">
              {localize('Open Port Calls Module', 'فتح طلبات الرسو')}
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-[11px] font-semibold uppercase text-muted-foreground">
                  <th className="px-4 py-2.5 text-start">{localize('Call Ref', 'المرجع')}</th>
                  <th className="px-3 py-2.5 text-start">{localize('Terminal / Berth', 'المحطة / الرصيف')}</th>
                  <th className="px-3 py-2.5 text-start">{localize('ETA (AST)', 'الوصول المتوقع')}</th>
                  <th className="px-3 py-2.5 text-start">{localize('ETD (AST)', 'المغادرة المتوقعة')}</th>
                  <th className="px-3 py-2.5 text-start">{localize('Draft', 'الغاطس')}</th>
                  <th className="px-4 py-2.5 text-start">{localize('Status', 'الحالة')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {portCalls.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                      {localize('No port calls logged for this vessel.', 'لا توجد طلبات رسو مسجلة لهذه السفينة.')}
                    </td>
                  </tr>
                ) : (
                  portCalls.map((pc) => {
                    const m = getPortCallStatusMeta(pc.status, localize);
                    const Icon = m.icon;
                    return (
                      <tr key={pc.id}>
                        <td className="px-4 py-3 font-mono font-semibold text-foreground" dir="ltr">
                          {pc.callReference}
                        </td>
                        <td className="px-3 py-3 font-mono text-foreground" dir="ltr">
                          {pc.terminalCode} {pc.berthCode ? `· ${pc.berthCode}` : ''}
                        </td>
                        <td className="px-3 py-3 font-mono tabular-nums text-foreground" dir="ltr">
                          {formatAstDateTime(pc.eta)}
                        </td>
                        <td className="px-3 py-3 font-mono tabular-nums text-muted-foreground" dir="ltr">
                          {formatAstDateTime(pc.etd)}
                        </td>
                        <td className="px-3 py-3 font-mono tabular-nums text-foreground" dir="ltr">
                          {pc.arrivalDraftMeters.toFixed(1)} m
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn('inline-flex items-center gap-1.5 font-medium', m.colorClass)}>
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{m.label}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'manifests' && (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="border-b border-border px-5 py-3.5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Package className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{localize('Linked Cargo Manifests', 'قوائم الشحن المرتبطة')}</span>
            </h2>
          </div>
          {!canReadManifests ? (
            <div className="flex items-center gap-2.5 p-6 text-xs text-muted-foreground">
              <Lock className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>
                {localize(
                  'Cargo manifests are restricted to internal port staff under role-based access policy.',
                  'قوائم الشحن مقتصرة على موظفي الميناء الداخليين وفق سياسة الصلاحيات.'
                )}
              </span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-start text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-[11px] font-semibold uppercase text-muted-foreground">
                    <th className="px-4 py-2.5 text-start">{localize('Manifest #', 'رقم المانيفست')}</th>
                    <th className="px-3 py-2.5 text-start">{localize('Direction', 'الاتجاه')}</th>
                    <th className="px-3 py-2.5 text-start">{localize('Route', 'المسار')}</th>
                    <th className="px-3 py-2.5 text-start">{localize('Shipments / TEU', 'الشحنات / الحاويات')}</th>
                    <th className="px-3 py-2.5 text-start">{localize('Gross Weight', 'الوزن الإجمالي')}</th>
                    <th className="px-4 py-2.5 text-start">{localize('Status', 'الحالة')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {manifests.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                        {localize('No manifests filed for this vessel.', 'لا توجد قوائم شحن مسجلة لهذه السفينة.')}
                      </td>
                    </tr>
                  ) : (
                    manifests.map((man) => (
                      <tr key={man.id}>
                        <td className="px-4 py-3 font-mono font-semibold text-foreground" dir="ltr">
                          {man.manifestNumber}
                        </td>
                        <td className="px-3 py-3 capitalize text-foreground">{man.direction}</td>
                        <td className="px-3 py-3 font-mono text-muted-foreground" dir="ltr">
                          {man.portOfLoadingCode} → {man.portOfDischargeCode}
                        </td>
                        <td className="px-3 py-3 font-mono tabular-nums text-foreground" dir="ltr">
                          {man.totalShipments} B/L · {man.totalContainers} Ctr
                        </td>
                        <td className="px-3 py-3 font-mono tabular-nums text-foreground" dir="ltr">
                          {man.totalGrossWeightMt.toLocaleString('en-US')} MT
                        </td>
                        <td className="px-4 py-3 capitalize text-status-info">{man.status.replace('_', ' ')}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'documents' && (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="border-b border-border px-5 py-3.5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{localize('Vessel & Clearance Documents', 'الوثائق والشهادات البحرية')}</span>
            </h2>
          </div>
          {!canReadDocuments ? (
            <div className="flex items-center gap-2.5 p-6 text-xs text-muted-foreground">
              <Lock className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>
                {localize(
                  'Vessel regulatory documents are restricted for public visitors.',
                  'الوثائق التنظيمية للسفينة غير متاحة للزوار العامين.'
                )}
              </span>
            </div>
          ) : documents.length === 0 ? (
            <p className="p-6 text-center text-xs text-muted-foreground">
              {localize('No documents directly attached to this vessel.', 'لا توجد وثائق مرفقة مباشرة بهذه السفينة.')}
            </p>
          ) : (
            <ul className="divide-y divide-border text-xs">
              {documents.map((doc) => (
                <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                  <div>
                    <div className="font-medium text-foreground">
                      {localize(doc.titleEn, doc.titleAr)}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      <span className="font-mono" dir="ltr">{doc.documentNumber}</span>
                      {' · '}
                      <span className="font-mono" dir="ltr">{doc.fileName}</span>
                    </div>
                  </div>
                  <span className="font-medium capitalize text-status-info">
                    {doc.status.replace('_', ' ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="border-b border-border px-5 py-3.5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <History className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{localize('Vessel Audit Trail', 'سجل تدقيق السفينة')}</span>
            </h2>
          </div>
          {!canReadAudit ? (
            <div className="flex items-center gap-2.5 p-6 text-xs text-muted-foreground">
              <Lock className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>
                {localize(
                  'Audit logs are restricted to Super Admin and Port Admin roles.',
                  'سجلات التدقيق متاحة لمدير النظام الأعلى ومدير الميناء فقط.'
                )}
              </span>
            </div>
          ) : auditLogs.length === 0 ? (
            <p className="p-6 text-center text-xs text-muted-foreground">
              {localize('No audit events recorded for this vessel yet.', 'لم تُسجل أحداث تدقيق لهذه السفينة بعد.')}
            </p>
          ) : (
            <ul className="divide-y divide-border text-xs">
              {auditLogs.map((log) => (
                <li key={log.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <div className="font-medium text-foreground">
                      {localize(log.summaryEn, log.summaryAr)}
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      {log.actorName} · {log.actorRole} ·{' '}
                      <span className="font-mono" dir="ltr">{log.entityReference}</span>
                    </div>
                  </div>
                  <time className="font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
                    {formatAstDateTime(log.timestamp)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <VesselFormModal
        isOpen={isEditOpen}
        editingVessel={vessel}
        existingVessels={allVessels}
        organizations={organizations}
        onClose={() => setIsEditOpen(false)}
        onSaved={(updated) => setVessel(updated)}
      />

      <Vessel3DInspectorDrawer
        isOpen={is3DDrawerOpen}
        onClose={() => setIs3DDrawerOpen(false)}
        vessel={vessel}
        voyages={voyages}
        portCalls={portCalls}
        manifests={manifests}
        shipments={shipments}
        containers={containers}
        cargoItems={cargoItems}
        clearanceWorkflows={clearances}
      />

      {isSuperAdmin && (
        <DeleteConfirmModal
          isOpen={isDeleteOpen}
          titleEn="Delete Vessel Record"
          titleAr="حذف سجل السفينة"
          itemLabel={locale === 'ar' ? (vessel.nameAr ?? vessel.name) : vessel.name}
          itemReference={`IMO ${vessel.imoNumber} · ${vessel.callSign}`}
          consequenceEn="All linked voyages and port calls for this vessel will be removed, occupied berths will be released to available, and container references will be cleanly unlinked."
          consequenceAr="سيتم حذف جميع الرحلات وطلبات الرسو المرتبطة بهذه السفينة وتحرير الأرصفة المشغولة وفك ارتباط مراجع الحاويات بأمان."
          onClose={() => setIsDeleteOpen(false)}
          onConfirm={async () => {
            const actorName = locale === 'ar' ? user.fullNameAr : user.fullNameEn;
            const res = await deleteService.deleteVessel(vessel, session, actorName);
            showToast({
              title: localize('Vessel Deleted', 'تم حذف السفينة'),
              description: localize(res.summaryEn, res.summaryAr),
              variant: 'success',
            });
            navigate('/vessels', { replace: true });
          }}
        />
      )}
    </div>
  );
}
