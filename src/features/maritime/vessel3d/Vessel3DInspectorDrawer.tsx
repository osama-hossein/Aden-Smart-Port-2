import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Eye,
  Layers,
  Lock,
  PackageOpen,
  RotateCcw,
  Scan,
  ShieldCheck,
  Ship,
  SlidersHorizontal,
  Thermometer,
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
  manifestsService,
  portCallsService,
  shipmentsService,
  vesselsService,
  voyagesService,
} from '../../../services';
import {
  UserRole,
  type CargoItem,
  type ClearanceWorkflow,
  type Container,
  type Manifest,
  type PortCall,
  type Shipment,
  type Vessel,
  type Voyage,
} from '../../../types/database';
import { getVesselTypeLabel } from '../maritimeFormatters';
import {
  buildVessel3DModelData,
  CARGO_BUCKET_META,
  CLEARANCE_BUCKET_META,
  formatSlotWeightMt,
  isContainerVisibleForTierSlice,
  type CargoInteriorPropType,
  type CargoVisualBucket,
  type ClearanceVisualBucket,
  type Container3DItem,
  type ContainerColorMode,
} from './vessel3DLogic';
import { Vessel3DScene, type CameraPresetKey } from './Vessel3DScene';

export interface Vessel3DInspectorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  /** Either supply a preloaded Vessel object or a vesselId to fetch */
  vessel?: Vessel | null;
  vesselId?: string | null;
  /** Optional preloaded relational datasets (auto-loaded under RLS when omitted) */
  voyages?: Voyage[];
  portCalls?: PortCall[];
  manifests?: Manifest[];
  shipments?: Shipment[];
  containers?: Container[];
  cargoItems?: CargoItem[];
  clearanceWorkflows?: ClearanceWorkflow[];
  /** Force public-safe redaction (e.g. when launched from Public Portal or Public Preview) */
  isPublicSafe?: boolean;
}

function getInteriorPropLabel(
  propType: CargoInteriorPropType,
  localize: (en: string, ar: string) => string
): string {
  switch (propType) {
    case 'pallets':
      return localize('Cold-Chain Pallets', 'طبليات مبردة');
    case 'barrels':
      return localize('Chemical Drums', 'براميل كيميائية');
    case 'vehicles':
      return localize('Secured Vehicles', 'مركبات مؤمنة');
    case 'machinery_crates':
      return localize('Machinery Skids', 'معدات وآلات');
    case 'timber_crates':
      return localize('Reinforced Crates', 'صناديق شحن خشبية');
  }
}

export function Vessel3DInspectorDrawer({
  isOpen,
  onClose,
  vessel: propVessel,
  vesselId,
  voyages: propVoyages,
  portCalls: propPortCalls,
  manifests: propManifests,
  shipments: propShipments,
  containers: propContainers,
  cargoItems: propCargoItems,
  clearanceWorkflows: propClearances,
  isPublicSafe = false,
}: Vessel3DInspectorDrawerProps) {
  const { localize, locale, isRtl } = useLocale();
  const { theme } = useTheme();
  const { role, user, hasCap } = useAuth();
  const isDark = theme === 'dark';

  // Local loaded state (only used when relational datasets are not passed in)
  const [loadedVessel, setLoadedVessel] = useState<Vessel | null>(propVessel ?? null);
  const [loadedVoyages, setLoadedVoyages] = useState<Voyage[]>(propVoyages ?? []);
  const [loadedPortCalls, setLoadedPortCalls] = useState<PortCall[]>(propPortCalls ?? []);
  const [loadedManifests, setLoadedManifests] = useState<Manifest[]>(propManifests ?? []);
  const [loadedShipments, setLoadedShipments] = useState<Shipment[]>(propShipments ?? []);
  const [loadedContainers, setLoadedContainers] = useState<Container[]>(propContainers ?? []);
  const [loadedCargoItems, setLoadedCargoItems] = useState<CargoItem[]>(propCargoItems ?? []);
  const [loadedClearances, setLoadedClearances] = useState<ClearanceWorkflow[]>(propClearances ?? []);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Interactive 3D inspector states
  const [xRayHull, setXRayHull] = useState(false);
  const [colorMode, setColorMode] = useState<ContainerColorMode>('category');
  const [selectedTierCap, setSelectedTierCap] = useState(5); // 0..5 (5 = all tiers up to top deck)
  const [isolateSingleTier, setIsolateSingleTier] = useState(false);
  const [selectedContainer, setSelectedContainer] = useState<Container3DItem | null>(null);
  const [isControlsCollapsed, setIsControlsCollapsed] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<{ key: CameraPresetKey; seq: number }>({
    key: 'overview',
    seq: 0,
  });

  const session: RlsSessionContext = useMemo(
    () => ({
      role,
      userId: user.uid,
      organizationId: user.organizationId,
    }),
    [role, user.uid, user.organizationId]
  );

  const effectivePublicMasked = isPublicSafe || role === UserRole.PUBLIC_VISITOR;
  const viewerOrgId =
    role === UserRole.TRADER_IMPORTER ? user.organizationId : undefined;

  const targetVesselId = propVessel?.id ?? vesselId ?? null;

  // Hydrate missing vessel & manifest data lazily ONLY when drawer opens
  const hydrateData = useCallback(async () => {
    if (!isOpen || !targetVesselId) return;

    const hasAllPreloaded =
      Boolean(propVessel) &&
      propManifests !== undefined &&
      propShipments !== undefined &&
      propContainers !== undefined &&
      propCargoItems !== undefined &&
      propClearances !== undefined;

    if (hasAllPreloaded) {
      setLoadedVessel(propVessel ?? null);
      setLoadedVoyages(propVoyages ?? []);
      setLoadedPortCalls(propPortCalls ?? []);
      setLoadedManifests(propManifests ?? []);
      setLoadedShipments(propShipments ?? []);
      setLoadedContainers(propContainers ?? []);
      setLoadedCargoItems(propCargoItems ?? []);
      setLoadedClearances(propClearances ?? []);
      setIsLoadingData(false);
      setLoadError(null);
      return;
    }

    setIsLoadingData(true);
    setLoadError(null);
    try {
      const canReadManifests = !isPublicSafe && hasCap('canViewManifests');
      const canReadShipments = !isPublicSafe && hasCap('canViewShipments');
      const canReadContainers = !isPublicSafe && hasCap('canViewContainers');
      const canReadCargoItems = !isPublicSafe && hasCap('canViewCargoItems');
      const canReadClearance = !isPublicSafe && hasCap('canViewClearance');

      const [
        vsl,
        voyRes,
        pcRes,
        mnfRes,
        shpRes,
        cntRes,
        crgRes,
        clrRes,
      ] = await Promise.all([
        propVessel ? Promise.resolve(propVessel) : vesselsService.getById(targetVesselId, session),
        propVoyages !== undefined
          ? Promise.resolve({ items: propVoyages })
          : voyagesService.list({ session, pageSize: 100 }),
        propPortCalls !== undefined
          ? Promise.resolve({ items: propPortCalls })
          : portCallsService.list({ session, pageSize: 100 }),
        propManifests !== undefined
          ? Promise.resolve({ items: propManifests })
          : canReadManifests
            ? manifestsService.list({ session, pageSize: 100 })
            : Promise.resolve({ items: [] as Manifest[] }),
        propShipments !== undefined
          ? Promise.resolve({ items: propShipments })
          : canReadShipments
            ? shipmentsService.list({ session, pageSize: 200 })
            : Promise.resolve({ items: [] as Shipment[] }),
        propContainers !== undefined
          ? Promise.resolve({ items: propContainers })
          : canReadContainers
            ? containersService.list({ session, pageSize: 250 })
            : Promise.resolve({ items: [] as Container[] }),
        propCargoItems !== undefined
          ? Promise.resolve({ items: propCargoItems })
          : canReadCargoItems
            ? cargoItemsService.list({ session, pageSize: 250 })
            : Promise.resolve({ items: [] as CargoItem[] }),
        propClearances !== undefined
          ? Promise.resolve({ items: propClearances })
          : canReadClearance
            ? clearanceWorkflowsService.list({ session, pageSize: 100 })
            : Promise.resolve({ items: [] as ClearanceWorkflow[] }),
      ]);

      setLoadedVessel(vsl);
      setLoadedVoyages(voyRes.items);
      setLoadedPortCalls(pcRes.items);
      setLoadedManifests(mnfRes.items);
      setLoadedShipments(shpRes.items);
      setLoadedContainers(cntRes.items);
      setLoadedCargoItems(crgRes.items);
      setLoadedClearances(clrRes.items);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : localize('Unable to load 3D vessel manifest data.', 'تعذر تحميل بيانات السفينة ثلاثية الأبعاد.')
      );
    } finally {
      setIsLoadingData(false);
    }
  }, [
    isOpen,
    targetVesselId,
    propVessel,
    propVoyages,
    propPortCalls,
    propManifests,
    propShipments,
    propContainers,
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

  // Reset interactive state cleanly whenever drawer closes or vessel changes
  useEffect(() => {
    if (!isOpen) {
      setSelectedContainer(null);
      setXRayHull(false);
      setSelectedTierCap(5);
      setIsolateSingleTier(false);
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    setSelectedContainer(null);
  }, [targetVesselId]);

  const model3D = useMemo(() => {
    if (!isOpen || !loadedVessel) return null;
    return buildVessel3DModelData({
      vessel: loadedVessel,
      voyages: loadedVoyages,
      portCalls: loadedPortCalls,
      manifests: loadedManifests,
      shipments: loadedShipments,
      containers: loadedContainers,
      cargoItems: loadedCargoItems,
      clearanceWorkflows: loadedClearances,
      isPublicMasked: effectivePublicMasked,
      viewerOrgId,
      viewerRole: role,
    });
  }, [
    isOpen,
    loadedVessel,
    loadedVoyages,
    loadedPortCalls,
    loadedManifests,
    loadedShipments,
    loadedContainers,
    loadedCargoItems,
    loadedClearances,
    effectivePublicMasked,
    viewerOrgId,
    role,
  ]);

  const roleAllowsInterior = !effectivePublicMasked && hasCap('canInspectCargoInterior');
  const canInspectSelectedInterior = useMemo(() => {
    if (!selectedContainer) return false;
    return canInspectCargoInterior(role, {
      isPublicSafe: effectivePublicMasked,
      isOwnerMasked: selectedContainer.isCommercialRedacted,
      viewerOrgId,
      itemConsigneeOrgId: selectedContainer.consigneeOrgId,
    });
  }, [selectedContainer, role, effectivePublicMasked, viewerOrgId]);
  const canViewCustomsNotes = hasCap('canViewCustomsNotes') && !effectivePublicMasked;

  const visibleCount = useMemo(() => {
    if (!model3D) return 0;
    return model3D.containers.filter((c) =>
      isContainerVisibleForTierSlice(c.tierIndex, selectedTierCap, isolateSingleTier)
    ).length;
  }, [model3D, selectedTierCap, isolateSingleTier]);

  const activeTierDescriptor = model3D?.tiers[selectedTierCap];

  const handleSelectContainer = useCallback((container: Container3DItem | null) => {
    setSelectedContainer(container);
  }, []);

  const triggerCameraPreset = (key: CameraPresetKey) => {
    setSelectedContainer(null);
    setCameraPreset((prev) => ({ key, seq: prev.seq + 1 }));
  };

  // Strict mount guard: return null when closed so WebGL canvas unmounts & disposes
  if (!isOpen) return null;

  const vesselDisplayName = loadedVessel
    ? locale === 'ar'
      ? (loadedVessel.nameAr ?? loadedVessel.name)
      : loadedVessel.name
    : localize('3D Cargo Visualizer', 'عارض الشحنة ثلاثي الأبعاد');

  const drawerContent = (
    <div
      className="fixed inset-0 z-[1100] flex"
      dir={isRtl ? 'rtl' : 'ltr'}
      role="dialog"
      aria-modal="true"
      aria-label={localize('3D Vessel & Container Cargo Visualizer', 'عارض السفينة والحاويات ثلاثي الأبعاد')}
      data-testid="vessel-3d-inspector-drawer"
    >
      {/* Dimmed Backdrop (no backdrop-blur over WebGL) */}
      <div
        className="fixed inset-0 bg-black/65 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-Over Responsive Panel (~75% width on desktop, 100% on mobile, RTL/LTR anchored to end) */}
      <aside
        className={cn(
          'relative ms-auto flex h-full w-full flex-col bg-background text-foreground shadow-2xl',
          'lg:w-[75vw] lg:max-w-[1440px]',
          isRtl ? 'border-e border-border' : 'border-s border-border'
        )}
      >
        {/* Top Drawer Header */}
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-border bg-card px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Box className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <h2 className="truncate text-sm font-semibold tracking-tight text-foreground sm:text-base">
                {vesselDisplayName}
              </h2>
            </div>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {loadedVessel ? (
                <>
                  <span className="font-mono text-foreground" dir="ltr">
                    IMO {loadedVessel.imoNumber}
                  </span>
                  {' · '}
                  {getVesselTypeLabel(loadedVessel.type, localize)}
                  {' · '}
                  <span className="font-mono tabular-nums text-foreground" dir="ltr">
                    {visibleCount} / {model3D?.containers.length ?? 0}
                  </span>{' '}
                  {localize('containers in view', 'حاوية معروضة')}
                  {effectivePublicMasked && (
                    <>
                      {' · '}
                      <span className="text-primary">
                        {localize('Commercial data masked', 'البيانات التجارية محجوبة')}
                      </span>
                    </>
                  )}
                </>
              ) : (
                localize('Loading vessel manifest...', 'جاري تحميل بيانات السفينة...')
              )}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => triggerCameraPreset('overview')}
              className="hidden items-center gap-1.5 rounded-md border border-border bg-background px-3 py-2 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary sm:inline-flex whitespace-nowrap shrink-0"
              title={localize('Reset 3D Camera', 'إعادة ضبط الكاميرا')}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{localize('Reset View', 'إعادة العرض')}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={localize('Close 3D Cargo Visualizer', 'إغلاق العارض ثلاثي الأبعاد')}
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Main 3D Viewport Area (100% Unobstructed Center) */}
        <div className="relative flex-1 overflow-hidden bg-[#070f1d]">
          {isLoadingData || !model3D ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
              {loadError ? (
                <>
                  <Ship className="h-8 w-8 text-status-critical" aria-hidden="true" />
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
                      'Initializing 3D Vessel Hull & Bay-Row-Tier Manifest...',
                      'جاري تجهيز مجسم السفينة وتوزيع الحاويات ثلاثي الأبعاد...'
                    )}
                  </p>
                </>
              )}
            </div>
          ) : (
            <>
              {/* WebGL Canvas mounts strictly inside open drawer */}
              <Vessel3DScene
                model={model3D}
                xRayHull={xRayHull}
                colorMode={colorMode}
                selectedTierCap={selectedTierCap}
                isolateSingleTier={isolateSingleTier}
                selectedContainerId={selectedContainer?.id ?? null}
                canInspectSelectedInterior={canInspectSelectedInterior}
                onSelectContainer={handleSelectContainer}
                cameraPreset={cameraPreset}
                isDark={isDark}
              />

              {/* Subtle Top-Start Interaction Hint (when no container is inspected) */}
              {!selectedContainer && (
                <div className="pointer-events-none absolute start-3 top-3 z-10 rounded-md border border-border/80 bg-card/90 px-3 py-1.5 text-[11px] text-muted-foreground shadow-sm">
                  {roleAllowsInterior
                    ? localize(
                        'Click any container to open & inspect interior cargo · Drag to orbit · Scroll to zoom',
                        'انقر على أي حاوية لفتحها ومعاينة محتواها · اسحب للتدوير · مرر للتكبير'
                      )
                    : localize(
                        'Exterior-only 3D stowage view (RBAC) · Click a container for exterior metadata · Interior sealed',
                        'عرض خارجي للرص ثلاثي الأبعاد (حسب الصلاحيات) · انقر للبيانات الخارجية فقط · المحتوى مغلق'
                      )}
                </div>
              )}

              {/* Compact Container Inspection HUD Card (Open vs Sealed Restricted) */}
              {selectedContainer && (
                <section
                  data-testid="container-3d-hud-card"
                  aria-label={localize('Container Cargo Inspection Details', 'تفاصيل فحص الحاوية')}
                  className="absolute start-3 top-3 z-20 w-[330px] max-w-[calc(100%-24px)] rounded-lg border border-border bg-card/95 p-4 text-xs shadow-2xl"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-border pb-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-primary">
                        {canInspectSelectedInterior ? (
                          <PackageOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-status-warning" aria-hidden="true" />
                        )}
                        <span>
                          {canInspectSelectedInterior
                            ? localize('Open Container Inspection', 'وضع فحص الحاوية المفتوحة')
                            : localize('Sealed Container · Exterior Only', 'حاوية مغلقة · بيانات خارجية فقط')}
                        </span>
                      </div>
                      <h3
                        dir="ltr"
                        className="mt-1 font-mono text-sm font-bold tracking-tight text-foreground"
                      >
                        {selectedContainer.containerNumber}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        <span className="font-mono text-foreground" dir="ltr">
                          {selectedContainer.coordinateCode}
                        </span>
                        {' · '}
                        <span className="font-mono" dir="ltr">
                          {selectedContainer.isoType}
                        </span>
                        {' · '}
                        {selectedContainer.level === 'hold'
                          ? localize('Under-Deck Hold', 'داخل العنبر')
                          : localize('On-Deck Stack', 'فوق السطح')}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedContainer(null)}
                      aria-label={localize('Close container inspection', 'إغلاق فحص الحاوية')}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {!canInspectSelectedInterior ? (
                    <>
                      <div
                        data-testid="vessel-3d-access-restricted"
                        className="mt-3 rounded-md border border-status-warning/40 bg-status-warning/10 p-3 text-[11px] text-foreground"
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-status-warning">
                          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {localize(
                              'Access Restricted: Insufficient Role Permissions',
                              'الوصول مقيد: صلاحيات الدور غير كافية'
                            )}
                          </span>
                        </div>
                        <p className="mt-1 leading-relaxed text-muted-foreground">
                          {role === UserRole.TRADER_IMPORTER
                            ? localize(
                                'This container belongs to another merchant. Interior 3D inspection and Bills of Lading are restricted to your own organization.',
                                'هذه الحاوية تابعة لتاجر آخر. الفحص الداخلي ثلاثي الأبعاد وبوالص الشحن محصورة بمؤسستك فقط.'
                              )
                            : localize(
                                'Container remains sealed. Your active role is permitted to view exterior stowage metadata only.',
                                'تبقى الحاوية مغلقة. دورك الحالي مخول لعرض بيانات الرص الخارجية غير الحساسة فقط.'
                              )}
                        </p>
                      </div>

                      <dl className="mt-3 space-y-2 text-[11px]">
                        <div className="flex items-center justify-between gap-3">
                          <dt className="text-muted-foreground">{localize('Container ID', 'رقم الحاوية')}</dt>
                          <dd className="font-mono font-semibold text-foreground" dir="ltr">
                            {selectedContainer.containerNumber}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-t border-border/70 pt-2">
                          <dt className="text-muted-foreground">{localize('ISO Size / Type', 'المقاس والنوع')}</dt>
                          <dd className="font-mono font-medium text-foreground" dir="ltr">
                            {selectedContainer.isoType}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-t border-border/70 pt-2">
                          <dt className="text-muted-foreground">{localize('Stowage Slot', 'موقع الرص')}</dt>
                          <dd className="font-mono font-medium text-foreground" dir="ltr">
                            {selectedContainer.coordinateCode}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-t border-border/70 pt-2">
                          <dt className="text-muted-foreground">{localize('General Status', 'الحالة العامة')}</dt>
                          <dd className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                            <span
                              className="inline-block h-2.5 w-2.5 shrink-0 rounded-xs"
                              style={{
                                backgroundColor:
                                  CLEARANCE_BUCKET_META[selectedContainer.clearanceBucket].colorHex,
                              }}
                            />
                            <span>
                              {localize(
                                CLEARANCE_BUCKET_META[selectedContainer.clearanceBucket].labelEn,
                                CLEARANCE_BUCKET_META[selectedContainer.clearanceBucket].labelAr
                              )}
                            </span>
                          </dd>
                        </div>
                      </dl>

                      <button
                        type="button"
                        onClick={() => setSelectedContainer(null)}
                        className="mt-3 w-full rounded-md border border-border bg-background px-3 py-2 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary"
                      >
                        {localize('Dismiss Selection', 'إلغاء التحديد')}
                      </button>
                    </>
                  ) : (
                    <>

                  <dl className="mt-3 space-y-2 text-[11px]">
                    {/* Bill of Lading */}
                    <div className="flex items-start justify-between gap-3">
                      <dt className="shrink-0 text-muted-foreground">
                        {localize('Bill of Lading', 'بوليصة الشحن')}
                      </dt>
                      <dd className="text-end font-mono font-medium text-foreground" dir="ltr">
                        {selectedContainer.billOfLadingNumber ? (
                          selectedContainer.billOfLadingNumber
                        ) : (
                          <span className="inline-flex items-center gap-1 font-sans text-muted-foreground">
                            <Lock className="h-3 w-3 text-primary" aria-hidden="true" />
                            <span>{localize('Restricted', 'مقيد')}</span>
                          </span>
                        )}
                      </dd>
                    </div>

                    {/* Cargo Description & Category */}
                    <div className="border-t border-border/70 pt-2">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-muted-foreground">
                          {localize('Cargo Description', 'وصف البضاعة')}
                        </dt>
                        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                          <span
                            className="inline-block h-2.5 w-2.5 shrink-0 rounded-xs"
                            style={{
                              backgroundColor:
                                CARGO_BUCKET_META[selectedContainer.cargoBucket].colorHex,
                            }}
                          />
                          <span>
                            {localize(
                              CARGO_BUCKET_META[selectedContainer.cargoBucket].labelEn,
                              CARGO_BUCKET_META[selectedContainer.cargoBucket].labelAr
                            )}
                          </span>
                        </span>
                      </div>
                      <dd className="mt-1 text-xs font-medium leading-snug text-foreground">
                        {locale === 'ar'
                          ? selectedContainer.cargoDescriptionAr
                          : selectedContainer.cargoDescriptionEn}
                      </dd>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {localize('Interior Load:', 'محتوى المعاينة:')}{' '}
                        <span className="text-foreground">
                          {getInteriorPropLabel(selectedContainer.interiorPropType, localize)}
                        </span>
                        {selectedContainer.isReefer && selectedContainer.setTemperatureC !== undefined && (
                          <>
                            {' · '}
                            <span className="inline-flex items-center gap-0.5 font-mono text-status-info" dir="ltr">
                              <Thermometer className="h-3 w-3" aria-hidden="true" />
                              {selectedContainer.setTemperatureC}°C
                            </span>
                          </>
                        )}
                      </p>
                    </div>

                    {/* Weight */}
                    <div className="flex items-center justify-between gap-3 border-t border-border/70 pt-2">
                      <dt className="text-muted-foreground">{localize('Gross Weight', 'الوزن الإجمالي')}</dt>
                      <dd className="font-mono font-medium tabular-nums text-foreground" dir="ltr">
                        {formatSlotWeightMt(selectedContainer.grossWeightKg)}
                      </dd>
                    </div>

                    {/* Importer (RBAC Enforced) */}
                    <div className="flex items-start justify-between gap-3 border-t border-border/70 pt-2">
                      <dt className="shrink-0 text-muted-foreground">
                        {localize('Importer', 'المستورد')}
                      </dt>
                      <dd className="text-end font-medium text-foreground">
                        {selectedContainer.isCommercialRedacted ? (
                          <span className="inline-flex items-center gap-1 text-primary">
                            <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>
                              {localize('Hidden (RBAC Policy)', 'محجوب (سياسة الصلاحيات)')}
                            </span>
                          </span>
                        ) : (
                          locale === 'ar'
                            ? (selectedContainer.importerNameAr ??
                              selectedContainer.consigneeNameAr ??
                              localize('Aden Regional Trade Consignee', 'مستورد تجاري معتمد بعدن'))
                            : (selectedContainer.importerNameEn ??
                              selectedContainer.consigneeNameEn ??
                              'Aden Regional Trade Consignee')
                        )}
                      </dd>
                    </div>

                    {/* Clearance Status */}
                    <div className="border-t border-border/70 pt-2">
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground">
                          {localize('Clearance Status', 'حالة التخليص')}
                        </dt>
                        <dd className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                          <span
                            className="inline-block h-2.5 w-2.5 shrink-0 rounded-xs"
                            style={{
                              backgroundColor:
                                CLEARANCE_BUCKET_META[selectedContainer.clearanceBucket].colorHex,
                            }}
                          />
                          <span>
                            {localize(
                              CLEARANCE_BUCKET_META[selectedContainer.clearanceBucket].labelEn,
                              CLEARANCE_BUCKET_META[selectedContainer.clearanceBucket].labelAr
                            )}
                          </span>
                        </dd>
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {localize(
                          selectedContainer.clearanceStepLabelEn,
                          selectedContainer.clearanceStepLabelAr
                        )}
                      </p>
                      {canViewCustomsNotes && selectedContainer.holdReasonEn && (
                        <p className="mt-1 text-[11px] text-status-critical">
                          {localize(
                            selectedContainer.holdReasonEn,
                            selectedContainer.holdReasonAr ?? selectedContainer.holdReasonEn
                          )}
                        </p>
                      )}
                    </div>
                  </dl>

                  <button
                    type="button"
                    onClick={() => setSelectedContainer(null)}
                    className="mt-3 w-full rounded-md border border-border bg-background px-3 py-2 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary"
                  >
                    {localize('Return Container to Stack', 'إعادة الحاوية إلى موقعها')}
                  </button>
                    </>
                  )}
                </section>
              )}

              {/* Unified Collapsible Bottom Control Dock (Zero Viewport Occlusion, No backdrop-filter) */}
              <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex flex-col items-center">
                {/* Collapse / Expand Dock Handle */}
                <button
                  type="button"
                  onClick={() => setIsControlsCollapsed((prev) => !prev)}
                  className="pointer-events-auto mb-1 inline-flex items-center gap-1.5 rounded-md border border-border bg-card/95 px-3 py-1 text-[11px] font-medium text-foreground shadow-md transition-colors hover:border-primary/50 hover:text-primary"
                >
                  {isControlsCollapsed ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{localize('Show 3D Controls', 'إظهار أدوات التحكم')}</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{localize('Hide Controls', 'إخفاء الأدوات')}</span>
                    </>
                  )}
                </button>

                {!isControlsCollapsed && (
                  <div className="pointer-events-auto w-full max-w-[900px] rounded-lg border border-border bg-card/95 p-3 shadow-2xl">
                    {/* Primary Controls Row */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      {/* 1. X-Ray Hull Toggle */}
                      <button
                        type="button"
                        onClick={() => setXRayHull((prev) => !prev)}
                        aria-pressed={xRayHull}
                        data-testid="toggle-xray-hull"
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0',
                          xRayHull
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background text-foreground hover:border-primary/50 hover:text-primary'
                        )}
                      >
                        <Scan className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{localize('X-Ray Hull', 'رؤية الهيكل الشفافة')}</span>
                      </button>

                      {/* 2. Tier Slicer Slider + Single-Layer Isolate Toggle */}
                      <div className="flex min-w-[230px] flex-1 items-center gap-2.5 rounded-md border border-border bg-background px-3 py-1.5">
                        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-medium text-foreground">
                              {localize('Tier Slicer', 'شرائح الطبقات')}
                            </span>
                            <span className="truncate font-mono text-[11px] tabular-nums text-primary" dir="ltr">
                              {activeTierDescriptor
                                ? localize(activeTierDescriptor.labelEn, activeTierDescriptor.labelAr)
                                : `Tier ${selectedTierCap + 1}`}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={5}
                            step={1}
                            value={selectedTierCap}
                            onChange={(e) => setSelectedTierCap(Number(e.target.value))}
                            aria-label={localize('Vertical container tier slicer', 'شريط عزل طبقات الحاويات العمودية')}
                            data-testid="tier-slicer-slider"
                            className="mt-1 h-1.5 w-full cursor-pointer accent-primary"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsolateSingleTier((prev) => !prev)}
                          aria-pressed={isolateSingleTier}
                          title={localize(
                            'Isolate only the selected vertical tier layer',
                            'عزل الطبقة المحددة فقط'
                          )}
                          className={cn(
                            'inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0',
                            isolateSingleTier
                              ? 'border-primary bg-primary/15 text-primary'
                              : 'border-border bg-card text-muted-foreground hover:text-foreground'
                          )}
                        >
                          <Layers className="h-3 w-3" aria-hidden="true" />
                          <span>{localize('Only', 'فقط')}</span>
                        </button>
                      </div>

                      {/* 3. Color Mode Switch (Cargo Category vs Customs Clearance Status) */}
                      <div
                        role="group"
                        aria-label={localize('Container color coding mode', 'نمط تلوين الحاويات')}
                        className="flex items-center gap-1 rounded-md border border-border bg-background p-1 shrink-0"
                      >
                        <button
                          type="button"
                          onClick={() => setColorMode('category')}
                          data-testid="color-mode-category"
                          className={cn(
                            'inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0',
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
                          data-testid="color-mode-clearance"
                          className={cn(
                            'inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0',
                            colorMode === 'clearance'
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          <span>{localize('Clearance Status', 'حالة التخليص')}</span>
                        </button>
                      </div>
                    </div>

                    {/* Bottom Row: Static Color Legend + Quick Camera Angles */}
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/80 pt-2 text-[11px]">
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
                          : (Object.keys(CLEARANCE_BUCKET_META) as ClearanceVisualBucket[]).map(
                              (key) => {
                                const meta = CLEARANCE_BUCKET_META[key];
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

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => triggerCameraPreset('overview')}
                          className="rounded border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:border-primary/50 hover:text-foreground whitespace-nowrap shrink-0"
                        >
                          {localize('3/4 View', 'منظور شامل')}
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerCameraPreset('bow')}
                          className="rounded border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:border-primary/50 hover:text-foreground whitespace-nowrap shrink-0"
                        >
                          {localize('Bow', 'المقدمة')}
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerCameraPreset('top')}
                          className="rounded border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:border-primary/50 hover:text-foreground whitespace-nowrap shrink-0"
                        >
                          {localize('Top Plan', 'مسقط علوي')}
                        </button>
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
