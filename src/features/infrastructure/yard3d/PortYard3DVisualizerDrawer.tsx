import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Box,
  Building2,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Layers,
  Lock,
  MapPin,
  Package,
  PackageOpen,
  RotateCcw,
  ShieldCheck,
  Thermometer,
  Warehouse as WarehouseIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../../../app/providers/AuthProvider';
import { useLocale } from '../../../app/providers/LocaleProvider';
import { useTheme } from '../../../app/providers/ThemeProvider';
import type { RlsSessionContext } from '../../../lib/rbac/rls';
import { cn } from '../../../lib/utils';
import { canInspectCargoInterior } from '../../../security/permissions';
import {
  cargoItemsService,
  clearanceWorkflowsService,
  containersService,
  organizationsService,
  shipmentsService,
  terminalsService,
  warehousesService,
} from '../../../services';
import {
  UserRole,
  type CargoItem,
  type ClearanceWorkflow,
  type Container,
  type Organization,
  type Shipment,
  type Terminal,
  type Warehouse,
} from '../../../types/database';
import { formatSlotWeightMt } from '../../maritime/vessel3d/vessel3DLogic';
import { PortYard3DScene } from './PortYard3DScene';
import {
  buildPortYard3DModel,
  CARGO_BUCKET_META,
  formatStorageDuration,
  YARD_CLEARANCE_META,
  type CargoInteriorPropType,
  type CargoVisualBucket,
  type YardCargoItem3D,
  type YardClearanceStatusBucket,
  type YardColorMode,
} from './yard3DLogic';

const INTERIOR_PROP_META: Record<
  CargoInteriorPropType,
  { labelEn: string; labelAr: string }
> = {
  vehicles: {
    labelEn: 'Secured Vehicles (Ro-Ro)',
    labelAr: 'مركبات وشاحنات مؤمّنة',
  },
  pallets: {
    labelEn: 'Cold-Chain Pallets & Cartons',
    labelAr: 'طبليات وكراتين مبردة',
  },
  barrels: {
    labelEn: 'Chemical / Hazmat Drums',
    labelAr: 'براميل كيميائية وخطرة',
  },
  machinery_crates: {
    labelEn: 'Precision Machinery Skids',
    labelAr: 'وحدات ومعدات صناعية',
  },
  timber_crates: {
    labelEn: 'Reinforced Cargo Crates',
    labelAr: 'صناديق وشحنات عامة',
  },
};

export interface PortYard3DVisualizerDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  /** Optional initial zone focus ('all' | 'ACT' | 'MW' | 'OH' | warehouseId) */
  initialZoneKey?: string;
  /** Optional preloaded datasets (any omitted collections are loaded automatically under RLS) */
  terminals?: Terminal[];
  warehouses?: Warehouse[];
  containers?: Container[];
  shipments?: Shipment[];
  cargoItems?: CargoItem[];
  clearanceWorkflows?: ClearanceWorkflow[];
  /** Force public-safe redaction (e.g. when opened from Public Portal) */
  isPublicSafe?: boolean;
}

function formatArrivalDate(iso: string, locale: 'en' | 'ar'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  try {
    return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-YE' : 'en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(date);
  } catch {
    return iso.slice(0, 10);
  }
}

export function PortYard3DVisualizerDrawer({
  isOpen,
  onClose,
  initialZoneKey = 'all',
  terminals: propTerminals,
  warehouses: propWarehouses,
  containers: propContainers,
  shipments: propShipments,
  cargoItems: propCargoItems,
  clearanceWorkflows: propClearances,
  isPublicSafe = false,
}: PortYard3DVisualizerDrawerProps) {
  const { localize, locale, isRtl } = useLocale();
  const { theme } = useTheme();
  const { role, user, hasCap } = useAuth();
  const isDark = theme === 'dark';

  const [loadedTerminals, setLoadedTerminals] = useState<Terminal[]>(propTerminals ?? []);
  const [loadedWarehouses, setLoadedWarehouses] = useState<Warehouse[]>(propWarehouses ?? []);
  const [loadedContainers, setLoadedContainers] = useState<Container[]>(propContainers ?? []);
  const [loadedShipments, setLoadedShipments] = useState<Shipment[]>(propShipments ?? []);
  const [loadedCargoItems, setLoadedCargoItems] = useState<CargoItem[]>(propCargoItems ?? []);
  const [loadedClearances, setLoadedClearances] = useState<ClearanceWorkflow[]>(propClearances ?? []);
  const [loadedOrganizations, setLoadedOrganizations] = useState<Organization[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Interactive 3D controls
  const [activeZoneKey, setActiveZoneKey] = useState<string>(initialZoneKey || 'all');
  const [cameraCommandSeq, setCameraCommandSeq] = useState<number>(0);
  const [colorMode, setColorMode] = useState<YardColorMode>('category');
  const [cutawayRoofs, setCutawayRoofs] = useState<boolean>(true);
  const [selectedItem, setSelectedItem] = useState<YardCargoItem3D | null>(null);
  const [isControlsCollapsed, setIsControlsCollapsed] = useState<boolean>(false);

  const session: RlsSessionContext = useMemo(
    () => ({
      role,
      userId: user.uid,
      organizationId: user.organizationId,
    }),
    [role, user.uid, user.organizationId]
  );

  const effectivePublicMasked = isPublicSafe || role === UserRole.PUBLIC_VISITOR;
  const viewerOrgId = role === UserRole.TRADER_IMPORTER ? user.organizationId : undefined;

  // Hydrate yard, container, shipment, and warehouse data strictly by role capabilities
  const hydrateData = useCallback(async () => {
    if (!isOpen) return;

    setIsLoadingData(true);
    setLoadError(null);
    try {
      const canReadWarehouses = !isPublicSafe && hasCap('canViewWarehouses');
      const canReadContainers = !isPublicSafe && hasCap('canViewContainers');
      const canReadShipments = !isPublicSafe && hasCap('canViewShipments');
      const canReadCargoItems = !isPublicSafe && hasCap('canViewCargoItems');
      const canReadClearance = !isPublicSafe && hasCap('canViewClearance');
      const canReadOrgs = !isPublicSafe && hasCap('canViewTradersDirectory');

      const [tRes, wRes, cRes, sRes, ciRes, cwRes, oRes] = await Promise.all([
        propTerminals !== undefined
          ? Promise.resolve({ items: propTerminals })
          : terminalsService.list({ session, pageSize: 50 }),
        propWarehouses !== undefined
          ? Promise.resolve({ items: propWarehouses })
          : canReadWarehouses
            ? warehousesService.list({ session, pageSize: 50 })
            : Promise.resolve({ items: [] as Warehouse[] }),
        propContainers !== undefined
          ? Promise.resolve({ items: propContainers })
          : canReadContainers
            ? containersService.list({ session, pageSize: 250 })
            : Promise.resolve({ items: [] as Container[] }),
        propShipments !== undefined
          ? Promise.resolve({ items: propShipments })
          : canReadShipments
            ? shipmentsService.list({ session, pageSize: 200 })
            : Promise.resolve({ items: [] as Shipment[] }),
        propCargoItems !== undefined
          ? Promise.resolve({ items: propCargoItems })
          : canReadCargoItems
            ? cargoItemsService.list({ session, pageSize: 250 })
            : Promise.resolve({ items: [] as CargoItem[] }),
        propClearances !== undefined
          ? Promise.resolve({ items: propClearances })
          : canReadClearance
            ? clearanceWorkflowsService.list({ session, pageSize: 150 })
            : Promise.resolve({ items: [] as ClearanceWorkflow[] }),
        canReadOrgs
          ? organizationsService.list({ session, pageSize: 100 })
          : Promise.resolve({ items: [] as Organization[] }),
      ]);

      setLoadedTerminals(tRes.items);
      setLoadedWarehouses(wRes.items);
      setLoadedContainers(cRes.items);
      setLoadedShipments(sRes.items);
      setLoadedCargoItems(ciRes.items);
      setLoadedClearances(cwRes.items);
      setLoadedOrganizations(oRes.items);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : localize(
              'Unable to load 3D port terminal & yard cargo data.',
              'تعذر تحميل بيانات الساحات والمحطات ثلاثية الأبعاد.'
            )
      );
    } finally {
      setIsLoadingData(false);
    }
  }, [
    isOpen,
    propTerminals,
    propWarehouses,
    propContainers,
    propShipments,
    propCargoItems,
    propClearances,
    hasCap,
    isPublicSafe,
    session,
    localize,
  ]);

  useEffect(() => {
    void hydrateData();
  }, [hydrateData]);

  // Sync initialZoneKey whenever drawer opens
  useEffect(() => {
    if (!isOpen) {
      setSelectedItem(null);
      return;
    }

    setActiveZoneKey(initialZoneKey || 'all');
    setCameraCommandSeq((prev) => prev + 1);
    setSelectedItem(null);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedItem((current) => {
          if (current) return null;
          onClose();
          return null;
        });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, initialZoneKey, onClose]);

  const model = useMemo(() => {
    if (!isOpen) return null;
    return buildPortYard3DModel({
      terminals: loadedTerminals,
      warehouses: loadedWarehouses,
      containers: loadedContainers,
      shipments: loadedShipments,
      cargoItems: loadedCargoItems,
      clearanceWorkflows: loadedClearances,
      organizations: loadedOrganizations,
      isPublicMasked: effectivePublicMasked,
      viewerOrgId,
      viewerRole: role,
    });
  }, [
    isOpen,
    loadedTerminals,
    loadedWarehouses,
    loadedContainers,
    loadedShipments,
    loadedCargoItems,
    loadedClearances,
    loadedOrganizations,
    effectivePublicMasked,
    viewerOrgId,
    role,
  ]);

  const roleAllowsInterior = !effectivePublicMasked && hasCap('canInspectCargoInterior');
  const canInspectSelectedInterior = useMemo(() => {
    if (!selectedItem) return false;
    return canInspectCargoInterior(role, {
      isPublicSafe: effectivePublicMasked,
      isOwnerMasked: selectedItem.isOwnerMasked,
      viewerOrgId,
      itemConsigneeOrgId: selectedItem.consigneeOrgId,
    });
  }, [selectedItem, role, effectivePublicMasked, viewerOrgId]);

  const handleSelectZone = (zoneKey: string) => {
    setSelectedItem(null);
    setActiveZoneKey(zoneKey);
    setCameraCommandSeq((prev) => prev + 1);
  };

  const handleResetView = () => {
    setSelectedItem(null);
    setActiveZoneKey('all');
    setCameraCommandSeq((prev) => prev + 1);
  };

  const handleSelectItem = useCallback((item: YardCargoItem3D | null) => {
    setSelectedItem(item);
  }, []);

  // Strict mount guard: WebGL canvas unmounts & disposes completely when closed
  if (!isOpen) return null;

  const primaryZoneTabs: Array<{ key: string; labelEn: string; labelAr: string }> = [
    { key: 'all', labelEn: 'All Port', labelAr: 'الميناء بالكامل' },
    { key: 'ACT', labelEn: 'ACT Container Terminal', labelAr: 'محطة عدن للحاويات' },
    { key: 'MW', labelEn: "Ma'alla Terminal", labelAr: 'محطة المعلا' },
    { key: 'OH', labelEn: 'Oil Harbor', labelAr: 'ميناء الزيت' },
  ];

  const warehouseQuickTargets: Array<{ key: string; code: string; labelEn: string; labelAr: string }> = [
    { key: 'wh-act-cy1', code: 'CY-NORTH', labelEn: 'Blocks A–E', labelAr: 'بلوكات A–E' },
    { key: 'wh-act-rf1', code: 'RF-C2', labelEn: 'Reefer Block C', labelAr: 'المبردات C2' },
    { key: 'wh-mw-shed1', code: 'SHED-03', labelEn: 'Transit Shed 3', labelAr: 'المستودع 3' },
    { key: 'wh-mw-silo', code: 'SILO-A', labelEn: 'Grain Silos', labelAr: 'صوامع الغلال' },
  ];

  const drawerContent = (
    <div
      className="fixed inset-0 z-[1100] flex"
      dir={isRtl ? 'rtl' : 'ltr'}
      role="dialog"
      aria-modal="true"
      aria-label={localize('3D Port Terminal & Yard Cargo Visualizer', 'عارض محطات وساحات الميناء ثلاثي الأبعاد')}
      data-testid="port-yard-3d-drawer"
    >
      {/* Dimmed Backdrop (No CSS backdrop-blur over WebGL) */}
      <div
        className="fixed inset-0 bg-black/70 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Responsive Wide Slide-Over Drawer */}
      <aside
        className={cn(
          'relative ms-auto flex h-full w-full flex-col bg-background text-foreground shadow-2xl',
          'lg:w-[82vw] lg:max-w-[1520px]',
          isRtl ? 'border-e border-border' : 'border-s border-border'
        )}
      >
        {/* Top Drawer Header */}
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-border bg-card px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <h2 className="truncate text-sm font-semibold tracking-tight text-foreground sm:text-base">
                {localize(
                  '3D Port Terminal & Yard Cargo Visualizer',
                  'العارض ثلاثي الأبعاد لمحطات وساحات وبضائع الميناء'
                )}
              </h2>
            </div>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {model ? (
                <>
                  <span className="font-mono tabular-nums text-foreground" dir="ltr">
                    {model.stats.containerCount}
                  </span>{' '}
                  {localize('yard containers', 'حاوية في الساحات')}
                  {' · '}
                  <span className="font-mono tabular-nums text-foreground" dir="ltr">
                    {model.stats.warehouseBulkCount}
                  </span>{' '}
                  {localize('warehouse bulk lots', 'دفعة بضائع مستودعات')}
                  {' · '}
                  <span className="font-mono tabular-nums text-foreground" dir="ltr">
                    {model.stats.clearedCount}
                  </span>{' '}
                  {localize('customs cleared', 'مخلّصة جمركياً')}
                  {effectivePublicMasked && (
                    <>
                      {' · '}
                      <span className="text-primary">
                        {localize('Commercial owners masked (RBAC)', 'بيانات المستوردين محجوبة (RBAC)')}
                      </span>
                    </>
                  )}
                </>
              ) : (
                localize('Initializing port yard layout...', 'جاري تحميل مخطط الساحات والمستودعات...')
              )}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleResetView}
              className="hidden items-center gap-1.5 rounded-md border border-border bg-background px-3 py-2 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary sm:inline-flex whitespace-nowrap shrink-0"
              title={localize('Reset 3D Port Camera', 'إعادة ضبط كاميرا الميناء')}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{localize('Reset View', 'إعادة العرض')}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={localize('Close 3D Port Yard Visualizer', 'إغلاق العارض ثلاثي الأبعاد')}
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Main 3D Viewport Area (Unobstructed Center) */}
        <div className="relative flex-1 overflow-hidden bg-[#070f1d]">
          {isLoadingData || !model ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
              {loadError ? (
                <>
                  <Building2 className="h-8 w-8 text-status-critical" aria-hidden="true" />
                  <p className="text-sm font-semibold text-status-critical">{loadError}</p>
                  <button
                    type="button"
                    onClick={() => void hydrateData()}
                    className="rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
                  >
                    {localize('Retry', 'إعادة المحاولة')}
                  </button>
                </>
              ) : (
                <>
                  <div className="h-9 w-9 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  <p className="text-xs font-medium text-slate-300">
                    {localize(
                      'Rendering ACT Container Terminal, Ma\'alla Sheds, Grain Silos & Oil Harbor...',
                      'جاري تجهيز مجسم محطة الحاويات، مستودعات المعلا، الصوامع وميناء الزيت...'
                    )}
                  </p>
                </>
              )}
            </div>
          ) : (
            <>
              <PortYard3DScene
                model={model}
                colorMode={colorMode}
                activeZoneKey={activeZoneKey}
                cameraCommandSeq={cameraCommandSeq}
                cutawayRoofs={cutawayRoofs}
                selectedItemId={selectedItem?.id ?? null}
                canInspectSelectedInterior={canInspectSelectedInterior}
                onSelectItem={handleSelectItem}
                isDark={isDark}
              />

              {/* Subtle Top-Start Guidance Bar when no container/stack is selected */}
              {!selectedItem && (
                <div className="pointer-events-none absolute start-3 top-3 z-10 rounded-md border border-[#c8ab6f]/30 bg-[#091529]/92 px-3 py-1.5 text-[11px] text-slate-200 shadow-lg">
                  {roleAllowsInterior
                    ? localize(
                        'Click any 3D container or warehouse stack to open & inspect interior cargo · Drag to orbit · Scroll to zoom',
                        'انقر على أي حاوية أو رصة بضائع لفتحها ومعاينة محتواها ثلاثي الأبعاد · اسحب للتدوير · مرر للتكبير'
                      )
                    : localize(
                        'Exterior-only 3D view (RBAC) · Click a container to view non-sensitive exterior metadata · Interior sealed',
                        'عرض خارجي ثلاثي الأبعاد (حسب الصلاحيات) · انقر على الحاوية للبيانات الخارجية فقط · المحتوى الداخلي مغلق'
                      )}
                </div>
              )}

              {/* Sleek Glass/Navy Container Inspection HUD Card (Full Open vs Sealed Restricted) */}
              {selectedItem && (
                <section
                  data-testid="yard-3d-inspect-hud"
                  aria-label={localize(
                    'Container 3D Inspection HUD',
                    'بطاقة فحص الحاوية ثلاثية الأبعاد'
                  )}
                  className="absolute start-3 top-3 z-20 max-h-[calc(100%-140px)] w-[356px] max-w-[calc(100%-24px)] overflow-y-auto rounded-lg border border-[#c8ab6f]/45 bg-[#081326]/95 p-4 text-xs text-slate-100 shadow-2xl"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-slate-700/80 pb-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#d6bc84]">
                        {!canInspectSelectedInterior ? (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                        ) : selectedItem.kind === 'warehouse_bulk' ? (
                          <WarehouseIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <PackageOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {!canInspectSelectedInterior
                            ? localize('Sealed Unit · Exterior Metadata Only', 'وحدة مغلقة · بيانات خارجية فقط')
                            : selectedItem.kind === 'warehouse_bulk'
                              ? localize('Open Warehouse Lot Inspection', 'فحص داخلي لدفعة المستودع')
                              : localize('Open Container Inspection', 'وضع فحص الحاوية المفتوحة')}
                        </span>
                        {canInspectSelectedInterior && selectedItem.isTrackedDbRecord && (
                          <span className="text-emerald-400">
                            · {localize('Live DB', 'سجل حي')}
                          </span>
                        )}
                      </div>

                      <h3
                        dir="ltr"
                        className="mt-1 font-mono text-sm font-bold tracking-tight text-white"
                      >
                        {selectedItem.referenceCode}
                        {selectedItem.isoType ? (
                          <span className="ms-2 text-xs font-medium text-slate-400">
                            {selectedItem.isoType}
                          </span>
                        ) : null}
                      </h3>

                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-300">
                        <MapPin className="h-3 w-3 shrink-0 text-[#c8ab6f]" aria-hidden="true" />
                        <span className="truncate font-mono" dir="ltr">
                          {selectedItem.slotLabel}
                        </span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedItem(null)}
                      aria-label={localize('Close container inspection', 'إغلاق فحص الحاوية')}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-slate-900/80 text-slate-300 transition-colors hover:border-[#c8ab6f]/60 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {!canInspectSelectedInterior ? (
                    <>
                      {/* Zero-Trust Access Restricted Notice — Container Remains Sealed */}
                      <div
                        data-testid="yard-3d-access-restricted"
                        className="mt-3 rounded-md border border-amber-500/45 bg-amber-950/45 p-3 text-[11px] text-amber-100"
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {localize(
                              'Access Restricted: Insufficient Role Permissions',
                              'الوصول مقيد: صلاحيات الدور غير كافية'
                            )}
                          </span>
                        </div>
                        <p className="mt-1 leading-relaxed text-amber-100/90">
                          {role === UserRole.TRADER_IMPORTER &&
                          selectedItem.ownerMaskReason === 'other_organization'
                            ? localize(
                                'This unit belongs to another merchant/organization. Interior 3D cargo inspection and commercial manifests are strictly isolated to your own shipments.',
                                'هذه الوحدة تابعة لتاجر أو مؤسسة أخرى. فحص المحتوى الداخلي ثلاثي الأبعاد والبوالص محصور بشحناتك الخاصة فقط.'
                              )
                            : localize(
                                'Container remains sealed. Your active role is restricted to non-sensitive exterior yard metadata and cannot view interior 3D cargo, Bills of Lading, or importer details.',
                                'تبقى الحاوية مغلقة. دورك الحالي مقيد بالبيانات الخارجية غير الحساسة فقط ولا يملك صلاحية فحص المحتوى الداخلي ثلاثي الأبعاد أو البوالص.'
                              )}
                        </p>
                      </div>

                      {/* Non-Sensitive Exterior Metadata Only */}
                      <dl className="mt-3 space-y-2 text-[11px]">
                        <div className="flex items-center justify-between gap-3">
                          <dt className="text-slate-400">
                            {localize('Unit ID', 'رقم الوحدة')}
                          </dt>
                          <dd className="font-mono font-semibold text-white" dir="ltr">
                            {selectedItem.referenceCode}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-t border-slate-800 pt-2">
                          <dt className="text-slate-400">
                            {localize('ISO Size / Type', 'المقاس والنوع')}
                          </dt>
                          <dd className="font-mono font-medium text-white" dir="ltr">
                            {selectedItem.isoType ?? localize('Warehouse Bulk', 'بضائع مستودع')}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-t border-slate-800 pt-2">
                          <dt className="text-slate-400">
                            {localize('Facility / Zone', 'المنشأة / المنطقة')}
                          </dt>
                          <dd className="text-end font-medium text-white">
                            {localize(selectedItem.warehouseNameEn, selectedItem.warehouseNameAr)}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-t border-slate-800 pt-2">
                          <dt className="text-slate-400">
                            {localize('General Status', 'الحالة العامة')}
                          </dt>
                          <dd className="inline-flex items-center gap-1.5 font-semibold text-white">
                            <span
                              className="inline-block h-2.5 w-2.5 shrink-0 rounded-xs"
                              style={{
                                backgroundColor:
                                  YARD_CLEARANCE_META[selectedItem.clearanceBucket].colorHex,
                              }}
                            />
                            <span>
                              {localize(
                                YARD_CLEARANCE_META[selectedItem.clearanceBucket].labelEn,
                                YARD_CLEARANCE_META[selectedItem.clearanceBucket].labelAr
                              )}
                            </span>
                          </dd>
                        </div>
                      </dl>

                      <button
                        type="button"
                        onClick={() => setSelectedItem(null)}
                        data-testid="yard-3d-close-inspection-btn"
                        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-[11px] font-semibold text-slate-200 transition-colors hover:border-[#c8ab6f] hover:text-white"
                      >
                        <Box className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{localize('Dismiss Selection', 'إلغاء التحديد')}</span>
                      </button>
                    </>
                  ) : (
                    <>

                  {/* Active Shipment Interior Cargo Metrics (Item Count + 3D Interior Load) */}
                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-md border border-slate-700/70 bg-slate-900/75 p-2.5 text-[11px]">
                    <div>
                      <div className="text-[10px] text-slate-400">
                        {localize('Item Count', 'عدد الوحدات / القطع')}
                      </div>
                      <div className="mt-0.5 font-mono font-semibold tabular-nums text-white" dir="ltr">
                        {selectedItem.isOwnerMasked ? (
                          <span className="inline-flex items-center gap-1 font-sans text-[#d6bc84]">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            <span>{localize('Restricted', 'مقيد')}</span>
                          </span>
                        ) : selectedItem.itemCount <= 0 || selectedItem.packageUnit === 'EMPTY' ? (
                          <span className="font-sans text-slate-300">
                            {localize('Empty (0 units)', 'فارغة (0 وحدة)')}
                          </span>
                        ) : (
                          `${selectedItem.itemCount.toLocaleString('en-US')} ${selectedItem.packageUnit}`
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">
                        {localize('3D Interior Load', 'نموذج البضاعة الداخلي')}
                      </div>
                      <div className="mt-0.5 font-medium leading-tight text-[#e5cfa0]">
                        {selectedItem.itemCount <= 0 || selectedItem.packageUnit === 'EMPTY'
                          ? localize('Empty Steel Floor', 'أرضية حاوية فارغة')
                          : localize(
                              INTERIOR_PROP_META[selectedItem.interiorPropType].labelEn,
                              INTERIOR_PROP_META[selectedItem.interiorPropType].labelAr
                            )}
                      </div>
                    </div>
                  </div>

                  <dl className="mt-3 space-y-2.5 text-[11px]">
                    {/* Exact Cargo Name & Category */}
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-slate-400">
                          {localize('Cargo Description', 'وصف البضاعة')}
                        </dt>
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-100">
                          <span
                            className="inline-block h-2.5 w-2.5 shrink-0 rounded-xs"
                            style={{
                              backgroundColor: CARGO_BUCKET_META[selectedItem.cargoBucket].colorHex,
                            }}
                          />
                          <span>
                            {localize(
                              CARGO_BUCKET_META[selectedItem.cargoBucket].labelEn,
                              CARGO_BUCKET_META[selectedItem.cargoBucket].labelAr
                            )}
                          </span>
                        </span>
                      </div>
                      <dd className="mt-1 text-xs font-medium leading-snug text-white">
                        {locale === 'ar' ? selectedItem.cargoNameAr : selectedItem.cargoNameEn}
                      </dd>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Package className="h-3 w-3 text-[#c8ab6f]" aria-hidden="true" />
                          <span className="font-mono tabular-nums text-slate-200" dir="ltr">
                            {formatSlotWeightMt(selectedItem.grossWeightKg)}
                          </span>
                        </span>
                        {selectedItem.isReefer && selectedItem.setTemperatureC !== undefined && (
                          <span className="inline-flex items-center gap-0.5 font-mono text-sky-400" dir="ltr">
                            <Thermometer className="h-3 w-3" aria-hidden="true" />
                            {selectedItem.setTemperatureC}°C
                          </span>
                        )}
                        {selectedItem.shipmentRef && !selectedItem.isOwnerMasked && (
                          <span className="font-mono text-slate-300" dir="ltr">
                            {selectedItem.shipmentRef}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Bill of Lading (B/L) */}
                    <div className="flex items-center justify-between gap-3 border-t border-slate-800 pt-2">
                      <dt className="text-slate-400">{localize('Bill of Lading (B/L)', 'بوليصة الشحن')}</dt>
                      <dd className="font-mono font-medium text-white" dir="ltr">
                        {selectedItem.billOfLadingNumber ? (
                          selectedItem.billOfLadingNumber
                        ) : (
                          <span className="inline-flex items-center gap-1 font-sans text-[#d6bc84]">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            <span>{localize('Restricted (RBAC)', 'مقيد (الصلاحيات)')}</span>
                          </span>
                        )}
                      </dd>
                    </div>

                    {/* Owner / Importer (RBAC Enforced) */}
                    <div className="flex items-start justify-between gap-3 border-t border-slate-800 pt-2">
                      <dt className="shrink-0 text-slate-400">
                        {localize('Owner / Importer', 'المالك / المستورد')}
                      </dt>
                      <dd className="text-end font-medium text-white">
                        {selectedItem.isOwnerMasked ? (
                          <span className="inline-flex items-center gap-1 text-[#d6bc84]">
                            <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>
                              {selectedItem.ownerMaskReason === 'other_organization'
                                ? localize('Masked (Other Organization)', 'محجوب (جهة مستوردة أخرى)')
                                : localize('Hidden (RBAC Policy)', 'محجوب (سياسة الصلاحيات)')}
                            </span>
                          </span>
                        ) : locale === 'ar' ? (
                          selectedItem.importerNameAr ?? selectedItem.importerNameEn
                        ) : (
                          selectedItem.importerNameEn ?? selectedItem.importerNameAr
                        )}
                      </dd>
                    </div>

                    {/* Arrival Date & Storage Duration */}
                    <div className="grid grid-cols-2 gap-2 border-t border-slate-800 pt-2">
                      <div>
                        <dt className="flex items-center gap-1 text-slate-400">
                          <Calendar className="h-3 w-3 text-[#c8ab6f]" aria-hidden="true" />
                          <span>{localize('Arrival Date', 'تاريخ الوصول')}</span>
                        </dt>
                        <dd className="mt-0.5 font-mono text-[11px] font-medium tabular-nums text-white" dir="ltr">
                          {formatArrivalDate(selectedItem.arrivalDateIso, locale)}
                        </dd>
                      </div>
                      <div>
                        <dt className="flex items-center gap-1 text-slate-400">
                          <Clock className="h-3 w-3 text-[#c8ab6f]" aria-hidden="true" />
                          <span>{localize('Storage Duration', 'مدة التخزين')}</span>
                        </dt>
                        <dd className="mt-0.5 font-medium tabular-nums text-white">
                          {formatStorageDuration(selectedItem.storageDays, localize)}
                        </dd>
                      </div>
                    </div>

                    {/* Warehouse / Zone + Customs Clearance Status */}
                    <div className="border-t border-slate-800 pt-2">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-slate-400">
                          {localize('Customs Status', 'حالة التخليص')}
                        </dt>
                        <dd className="inline-flex items-center gap-1.5 font-semibold text-white">
                          <span
                            className="inline-block h-2.5 w-2.5 shrink-0 rounded-xs"
                            style={{
                              backgroundColor:
                                YARD_CLEARANCE_META[selectedItem.clearanceBucket].colorHex,
                            }}
                          />
                          <span>
                            {localize(
                              YARD_CLEARANCE_META[selectedItem.clearanceBucket].labelEn,
                              YARD_CLEARANCE_META[selectedItem.clearanceBucket].labelAr
                            )}
                          </span>
                        </dd>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-300">
                        {localize(selectedItem.clearanceNoteEn, selectedItem.clearanceNoteAr)}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {localize('Facility:', 'المنشأة:')}{' '}
                        {localize(selectedItem.warehouseNameEn, selectedItem.warehouseNameAr)}
                      </p>
                    </div>
                  </dl>

                  <button
                    type="button"
                    onClick={() => setSelectedItem(null)}
                    data-testid="yard-3d-close-inspection-btn"
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-md border border-[#c8ab6f]/45 bg-[#102340] px-3 py-2 text-[11px] font-semibold text-[#ecd6a8] transition-colors hover:border-[#c8ab6f] hover:bg-[#173158] hover:text-white"
                  >
                    <Box className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {localize(
                        'Close Container & Return to Yard Stack',
                        'إغلاق الحاوية وإعادتها لصف الساحة'
                      )}
                    </span>
                  </button>
                    </>
                  )}
                </section>
              )}

              {/* Unified Collapsible Bottom Control Dock (Zero Viewport Occlusion, No backdrop-filter) */}
              <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => setIsControlsCollapsed((prev) => !prev)}
                  className="pointer-events-auto mb-1 inline-flex items-center gap-1.5 rounded-md border border-border bg-card/95 px-3 py-1 text-[11px] font-medium text-foreground shadow-md transition-colors hover:border-primary/50 hover:text-primary"
                >
                  {isControlsCollapsed ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{localize('Show Zone & Color Controls', 'إظهار أدوات المناطق والتلوين')}</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{localize('Hide Controls', 'إخفاء الأدوات')}</span>
                    </>
                  )}
                </button>

                {!isControlsCollapsed && (
                  <div className="pointer-events-auto w-full max-w-[980px] rounded-lg border border-border bg-card/95 p-3 shadow-2xl">
                    {/* Row 1: Terminal Zone Focus Tabs + Color Mode Switch */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      {/* Zone Filter Tabs */}
                      <div
                        role="tablist"
                        aria-label={localize('Port terminal camera zones', 'مناطق محطات الميناء')}
                        className="flex flex-wrap items-center gap-1 rounded-md border border-border bg-background p-1"
                      >
                        {primaryZoneTabs.map((tab) => {
                          const isActive = activeZoneKey === tab.key;
                          return (
                            <button
                              key={tab.key}
                              type="button"
                              role="tab"
                              aria-selected={isActive}
                              data-testid={`yard-zone-tab-${tab.key}`}
                              onClick={() => handleSelectZone(tab.key)}
                              className={cn(
                                'rounded px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0',
                                isActive
                                  ? 'bg-primary text-primary-foreground'
                                  : 'text-muted-foreground hover:text-foreground'
                              )}
                            >
                              {localize(tab.labelEn, tab.labelAr)}
                            </button>
                          );
                        })}
                      </div>

                      {/* Color-Coding Mode Toggle Switch */}
                      <div className="flex flex-wrap items-center gap-2">
                        <div
                          role="group"
                          aria-label={localize('Cargo color coding mode', 'نمط تلوين البضائع')}
                          className="flex items-center gap-1 rounded-md border border-border bg-background p-1 shrink-0"
                        >
                          <button
                            type="button"
                            onClick={() => setColorMode('category')}
                            data-testid="yard-color-mode-category"
                            className={cn(
                              'inline-flex items-center gap-1 rounded px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0',
                              colorMode === 'category'
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:text-foreground'
                            )}
                          >
                            <Eye className="h-3 w-3" aria-hidden="true" />
                            <span>{localize('Cargo Category', 'فئة البضاعة')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setColorMode('clearance')}
                            data-testid="yard-color-mode-clearance"
                            className={cn(
                              'inline-flex items-center gap-1 rounded px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0',
                              colorMode === 'clearance'
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:text-foreground'
                            )}
                          >
                            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                            <span>{localize('Clearance Status', 'حالة التخليص')}</span>
                          </button>
                        </div>

                        {/* Cutaway Shed Roof Toggle */}
                        <button
                          type="button"
                          onClick={() => setCutawayRoofs((prev) => !prev)}
                          aria-pressed={cutawayRoofs}
                          title={localize(
                            'Toggle semi-transparent warehouse roof to inspect indoor stacks',
                            'تبديل شفافية سقف المستودع لمعاينة البضائع الداخلية'
                          )}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0',
                            cutawayRoofs
                              ? 'border-primary bg-primary/15 text-primary'
                              : 'border-border bg-background text-muted-foreground hover:text-foreground'
                          )}
                        >
                          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{localize('Open Shed Roof', 'شفافية السقف')}</span>
                        </button>
                      </div>
                    </div>

                    {/* Row 2: Static Color Legend + Quick Warehouse Camera Jumps */}
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/80 pt-2 text-[11px]">
                      {/* Static Legend (Color Swatch + Explicit Text Label) */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
                        {colorMode === 'category'
                          ? (Object.keys(CARGO_BUCKET_META) as CargoVisualBucket[]).map((key) => {
                              const meta = CARGO_BUCKET_META[key];
                              return (
                                <span key={key} className="inline-flex items-center gap-1.5">
                                  <span
                                    className="inline-block h-2.5 w-2.5 shrink-0 rounded-xs"
                                    style={{ backgroundColor: meta.colorHex }}
                                  />
                                  <span className="text-foreground">
                                    {localize(meta.labelEn, meta.labelAr)}
                                  </span>
                                </span>
                              );
                            })
                          : (Object.keys(YARD_CLEARANCE_META) as YardClearanceStatusBucket[]).map(
                              (key) => {
                                const meta = YARD_CLEARANCE_META[key];
                                return (
                                  <span key={key} className="inline-flex items-center gap-1.5">
                                    <span
                                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-xs"
                                      style={{ backgroundColor: meta.colorHex }}
                                    />
                                    <span className="text-foreground">
                                      {localize(meta.labelEn, meta.labelAr)}
                                    </span>
                                  </span>
                                );
                              }
                            )}
                      </div>

                      {/* Warehouse Direct Focus Buttons */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-medium text-muted-foreground">
                          {localize('Focus Warehouse:', 'تركيز المستودع:')}
                        </span>
                        {warehouseQuickTargets.map((wh) => {
                          const isFocused = activeZoneKey === wh.key;
                          return (
                            <button
                              key={wh.key}
                              type="button"
                              onClick={() => handleSelectZone(wh.key)}
                              className={cn(
                                'rounded border px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0',
                                isFocused
                                  ? 'border-primary bg-primary/15 text-primary'
                                  : 'border-border bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground'
                              )}
                            >
                              {localize(wh.labelEn, wh.labelAr)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );

  return createPortal(drawerContent, document.body);
}
