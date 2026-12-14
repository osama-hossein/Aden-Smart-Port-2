import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Anchor,
  CheckCircle2,
  Clock,
  Container as ContainerIcon,
  Eye,
  EyeOff,
  Lock,
  MapPin,
  Package,
  Search,
  ShieldAlert,
  Ship,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { getRoleDefinition } from '../../lib/rbac/permissions';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import {
  berthsService,
  cargoItemsService,
  clearanceWorkflowsService,
  containersService,
  manifestsService,
  portCallsService,
  publicTrackingService,
  shipmentsService,
  terminalsService,
  vesselsService,
  voyagesService,
} from '../../services';
import {
  UserRole,
  type Berth,
  type CargoItem,
  type ClearanceWorkflow,
  type Container,
  type Manifest,
  type PortCall,
  type PublicTrackingRecord,
  type Shipment,
  type ShipmentTimelineStep,
  type Terminal,
  type Vessel,
  type Voyage,
} from '../../types/database';
import { formatAstDateTime } from '../maritime/maritimeFormatters';
import {
  formatCurrencyUsd,
  getContainerStatusMeta,
  getShipmentStatusMeta,
} from './cargoFormatters';
import {
  resolveTrackingLookup,
  sanitizeTrackingResultForPublic,
} from './cargoLogic';
import { MaritimeMap } from './MaritimeMap';

export function TrackingPage() {
  const { localize, locale } = useLocale();
  const { role, user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const roleDef = getRoleDefinition(role);
  const isPublicVisitor = role === UserRole.PUBLIC_VISITOR;
  const isPortalForcedPublic = searchParams.get('public') === '1';

  const [publicPreviewToggle, setPublicPreviewToggle] = useState(false);
  const isPublicSafe = isPublicVisitor || isPortalForcedPublic || publicPreviewToggle;

  const initialQuery =
    searchParams.get('search') ?? searchParams.get('q') ?? 'BL-MSK-ADN-260881';
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);

  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);
  const [manifests, setManifests] = useState<Manifest[]>([]);
  const [cargoItems, setCargoItems] = useState<CargoItem[]>([]);
  const [portCalls, setPortCalls] = useState<PortCall[]>([]);
  const [voyages, setVoyages] = useState<Voyage[]>([]);
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [terminals, setTerminals] = useState<Terminal[]>([]);
  const [berths, setBerths] = useState<Berth[]>([]);
  const [clearanceWorkflows, setClearanceWorkflows] = useState<ClearanceWorkflow[]>([]);
  const [publicTracking, setPublicTracking] = useState<PublicTrackingRecord[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedVesselOverrideId, setSelectedVesselOverrideId] = useState<string | undefined>();

  const session: RlsSessionContext = useMemo(
    () => ({
      role,
      userId: user.uid,
      organizationId: user.organizationId,
    }),
    [role, user.uid, user.organizationId]
  );

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [
        vslRes,
        voyRes,
        pcRes,
        termRes,
        brtRes,
        pubRes,
        shpRes,
        cntRes,
        crgRes,
        clrRes,
        mnfRes,
      ] = await Promise.all([
        vesselsService.list({ session, pageSize: 100 }),
        voyagesService.list({ session, pageSize: 100 }),
        portCallsService.list({ session, pageSize: 100 }),
        terminalsService.list({ session, pageSize: 50 }),
        berthsService.list({ session, pageSize: 50 }),
        publicTrackingService.list({ session, pageSize: 100 }),
        isPublicVisitor
          ? Promise.resolve({ items: [] as Shipment[] })
          : shipmentsService.list({ session, pageSize: 200 }),
        isPublicVisitor
          ? Promise.resolve({ items: [] as Container[] })
          : containersService.list({ session, pageSize: 250 }),
        isPublicVisitor
          ? Promise.resolve({ items: [] as CargoItem[] })
          : cargoItemsService.list({ session, pageSize: 250 }),
        isPublicVisitor
          ? Promise.resolve({ items: [] as ClearanceWorkflow[] })
          : clearanceWorkflowsService.list({ session, pageSize: 100 }),
        roleDef.isInternalStaff
          ? manifestsService.list({ session, pageSize: 100 })
          : Promise.resolve({ items: [] as Manifest[] }),
      ]);

      setVessels(vslRes.items);
      setVoyages(voyRes.items);
      setPortCalls(pcRes.items);
      setTerminals(termRes.items);
      setBerths(brtRes.items);
      setPublicTracking(pubRes.items);
      setShipments(shpRes.items);
      setContainers(cntRes.items);
      setCargoItems(crgRes.items);
      setClearanceWorkflows(clrRes.items);
      setManifests(mnfRes.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load tracking telemetry.', 'تعذر تحميل بيانات التتبع.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [session, isPublicVisitor, roleDef.isInternalStaff, localize]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Keep search input & map focus aligned when URL ?q= or ?vesselId= changes externally
  useEffect(() => {
    const urlVesselId = searchParams.get('vesselId');
    if (urlVesselId) {
      setSelectedVesselOverrideId(urlVesselId);
    }
    const urlQ = searchParams.get('search') ?? searchParams.get('q');
    if (urlQ) {
      setSearchInput(urlQ);
      setActiveQuery(urlQ);
      if (!urlVesselId) {
        setSelectedVesselOverrideId(undefined);
      }
    } else if (isPublicVisitor && activeQuery === 'BL-MSK-ADN-260881') {
      // Default Public Visitor to an approved public code so the page opens with a live match
      setSearchInput('BL-MSK-ADN-260884');
      setActiveQuery('BL-MSK-ADN-260884');
    }
  }, [searchParams, isPublicVisitor, activeQuery]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = searchInput.trim();
    if (!cleaned) return;
    setActiveQuery(cleaned);
    setSelectedVesselOverrideId(undefined);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('q', cleaned);
    setSearchParams(nextParams, { replace: true });
  };

  const applySampleQuery = (code: string) => {
    setSearchInput(code);
    setActiveQuery(code);
    setSelectedVesselOverrideId(undefined);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('q', code);
    setSearchParams(nextParams, { replace: true });
  };

  const lookupResult = useMemo(() => {
    if (!activeQuery.trim()) return null;
    return resolveTrackingLookup(
      activeQuery,
      {
        shipments,
        containers,
        manifests,
        cargoItems,
        portCalls,
        voyages,
        vessels,
        terminals,
        berths,
        clearanceWorkflows,
        publicTracking,
      },
      { isPublicSafe }
    );
  }, [
    activeQuery,
    shipments,
    containers,
    manifests,
    cargoItems,
    portCalls,
    voyages,
    vessels,
    terminals,
    berths,
    clearanceWorkflows,
    publicTracking,
    isPublicSafe,
  ]);

  const publicSummary = useMemo(
    () => (lookupResult ? sanitizeTrackingResultForPublic(lookupResult) : null),
    [lookupResult]
  );

  const timelineSteps: ShipmentTimelineStep[] = useMemo(() => {
    if (isPublicSafe && publicSummary) return publicSummary.timeline;
    return lookupResult?.timeline ?? [];
  }, [isPublicSafe, publicSummary, lookupResult]);

  const quickSamples = useMemo(() => {
    if (isPublicSafe) {
      return publicTracking
        .filter((p) => p.publicTrackingApproved)
        .slice(0, 4)
        .map((p) => p.trackingCode);
    }
    const list: string[] = [];
    if (shipments[0]?.billOfLadingNumber) list.push(shipments[0].billOfLadingNumber);
    if (shipments[0]?.shipmentRef) list.push(shipments[0].shipmentRef);
    if (containers[0]?.containerNumber) list.push(containers[0].containerNumber);
    if (shipments[2]?.billOfLadingNumber) list.push(shipments[2].billOfLadingNumber);
    return list.length > 0
      ? list
      : ['BL-MSK-ADN-260881', 'SHP-ADN-2601', 'MSCU4829104', 'BL-MSK-ADN-260884'];
  }, [isPublicSafe, publicTracking, shipments, containers]);

  const mapVesselId =
    selectedVesselOverrideId ??
    lookupResult?.vessel?.id ??
    vessels[0]?.id;
  const mapVoyageId = lookupResult?.voyage?.id;
  const mapTerminalCode =
    lookupResult?.terminal?.code ?? publicSummary?.terminalCode;

  return (
    <div className="space-y-6">
      {/* Header + Public-Safe Mode Toggle */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {localize(
              'Cargo Tracking & Maritime Map',
              'تتبع الشحنات والخريطة البحرية'
            )}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {localize(
              'Unified lookup by Shipment Ref, Bill of Lading, or ISO Container Number · 9-Step Port Lifecycle & Simulated Vessel Map',
              'بحث موحد برقم الشحنة أو بوليصة الشحن أو رقم الحاوية · دورة حياة من 9 مراحل وخريطة بحرية بمواقع محاكاة'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isPublicVisitor && !isPortalForcedPublic ? (
            <button
              type="button"
              onClick={() => setPublicPreviewToggle((p) => !p)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors',
                isPublicSafe
                  ? 'border-primary bg-primary/15 text-primary'
                  : 'bg-card text-foreground hover:bg-muted'
              )}
            >
              {isPublicSafe ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
              <span>
                {isPublicSafe
                  ? localize('Public-Safe View Active', 'وضع العرض العام الآمن مفعل')
                  : localize('Preview Public-Safe View', 'معاينة العرض العام الآمن')}
              </span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-md border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary">
              <Lock className="h-3.5 w-3.5" />
              <span>
                {localize(
                  'Public-Safe Mode · Commercial Details Masked',
                  'وضع الزائر العام · البيانات التجارية مخفية'
                )}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Unified Lookup Bar */}
      <div className="rounded-lg border bg-card p-4">
        <form onSubmit={handleSearchSubmit} className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              dir="ltr"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={localize(
                'Enter Shipment Ref (SHP-ADN-2601), B/L (BL-MSK-ADN-260881), or Container ISO (MSCU4829104)...',
                'أدخل مرجع الشحنة أو رقم بوليصة الشحن أو رقم الحاوية...'
              )}
              className="w-full rounded-md border bg-background py-2.5 ps-9 pe-3 font-mono text-sm text-foreground placeholder:font-sans placeholder:text-muted-foreground focus:border-ring focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-md bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95"
          >
            {localize('Track Shipment', 'تتبع الشحنة')}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">
            {localize('Quick Lookups:', 'أمثلة سريعة:')}
          </span>
          {quickSamples.map((code) => (
            <button
              key={code}
              type="button"
              dir="ltr"
              onClick={() => applySampleQuery(code)}
              className={cn(
                'rounded border px-2 py-0.5 font-mono text-[11px] transition-colors',
                activeQuery.toUpperCase() === code.toUpperCase()
                  ? 'border-primary bg-primary/15 text-primary'
                  : 'bg-background text-muted-foreground hover:text-foreground'
              )}
            >
              {code}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-status-critical/40 bg-status-critical/10 px-4 py-3 text-sm text-status-critical">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Tracking Result Summary + 9-Step Lifecycle */}
      {isLoading ? (
        <div className="h-56 animate-pulse rounded-lg border bg-card" />
      ) : !lookupResult ? (
        <div className="rounded-lg border bg-card p-8 text-center">
          <Package className="mx-auto h-8 w-8 text-muted-foreground" />
          <h2 className="mt-2 text-sm font-semibold text-foreground">
            {localize(
              'No Matching Record Authorized for This Reference',
              'لم يتم العثور على سجل مصرح به لهذا المرجع'
            )}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {isPublicSafe
              ? localize(
                  'Public tracking displays only port-approved B/L, Container, or Vessel Call codes.',
                  'يتيح التتبع العام الاستعلام فقط عن أرقام البوالص والحاويات المعتمدة للنشر.'
                )
              : localize(
                  'Verify the Shipment Ref, Bill of Lading number, or 11-character ISO Container ID.',
                  'تأكد من صحة مرجع الشحنة أو رقم البوليصة أو رمز الحاوية المكون من 11 خانة.'
                )}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Result Summary Header Card */}
          <div className="rounded-lg border bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span dir="ltr" className="font-mono text-lg font-semibold text-foreground">
                    {isPublicSafe && publicSummary
                      ? publicSummary.trackingCode
                      : lookupResult.trackingCode}
                  </span>
                  {!isPublicSafe && lookupResult.shipment?.shipmentRef && (
                    <span dir="ltr" className="font-mono text-xs text-muted-foreground">
                      · {lookupResult.shipment.shipmentRef}
                    </span>
                  )}
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  {isPublicSafe && publicSummary ? (
                    <>
                      <span>{publicSummary.vesselName}</span>
                      {publicSummary.voyageNumber && (
                        <>
                          <span>·</span>
                          <span dir="ltr" className="font-mono">
                            {publicSummary.voyageNumber}
                          </span>
                        </>
                      )}
                      {publicSummary.terminalCode && (
                        <>
                          <span>·</span>
                          <span>
                            {localize('Terminal', 'محطة')} {publicSummary.terminalCode}
                          </span>
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <span>
                        {lookupResult.vessel?.name ??
                          lookupResult.portCall?.vesselName ??
                          '—'}
                      </span>
                      {lookupResult.voyage && (
                        <>
                          <span>·</span>
                          <span dir="ltr" className="font-mono">
                            {lookupResult.voyage.voyageNumber}
                          </span>
                        </>
                      )}
                      {lookupResult.terminal && (
                        <>
                          <span>·</span>
                          <span>
                            {lookupResult.terminal.code} ({lookupResult.berth?.code ?? '—'})
                          </span>
                        </>
                      )}
                    </>
                  )}
                </p>
              </div>

              {/* Milestone / Workflow Status */}
              <div className="text-end">
                {isPublicSafe && publicSummary ? (
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                    <Ship className="h-4 w-4" />
                    <span>
                      {locale === 'ar'
                        ? publicSummary.milestoneStatusAr
                        : publicSummary.milestoneStatusEn}
                    </span>
                  </div>
                ) : lookupResult.shipment ? (
                  (() => {
                    const meta = getShipmentStatusMeta(
                      lookupResult.shipment.status,
                      localize
                    );
                    const Icon = meta.icon;
                    return (
                      <div
                        className={cn(
                          'inline-flex items-center gap-1.5 text-sm font-semibold',
                          meta.colorClass
                        )}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{meta.label}</span>
                      </div>
                    );
                  })()
                ) : null}
                {(lookupResult.portCall?.eta || publicSummary?.eta) && (
                  <p dir="ltr" className="mt-1 font-mono text-[11px] text-muted-foreground">
                    ETA {formatAstDateTime(lookupResult.portCall?.eta ?? publicSummary?.eta)} AST
                  </p>
                )}
              </div>
            </div>

            {/* Public-Safe vs Full Staff/Trader Details */}
            {isPublicSafe && publicSummary ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-4">
                <div className="rounded-md border bg-surface-sunken/50 p-3">
                  <span className="text-[11px] text-muted-foreground">
                    {localize('Sea Route', 'المسار البحري')}
                  </span>
                  <p dir="ltr" className="mt-0.5 font-mono text-xs font-semibold text-foreground">
                    {publicSummary.originPortCode ?? 'INTL'} →{' '}
                    {publicSummary.destinationPortCode ?? 'YEADE'}
                  </p>
                </div>
                <div className="rounded-md border bg-surface-sunken/50 p-3">
                  <span className="text-[11px] text-muted-foreground">
                    {localize('Discharge Terminal', 'محطة التفريغ')}
                  </span>
                  <p className="mt-0.5 text-xs font-semibold text-foreground">
                    {locale === 'ar'
                      ? publicSummary.terminalNameAr ?? publicSummary.terminalCode ?? 'YEADE'
                      : publicSummary.terminalNameEn ?? publicSummary.terminalCode ?? 'YEADE'}
                  </p>
                </div>
                <div className="rounded-md border bg-surface-sunken/50 p-3">
                  <span className="text-[11px] text-muted-foreground">
                    {localize('Containers', 'عدد الحاويات')}
                  </span>
                  <p className="mt-0.5 font-mono text-xs font-semibold text-foreground">
                    {publicSummary.containerCount ?? '—'}{' '}
                    {publicSummary.isoTypes ? `(${publicSummary.isoTypes.join(', ')})` : ''}
                  </p>
                </div>
                <div className="rounded-md border bg-surface-sunken/50 p-3">
                  <span className="text-[11px] text-muted-foreground">
                    {localize('Privacy Notice', 'حماية البيانات')}
                  </span>
                  <p className="mt-0.5 text-xs font-medium text-primary">
                    {localize(
                      'Trader & financial fields masked',
                      'بيانات التجار والقيم المالية محجوبة'
                    )}
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {lookupResult.shipment && (
                  <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                    <div className="rounded-md border bg-surface-sunken/40 p-2.5">
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        {localize('Importer', 'المستورد')}
                      </span>
                      <p className="mt-0.5 text-xs font-semibold text-foreground">
                        {locale === 'ar'
                          ? lookupResult.shipment.importerNameAr ??
                            lookupResult.shipment.consigneeNameAr
                          : lookupResult.shipment.importerNameEn ??
                            lookupResult.shipment.consigneeNameEn}
                      </p>
                    </div>
                    <div className="rounded-md border bg-surface-sunken/40 p-2.5">
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        {localize('Consignee', 'المرسل إليه')}
                      </span>
                      <p className="mt-0.5 text-xs font-semibold text-foreground">
                        {locale === 'ar'
                          ? lookupResult.shipment.consigneeNameAr
                          : lookupResult.shipment.consigneeNameEn}
                      </p>
                    </div>
                    <div className="rounded-md border bg-surface-sunken/40 p-2.5">
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        {localize('Notify Party', 'طرف الإخطار')}
                      </span>
                      <p className="mt-0.5 text-xs font-semibold text-foreground">
                        {locale === 'ar'
                          ? lookupResult.shipment.notifyPartyNameAr ??
                            lookupResult.shipment.notifyPartyName ??
                            '—'
                          : lookupResult.shipment.notifyPartyName ?? '—'}
                      </p>
                    </div>
                    <div className="rounded-md border bg-surface-sunken/40 p-2.5">
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        {localize('Shipping Agent', 'الوكيل الملاحي')}
                      </span>
                      <p className="mt-0.5 text-xs font-semibold text-foreground">
                        {locale === 'ar'
                          ? lookupResult.shipment.shippingAgentNameAr ?? '—'
                          : lookupResult.shipment.shippingAgentNameEn ?? '—'}
                      </p>
                    </div>
                    <div className="rounded-md border bg-surface-sunken/40 p-2.5">
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        {localize('Final Buyer', 'المشتري النهائي')}
                      </span>
                      <p className="mt-0.5 text-xs font-semibold text-foreground">
                        {locale === 'ar'
                          ? lookupResult.shipment.finalBuyerNameAr ?? '—'
                          : lookupResult.shipment.finalBuyerNameEn ?? '—'}
                      </p>
                    </div>
                  </div>
                )}

                {lookupResult.linkedContainers.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {lookupResult.linkedContainers.map((cnt) => {
                      const cMeta = getContainerStatusMeta(cnt.status, localize);
                      return (
                        <div
                          key={cnt.id}
                          className="inline-flex items-center gap-2 rounded-md border bg-background px-2.5 py-1 text-xs"
                        >
                          <ContainerIcon className="h-3.5 w-3.5 text-primary" />
                          <span dir="ltr" className="font-mono font-semibold text-foreground">
                            {cnt.containerNumber}
                          </span>
                          <span dir="ltr" className="font-mono text-muted-foreground">
                            {cnt.isoType}
                          </span>
                          <span className={cMeta.colorClass}>· {cMeta.label}</span>
                          {cnt.yardLocation && (
                            <span dir="ltr" className="font-mono text-[11px] text-muted-foreground">
                              ({cnt.yardLocation.block}-{cnt.yardLocation.bay})
                            </span>
                          )}
                        </div>
                      );
                    })}
                    {lookupResult.shipment && (
                      <span className="ms-auto font-mono text-xs text-muted-foreground">
                        {lookupResult.shipment.grossWeightMt.toLocaleString()} MT ·{' '}
                        {formatCurrencyUsd(lookupResult.shipment.declaredValueUsd)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 9-Step Visual Lifecycle Timeline (Horizontal Rail + Vertical Detail List) */}
          <div className="rounded-lg border bg-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">
                {localize(
                  '9-Step Maritime & Terminal Lifecycle Timeline',
                  'الخط الزمني لدورة الشحنة (9 مراحل متسلسلة)'
                )}
              </h2>
              <span className="font-mono text-xs text-muted-foreground">
                {
                  timelineSteps.filter(
                    (s) => s.state === 'completed' || s.state === 'active'
                  ).length
                }{' '}
                / 9
              </span>
            </div>

            {/* Desktop Horizontal 9-Step Rail */}
            <div className="mb-6 hidden overflow-x-auto pb-2 lg:block">
              <div className="grid min-w-[820px] grid-cols-9 gap-2">
                {timelineSteps.map((step) => {
                  const isDone = step.state === 'completed';
                  const isActive = step.state === 'active';
                  const isHold = step.state === 'hold';
                  return (
                    <div
                      key={step.key}
                      className={cn(
                        'flex flex-col rounded-md border p-2.5 transition-colors',
                        isDone && 'border-status-nominal/40 bg-status-nominal/10',
                        isActive && 'border-primary bg-primary/15',
                        isHold && 'border-status-critical/50 bg-status-critical/10',
                        step.state === 'pending' && 'bg-background opacity-70'
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={cn(
                            'inline-flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10px] font-bold',
                            isDone && 'bg-status-nominal text-white',
                            isActive && 'bg-primary text-primary-foreground',
                            isHold && 'bg-status-critical text-white',
                            step.state === 'pending' && 'bg-muted text-muted-foreground'
                          )}
                        >
                          {step.stepNumber}
                        </span>
                        {isDone && <CheckCircle2 className="h-3.5 w-3.5 text-status-nominal" />}
                        {isActive && <Anchor className="h-3.5 w-3.5 text-primary" />}
                        {isHold && <ShieldAlert className="h-3.5 w-3.5 text-status-critical" />}
                        {step.state === 'pending' && (
                          <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                        )}
                      </div>
                      <p className="mt-2 line-clamp-2 text-[11px] font-semibold leading-tight text-foreground">
                        {locale === 'ar' ? step.titleAr : step.titleEn}
                      </p>
                      <p className="mt-1 truncate font-mono text-[10px] text-muted-foreground">
                        {step.timestamp ? formatAstDateTime(step.timestamp).slice(0, 11) : '—'}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Detailed Vertical 9-Step Log with Timestamps, Locations & Department Notes */}
            <ol className="space-y-3 border-s-2 border-border ps-5">
              {timelineSteps.map((step) => {
                const isDone = step.state === 'completed';
                const isActive = step.state === 'active';
                const isHold = step.state === 'hold';
                return (
                  <li
                    key={step.key}
                    className={cn(
                      'relative rounded-md border p-3.5',
                      isActive && 'border-primary bg-accent/30',
                      isHold && 'border-status-critical/50 bg-status-critical/5',
                      isDone && 'bg-background',
                      step.state === 'pending' && 'bg-background opacity-75'
                    )}
                  >
                    <span
                      className={cn(
                        'absolute -start-[29px] top-4 flex h-4 w-4 items-center justify-center rounded-full border-2 border-card text-[9px] font-bold',
                        isDone && 'bg-status-nominal text-white',
                        isActive && 'bg-primary text-primary-foreground',
                        isHold && 'bg-status-critical text-white',
                        step.state === 'pending' && 'bg-muted text-muted-foreground'
                      )}
                    >
                      {step.stepNumber}
                    </span>

                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-foreground sm:text-sm">
                          {step.stepNumber}. {locale === 'ar' ? step.titleAr : step.titleEn}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-primary" />
                            <span>{locale === 'ar' ? step.locationAr : step.locationEn}</span>
                          </span>
                          <span>·</span>
                          <span>
                            {locale === 'ar' ? step.departmentAr : step.departmentEn}
                          </span>
                        </div>
                      </div>

                      <div className="text-end">
                        <span
                          dir="ltr"
                          className="font-mono text-[11px] font-medium text-foreground"
                        >
                          {step.timestamp ? `${formatAstDateTime(step.timestamp)} AST` : localize('Pending', 'قيد الانتظار')}
                        </span>
                      </div>
                    </div>

                    <p className="mt-2 text-xs text-muted-foreground">
                      {locale === 'ar' ? step.notesAr : step.notesEn}
                    </p>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      )}

      {/* Interactive React Leaflet Maritime Map & Vessel Movement Simulation */}
      <MaritimeMap
        terminals={terminals}
        berths={berths}
        vessels={vessels}
        voyages={voyages}
        portCalls={portCalls}
        manifests={manifests}
        shipments={shipments}
        containers={containers}
        cargoItems={cargoItems}
        clearanceWorkflows={clearanceWorkflows}
        activeVesselId={mapVesselId}
        activeVoyageId={mapVoyageId}
        activeTerminalCode={mapTerminalCode}
        isPublicSafe={isPublicSafe}
        onSelectVessel={(id) => setSelectedVesselOverrideId(id)}
      />
    </div>
  );
}
