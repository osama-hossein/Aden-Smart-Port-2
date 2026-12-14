import { APP_ROUTES, findRouteByPath } from '../../lib/navigation/routes';
import { canAccessRoute } from '../../lib/rbac/permissions';
import { hasCapability } from '../../security/permissions';
import type { Organization, UserRole } from '../../types/database';
import type {
  ContainerCargoSummary,
  CopilotActionTrigger,
  CopilotIntent,
  FreightCostBreakdown,
  VesselBreakdownSummary,
  VesselQuickSummary,
} from './copilotTypes';
import { formatArabicVesselLabel } from './localResponseSynthesizer';
import type { ParsedSmartQuery } from './smartQueryParser';

const PUBLIC_SAFE_BASE_PATHS = new Set<string>([
  '/vessels',
  '/voyages',
  '/port-calls',
  '/tracking',
  '/portal',
]);

/**
 * Extracts the normalized base pathname from any internal route URL (stripping query/hash).
 */
export function extractBasePathname(routeUrl: string): string {
  const withoutHash = routeUrl.split('#')[0] ?? routeUrl;
  const pathname = (withoutHash.split('?')[0] ?? withoutHash).trim();
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

/**
 * Verifies BOTH that a generated route matches a real route in APP_ROUTES (preventing 404s)
 * AND that the active RBAC role / Public Portal mode is authorized to access it.
 */
export function isAuthorizedCopilotRoute(
  role: UserRole,
  routeUrl: string,
  isPublicSafe: boolean
): boolean {
  const pathname = extractBasePathname(routeUrl);

  // Dynamic detail route /vessels/:id inherits /vessels RBAC policy
  const lookupPath = /^\/vessels\/[^/]+$/.test(pathname) ? '/vessels' : pathname;
  const routeMeta = findRouteByPath(lookupPath);
  if (!routeMeta) return false;

  if (isPublicSafe && !PUBLIC_SAFE_BASE_PATHS.has(routeMeta.path)) {
    return false;
  }

  return canAccessRoute(role, routeMeta.access);
}

/** Returns all registered static paths in APP_ROUTES (useful for route verification tests). */
export function getRegisteredRoutePaths(): string[] {
  return APP_ROUTES.map((r) => r.path);
}

function buildSearchQuery(
  params: Record<string, string | undefined | null>
): string {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v && v.trim()) {
      usp.set(k, v.trim());
    }
  }
  const str = usp.toString();
  return str ? `?${str}` : '';
}

function cleanEnVesselName(name: string): string {
  return name.replace(/\s*\(Sim\)\s*/gi, '').trim();
}

export interface ActionRouterContext {
  role: UserRole;
  isPublicSafe: boolean;
  intent: CopilotIntent;
  parsed: ParsedSmartQuery;
  fleetSummary: VesselBreakdownSummary;
  matchedVessel?: VesselQuickSummary;
  targetVessel?: VesselQuickSummary;
  primaryCargo?: ContainerCargoSummary;
  matchedOrg?: Organization;
  freightEstimates: FreightCostBreakdown[];
  canAssignBerth: boolean;
}

/**
 * Dynamically inspects query intent, extracted entities, and RBAC permissions to build
 * deep-linked, pre-filtered action triggers across ALL platform modules.
 */
export function buildDynamicCopilotActions(
  ctx: ActionRouterContext
): CopilotActionTrigger[] {
  const {
    role,
    isPublicSafe,
    intent,
    parsed,
    fleetSummary,
    matchedVessel,
    targetVessel,
    primaryCargo,
    matchedOrg,
    freightEstimates,
    canAssignBerth,
  } = ctx;

  // Help/onboarding queries supply their own curated buttons; denied queries emit zero action triggers
  if (intent === 'help_overview' || intent === 'permission_denied') {
    return [];
  }

  const actions: CopilotActionTrigger[] = [];
  const seenKeys = new Set<string>();

  const pushAction = (action: CopilotActionTrigger) => {
    if (action.route && !isAuthorizedCopilotRoute(role, action.route, isPublicSafe)) {
      return;
    }
    const dedupeKey = `${action.kind}:${action.route ?? action.vesselId ?? action.id}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    actions.push(action);
  };

  // --- Shared Entity Helpers ---
  const focusVessel = matchedVessel ?? targetVessel;
  const berthVessel =
    (matchedVessel ? matchedVessel : fleetSummary.vessels.find((v) => v.needsBerthAssignment)) ??
    focusVessel;

  const cargoRef =
    primaryCargo?.containerNumber ??
    parsed.containerNumber ??
    primaryCargo?.billOfLadingNumber ??
    parsed.billOfLading ??
    primaryCargo?.shipmentRef ??
    parsed.shipmentRef;

  const blRef =
    primaryCargo?.billOfLadingNumber ?? parsed.billOfLading ?? primaryCargo?.shipmentRef ?? parsed.shipmentRef;
  const manifestRef = parsed.manifestNumber ?? blRef;
  const containerRef = primaryCargo?.containerNumber ?? parsed.containerNumber ?? blRef;
  const orgSearchTerm = matchedOrg?.nameEn;

  const addVesselProfileAction = (v: VesselQuickSummary, primary = false) => {
    const cleanEn = cleanEnVesselName(v.name);
    const vesselAr = formatArabicVesselLabel(v.nameAr, v.name, {
      withPrefix: false,
      stripSimTag: true,
    });
    pushAction({
      id: `act-vessel-profile-${v.id}`,
      kind: 'open_vessel_profile',
      labelEn: `Open ${cleanEn} Profile`,
      labelAr: `فتح ملف ${vesselAr}`,
      descriptionEn: `Inspect vessel specs, port calls, and stowage plan for ${cleanEn}`,
      descriptionAr: `عرض بيانات ${vesselAr} وطلبات الرسو ومخطط الشحن`,
      emphasis: primary ? 'primary' : 'secondary',
      route: `/vessels/${encodeURIComponent(v.id)}`,
      vesselId: v.id,
    });
  };

  const addVessel3dAction = (vesselId: string, nameEn: string, nameAr?: string, primary = true) => {
    if (!hasCapability(role, 'canView3DExterior')) return;
    const cleanEn = cleanEnVesselName(nameEn);
    const vesselAr = formatArabicVesselLabel(nameAr, nameEn, {
      withPrefix: false,
      stripSimTag: true,
    });
    pushAction({
      id: `act-3d-${vesselId}`,
      kind: 'open_3d_visualizer',
      labelEn: 'Open 3D Cargo Visualizer',
      labelAr: 'فتح عارض الشحن ثلاثي الأبعاد',
      descriptionEn: `Launch interactive 3D hold cutaway for ${cleanEn}`,
      descriptionAr: `تشغيل مجسم 3D لتوزيع الحاويات على ${vesselAr}`,
      emphasis: primary ? 'primary' : 'secondary',
      vesselId,
    });
  };

  const addVoyagesAction = (v?: VesselQuickSummary, primary = false) => {
    const queryTerm = v ? cleanEnVesselName(v.name) : undefined;
    pushAction({
      id: `act-voyages-${v?.id ?? 'all'}`,
      kind: 'open_voyages',
      labelEn: v ? 'View Vessel Voyages' : 'View Voyages & Schedules',
      labelAr: v ? 'عرض رحلات السفينة' : 'عرض الرحلات والجداول البحرية',
      descriptionEn: queryTerm
        ? `Open Voyages schedule filtered for ${queryTerm}`
        : 'Browse active vessel rotations, ETAs, and port itineraries',
      descriptionAr: queryTerm
        ? `فتح سجل الرحلات مفلتر حسب ${formatArabicVesselLabel(v?.nameAr, v?.name ?? queryTerm, { withPrefix: false, stripSimTag: true })}`
        : 'استعراض خطوط السير ومواعيد الوصول والمغادرة',
      emphasis: primary ? 'primary' : 'secondary',
      route: `/voyages${buildSearchQuery({ search: queryTerm })}`,
      vesselId: v?.id,
    });
  };

  const addMapTrackingAction = (
    opts: { vessel?: VesselQuickSummary; searchRef?: string; primary?: boolean }
  ) => {
    const route = `/tracking${buildSearchQuery({
      public: isPublicSafe ? '1' : undefined,
      vesselId: opts.vessel?.id,
      search: opts.searchRef,
    })}`;
    const vesselAr = opts.vessel
      ? formatArabicVesselLabel(opts.vessel.nameAr, opts.vessel.name, {
          withPrefix: false,
          stripSimTag: true,
        })
      : undefined;
    pushAction({
      id: `act-map-${opts.vessel?.id ?? opts.searchRef ?? 'basin'}`,
      kind: 'locate_map',
      labelEn: opts.searchRef
        ? `Track ${opts.searchRef} Live`
        : intent === 'cargo_tracking'
          ? 'Open Cargo Tracking Page'
          : 'Locate on Maritime Map',
      labelAr: opts.searchRef
        ? `تتبع ${opts.searchRef} مباشرة`
        : intent === 'cargo_tracking'
          ? 'فتح صفحة تتبع البضائع'
          : 'تحديد الموقع على الخريطة البحرية',
      descriptionEn: opts.vessel
        ? `Focus ${cleanEnVesselName(opts.vessel.name)} on Aden Harbor live map`
        : 'Open live maritime basin & cargo milestone tracker',
      descriptionAr: vesselAr
        ? `عرض موقع ${vesselAr} على الخريطة البحرية المباشرة`
        : 'فتح صفحة وخريطة تتبع الشحنات والحاويات المباشر في ميناء عدن',
      emphasis: opts.primary ? 'primary' : 'secondary',
      route,
      vesselId: opts.vessel?.id,
    });
  };

  const addBerthsAction = (primary = false) => {
    if (!hasCapability(role, 'canViewBerths')) return;
    if (canAssignBerth && hasCapability(role, 'canManageBerths') && berthVessel) {
      const berthVesselAr = formatArabicVesselLabel(berthVessel.nameAr, berthVessel.name, {
        withPrefix: true,
        stripSimTag: true,
      });
      pushAction({
        id: `act-berth-${berthVessel.id}`,
        kind: 'assign_berth',
        labelEn: 'Assign Available Berth',
        labelAr: 'تخصيص رصيف متاح',
        descriptionEn: `Open Berths Desk with assignment modal ready for ${cleanEnVesselName(berthVessel.name)}`,
        descriptionAr: `فتح مكتب الأرصفة مع تجهيز نافذة التخصيص لـ ${berthVesselAr}`,
        emphasis: primary || berthVessel.needsBerthAssignment ? 'primary' : 'secondary',
        route: `/berths${buildSearchQuery({ assignVesselId: berthVessel.id })}`,
        vesselId: berthVessel.id,
      });
    } else {
      pushAction({
        id: 'act-berths-schedule',
        kind: 'assign_berth',
        labelEn: 'View Berths & Quay Schedule',
        labelAr: 'عرض جدول الأرصفة',
        descriptionEn: 'Inspect Aden berth occupancy, draft limits, and open windows',
        descriptionAr: 'استعراض إشغال الأرصفة وحدود الغاطس والنوافذ المتاحة',
        emphasis: primary ? 'primary' : 'secondary',
        route: '/berths',
      });
    }
  };

  const addTerminalsAction = (primary = false) => {
    const termCode = parsed.terminalCode ?? primaryCargo?.terminalCode ?? focusVessel?.terminalCode;
    pushAction({
      id: `act-terminals-${termCode ?? 'all'}`,
      kind: 'open_terminals',
      labelEn: termCode ? `Inspect ${termCode} Terminal` : 'Open Port Terminals',
      labelAr: termCode ? `فحص محطة ${termCode}` : 'فتح محطات الميناء',
      descriptionEn: termCode
        ? `View quay utilization and berths at terminal ${termCode}`
        : "Compare ACT, Ma'alla, and Oil Harbour capacities",
      descriptionAr: termCode
        ? `عرض نسبة الإشغال والأرصفة في المحطة ${termCode}`
        : 'استعراض سعات محطة الحاويات والمعلا وميناء الزيت',
      emphasis: primary ? 'primary' : 'secondary',
      route: `/terminals${buildSearchQuery({ terminal: termCode })}`,
    });
  };

  const addWarehousesAction = (primary = false) => {
    const whSearch = parsed.terminalCode ?? (parsed.isReeferMentioned ? 'RF' : undefined);
    pushAction({
      id: `act-warehouses-${whSearch ?? 'all'}`,
      kind: 'open_warehouses',
      labelEn: 'Open Warehouses & Storage',
      labelAr: 'فتح المستودعات والساحات',
      descriptionEn: 'Inspect bonded sheds, reefer yards, silos, and cargo movements',
      descriptionAr: 'مراجعة المستودعات الجمركية وساحات التبريد والصوامع وحركة المخزون',
      emphasis: primary ? 'primary' : 'secondary',
      route: `/warehouses${buildSearchQuery({ search: whSearch })}`,
    });
  };

  const addContainersAction = (primary = false) => {
    pushAction({
      id: `act-containers-${containerRef ?? 'all'}`,
      kind: 'open_containers',
      labelEn: primaryCargo?.containerNumber
        ? `Inspect Container ${primaryCargo.containerNumber}`
        : 'Open Containers Inventory',
      labelAr: primaryCargo?.containerNumber
        ? `فحص الحاوية ${primaryCargo.containerNumber}`
        : 'فتح سجل الحاويات',
      descriptionEn: containerRef
        ? `Jump to Containers inventory filtered for ${containerRef}`
        : 'Browse ISO container yard blocks, reefer status, and dwell days',
      descriptionAr: containerRef
        ? `الانتقال إلى سجل الحاويات مفلتر بالرقم ${containerRef}`
        : 'استعراض مواقع الحاويات في الساحة وحالة التبريد وأيام البقاء',
      emphasis: primary ? 'primary' : 'secondary',
      route: `/containers${buildSearchQuery({ search: containerRef })}`,
      containerNumber: primaryCargo?.containerNumber,
    });
  };

  const addShipmentsAction = (primary = false) => {
    pushAction({
      id: `act-shipments-${blRef ?? 'all'}`,
      kind: 'open_shipments',
      labelEn: blRef ? `View Shipment ${blRef}` : 'Open Shipments Registry',
      labelAr: blRef ? `عرض الشحنة ${blRef}` : 'فتح سجل الشحنات',
      descriptionEn: blRef
        ? `Open Shipments filtered by B/L or reference ${blRef}`
        : 'Review import/export consignments, weights, and clearance stages',
      descriptionAr: blRef
        ? `فتح سجل الشحنات مفلتر بالبوليصة ${blRef}`
        : 'مراجعة الشحنات والأوزان وحالات التخليص والتسليم',
      emphasis: primary ? 'primary' : 'secondary',
      route: `/shipments${buildSearchQuery({ search: blRef })}`,
      billOfLadingNumber: primaryCargo?.billOfLadingNumber,
      shipmentId: primaryCargo?.shipmentId,
    });
  };

  const addManifestsAction = (primary = false) => {
    pushAction({
      id: `act-manifests-${manifestRef ?? 'all'}`,
      kind: 'open_manifests',
      labelEn: parsed.manifestNumber
        ? `Inspect Manifest ${parsed.manifestNumber}`
        : 'Open Cargo Manifests',
      labelAr: parsed.manifestNumber
        ? `فحص المنافيست ${parsed.manifestNumber}`
        : 'فتح قوائم الشحن (المنافيست)',
      descriptionEn: manifestRef
        ? `Open Manifests registry pre-filtered for ${manifestRef}`
        : 'Inspect vessel import/export cargo manifests and line items',
      descriptionAr: manifestRef
        ? `فتح سجل المنافيست مفلتر بالمرجع ${manifestRef}`
        : 'مراجعة بيانات الشحن للواردات والصادرات وتفاصيل البنود',
      emphasis: primary ? 'primary' : 'secondary',
      route: `/manifests${buildSearchQuery({ search: manifestRef })}`,
    });
  };

  const addClearanceAction = (primary = false) => {
    pushAction({
      id: `act-clearance-${blRef ?? 'desk'}`,
      kind: 'proceed_clearance',
      labelEn: 'Proceed to Customs Clearance',
      labelAr: 'الانتقال إلى التخليص الجمركي',
      descriptionEn: blRef
        ? `Open 5-stage clearance workflow pre-filtered for ${blRef}`
        : 'Review customs holds, inspection slots, and duty assessments',
      descriptionAr: blRef
        ? `فتح مسار التخليص الجمركي مفلتر للبوليصة ${blRef}`
        : 'متابعة القيود الجمركية ومواعيد المعاينة وتقييم الرسوم',
      emphasis:
        primary ||
        primaryCargo?.clearanceStatusKey === 'under_inspection' ||
        primaryCargo?.clearanceStatusKey === 'on_hold'
          ? 'primary'
          : 'secondary',
      route: `/clearance${buildSearchQuery({ search: blRef })}`,
      billOfLadingNumber: primaryCargo?.billOfLadingNumber,
      shipmentId: primaryCargo?.shipmentId,
    });
  };

  const addDeliveryOrdersAction = (primary = false) => {
    if (isPublicSafe || !hasCapability(role, 'canViewDeliveryOrders')) return;
    pushAction({
      id: `act-do-${blRef ?? 'desk'}`,
      kind: 'issue_delivery_order',
      labelEn: 'Issue Delivery Order',
      labelAr: 'إصدار إذن التسليم',
      descriptionEn: blRef
        ? `Open Delivery Orders gate-out desk pre-filtered for ${blRef}`
        : 'Manage electronic gate-out release orders for cleared cargo',
      descriptionAr: blRef
        ? `فتح مكتب أذونات التسليم مفلتر للبوليصة ${blRef}`
        : 'إدارة أذونات التسليم الإلكترونية لخروج البضائع المخلصة',
      emphasis:
        primary ||
        primaryCargo?.clearanceStatusKey === 'approved' ||
        primaryCargo?.clearanceStatusKey === 'cleared' ||
        primaryCargo?.clearanceStatusKey === 'released'
          ? 'primary'
          : 'secondary',
      route: `/delivery-orders${buildSearchQuery({ search: blRef })}`,
      billOfLadingNumber: primaryCargo?.billOfLadingNumber,
      shipmentId: primaryCargo?.shipmentId,
    });
  };

  const addTransportQuoteAction = (primary = false) => {
    const refCode = cargoRef ?? 'EST-ADEN-CARGO';
    const primaryEst = freightEstimates[0];
    pushAction({
      id: `act-quote-${refCode}`,
      kind: 'request_transport_quote',
      labelEn: 'Request Inland Transport Quote',
      labelAr: 'طلب عرض سعر للنقل البري',
      descriptionEn: primaryEst
        ? `Configure haulage to ${primaryEst.destinationEn} (${primaryEst.containerSize} · ~$${primaryEst.totalEstimatedUsd.toLocaleString()})`
        : 'Open Aden inland corridor transport & clearance quote',
      descriptionAr: primaryEst
        ? `تجهيز عرض نقل إلى ${primaryEst.destinationAr} (${primaryEst.containerSize} · ~$${primaryEst.totalEstimatedUsd.toLocaleString()})`
        : 'فتح طلب عرض سعر للنقل البري والتخليص',
      emphasis: primary ? 'primary' : 'secondary',
      containerNumber: primaryCargo?.containerNumber,
      billOfLadingNumber: primaryCargo?.billOfLadingNumber,
      shipmentId: primaryCargo?.shipmentId,
      freightDefaults: {
        referenceCode: refCode,
        containerSize: primaryEst?.containerSize ?? primaryCargo?.containerSize ?? '40ft',
        isoType: primaryEst?.isoType ?? primaryCargo?.isoType ?? '40HC',
        weightMt: primaryEst?.weightMt ?? primaryCargo?.grossWeightMt ?? 22,
        cargoCategory:
          primaryEst?.cargoCategory ?? primaryCargo?.cargoCategory ?? 'general_merchandise',
        isReefer: primaryCargo?.isReefer ?? parsed.isReeferMentioned,
        isHazmat: primaryCargo?.isHazmat ?? parsed.isHazmatMentioned,
        originTerminalCode: primaryCargo?.terminalCode ?? parsed.terminalCode ?? 'ACT',
        destinationId: parsed.destinationId ?? 'sanaa',
      },
    });
  };

  const addTradersAction = (primary = false) => {
    const searchVal =
      orgSearchTerm ??
      (!primaryCargo?.isTraderMasked ? primaryCargo?.traderNameEn : undefined);
    pushAction({
      id: `act-traders-${searchVal ?? 'all'}`,
      kind: 'open_traders',
      labelEn: 'Open Traders & Importers',
      labelAr: 'فتح دليل التجار والمستوردين',
      descriptionEn: searchVal
        ? `View KYC profile & trade tree filtered for ${searchVal}`
        : 'Browse registered importers, exporters, and trade hierarchies',
      descriptionAr: searchVal
        ? `عرض ملف التاجر وشجرة التعاملات مفلترة لـ ${searchVal}`
        : 'استعراض المستوردين والمصدرين المسجلين وحالة التحقق',
      emphasis: primary ? 'primary' : 'secondary',
      route: `/traders${buildSearchQuery({ search: searchVal })}`,
    });
  };

  const addShippingCompaniesAction = (primary = false) => {
    const carrierTerm =
      matchedOrg?.type === 'carrier' ? matchedOrg.nameEn : undefined;
    pushAction({
      id: `act-carriers-${carrierTerm ?? 'all'}`,
      kind: 'open_shipping_companies',
      labelEn: 'Open Shipping Lines Directory',
      labelAr: 'فتح دليل شركات الملاحة',
      descriptionEn: carrierTerm
        ? `Inspect shipping line profile for ${carrierTerm}`
        : 'View active international shipping lines and vessel operators',
      descriptionAr: carrierTerm
        ? `عرض بيانات الخط الملاحي ${carrierTerm}`
        : 'استعراض الخطوط الملاحية العالمية ومشغلي السفن',
      emphasis: primary ? 'primary' : 'secondary',
      route: `/shipping-companies${buildSearchQuery({ search: carrierTerm })}`,
    });
  };

  const addAgentsAction = (primary = false) => {
    const agentTerm =
      matchedOrg?.type === 'shipping_agent' || matchedOrg?.type === 'customs_broker'
        ? matchedOrg.nameEn
        : undefined;
    pushAction({
      id: `act-agents-${agentTerm ?? 'all'}`,
      kind: 'open_agents',
      labelEn: 'Open Agents & Customs Brokers',
      labelAr: 'فتح دليل الوكلاء والمخلصين',
      descriptionEn: agentTerm
        ? `Inspect agency record for ${agentTerm}`
        : 'View licensed shipping agents, brokers, and freight forwarders',
      descriptionAr: agentTerm
        ? `عرض ملف الوكالة الملاحية ${agentTerm}`
        : 'استعراض الوكلاء الملاحيين والمخلصين الجمركيين المعتمدين',
      emphasis: primary ? 'primary' : 'secondary',
      route: `/agents${buildSearchQuery({ search: agentTerm })}`,
    });
  };

  const addAnalyticsAction = (primary = false) => {
    pushAction({
      id: 'act-analytics',
      kind: 'open_analytics',
      labelEn: 'Open Port Analytics & KPIs',
      labelAr: 'فتح التحليلات ومؤشرات الأداء',
      descriptionEn: 'Explore TEU throughput, berth turnaround, and container dwell charts',
      descriptionAr: 'استعراض رسوم حركة الحاويات وزمن دوران السفن ومعدل البقاء',
      emphasis: primary ? 'primary' : 'secondary',
      route: '/analytics',
    });
  };

  const addReportsAction = (primary = false) => {
    pushAction({
      id: 'act-reports',
      kind: 'open_reports',
      labelEn: 'Open Reports & Exports',
      labelAr: 'فتح التقارير والتصدير',
      descriptionEn: 'Generate shift summaries, financial dues reports, and CSV exports',
      descriptionAr: 'إصدار ملخصات الورديات وتقارير الرسوم المالية وتصدير البيانات',
      emphasis: primary ? 'primary' : 'secondary',
      route: '/reports',
    });
  };

  const addAdminAuditAction = (primary = false) => {
    const auditSearch = cargoRef ?? (matchedVessel ? cleanEnVesselName(matchedVessel.name) : undefined);
    pushAction({
      id: `act-admin-audit-${auditSearch ?? 'all'}`,
      kind: 'open_admin_audit',
      labelEn: 'Open Security Audit Logs',
      labelAr: 'فتح سجلات التدقيق والأمان',
      descriptionEn: auditSearch
        ? `Inspect immutable audit trail filtered for ${auditSearch}`
        : 'Review chronological user actions, approvals, and security events',
      descriptionAr: auditSearch
        ? `فحص سجل التدقيق المفلتر للمرجع ${auditSearch}`
        : 'مراجعة سجل العمليات والموافقات والأحداث الأمنية بالنظام',
      emphasis: primary ? 'primary' : 'secondary',
      route: `/admin/audit${buildSearchQuery({ search: auditSearch })}`,
    });
  };

  // =========================================================================
  // ROUTE SELECTION BY PRIMARY INTENT & SECONDARY SIGNALS
  // =========================================================================

  // 1. Admin & Audit Queries
  if (intent === 'admin_audit' || parsed.asksAdminAudit) {
    addAdminAuditAction(true);
    if (/(user|users|staff|account|مستخدم)/i.test(parsed.normalized)) {
      pushAction({
        id: 'act-admin-users',
        kind: 'navigate',
        labelEn: 'Manage System Users',
        labelAr: 'إدارة مستخدمي النظام',
        descriptionEn: 'Open staff & trader user accounts management',
        descriptionAr: 'فتح لوحة إدارة حسابات الموظفين والتجار',
        emphasis: 'secondary',
        route: '/admin/users',
      });
    }
    if (/(role|roles|rbac|permission|ادوار|صلاحيات)/i.test(parsed.normalized)) {
      pushAction({
        id: 'act-admin-roles',
        kind: 'navigate',
        labelEn: 'Inspect RBAC Roles Matrix',
        labelAr: 'استعراض مصفوفة الأدوار والصلاحيات',
        descriptionEn: 'Review role-based access control policies across modules',
        descriptionAr: 'مراجعة سياسات التحكم بالوصول وصلاحيات كل دور',
        emphasis: 'secondary',
        route: '/admin/roles',
      });
    }
    if (/(setting|config|tariff|اعدادات)/i.test(parsed.normalized)) {
      pushAction({
        id: 'act-admin-settings',
        kind: 'navigate',
        labelEn: 'Open System Settings',
        labelAr: 'فتح إعدادات النظام',
        descriptionEn: 'Configure port tariffs, notifications, and operational defaults',
        descriptionAr: 'ضبط تعريفات الميناء والتنبيهات والإعدادات التشغيلية',
        emphasis: 'secondary',
        route: '/admin/settings',
      });
    }
    addAnalyticsAction(false);
    addReportsAction(false);
  }

  // 2. Analytics & Reports Queries
  if (intent === 'analytics_reports' || parsed.asksAnalytics || parsed.asksReports) {
    if (parsed.asksReports && !parsed.asksAnalytics) {
      addReportsAction(true);
      addAnalyticsAction(false);
    } else {
      addAnalyticsAction(true);
      addReportsAction(false);
    }
    if (parsed.asksAdminAudit || intent === 'analytics_reports') {
      addAdminAuditAction(false);
    }
  }

  // 3. Traders, Shipping Companies & Agents Queries
  if (
    intent === 'traders_directory' ||
    parsed.asksTraders ||
    parsed.asksShippingCompanies ||
    parsed.asksAgents ||
    Boolean(matchedOrg)
  ) {
    if (parsed.asksShippingCompanies || matchedOrg?.type === 'carrier') {
      addShippingCompaniesAction(true);
    }
    if (
      parsed.asksAgents ||
      matchedOrg?.type === 'shipping_agent' ||
      matchedOrg?.type === 'customs_broker'
    ) {
      addAgentsAction(!parsed.asksShippingCompanies);
    }
    if (
      parsed.asksTraders ||
      matchedOrg?.type === 'importer' ||
      matchedOrg?.type === 'exporter' ||
      (!parsed.asksShippingCompanies && !parsed.asksAgents)
    ) {
      addTradersAction(!parsed.asksShippingCompanies && !parsed.asksAgents);
    }
    // Always offer complementary directory tabs when explicitly in directory intent
    if (intent === 'traders_directory') {
      addTradersAction(false);
      addShippingCompaniesAction(false);
      addAgentsAction(false);
    }
  }

  // 4. Berths, Terminals & Warehouses Queries
  if (
    intent === 'berth_availability' ||
    parsed.asksBerths ||
    parsed.asksTerminals ||
    parsed.asksWarehouses
  ) {
    if (parsed.asksWarehouses && !parsed.asksBerths && !parsed.asksTerminals) {
      addWarehousesAction(true);
      addTerminalsAction(false);
      addBerthsAction(false);
    } else if (parsed.asksTerminals && !parsed.asksBerths) {
      addTerminalsAction(true);
      addBerthsAction(false);
      addWarehousesAction(false);
    } else {
      addBerthsAction(true);
      addTerminalsAction(false);
      addWarehousesAction(false);
    }
    if (focusVessel) {
      addMapTrackingAction({ vessel: focusVessel, primary: false });
    }
  }

  // 5. Vessels & Voyages Queries
  if (
    intent === 'fleet_status' ||
    intent === 'vessel_lookup' ||
    parsed.asksVoyages ||
    Boolean(matchedVessel)
  ) {
    if (focusVessel) {
      if (intent === 'vessel_lookup' || Boolean(matchedVessel)) {
        addVesselProfileAction(focusVessel, true);
        addVessel3dAction(focusVessel.id, focusVessel.name, focusVessel.nameAr, true);
        addVoyagesAction(focusVessel, false);
        addMapTrackingAction({ vessel: focusVessel, primary: false });
        if (canAssignBerth && focusVessel.needsBerthAssignment) {
          addBerthsAction(false);
        }
      } else {
        if (canAssignBerth) {
          addBerthsAction(true);
        }
        addVesselProfileAction(focusVessel, !canAssignBerth);
        addVessel3dAction(focusVessel.id, focusVessel.name, focusVessel.nameAr, true);
        addVoyagesAction(undefined, parsed.asksVoyages);
        addMapTrackingAction({ vessel: focusVessel, primary: false });
      }
    } else {
      addVoyagesAction(undefined, true);
      addBerthsAction(false);
    }
  }

  // 6. Shipments, Manifests, Containers, Tracking, Clearance, Delivery Orders & Freight Queries
  if (
    intent === 'cargo_tracking' ||
    intent === 'container_cargo_lookup' ||
    intent === 'cargo_category_lookup' ||
    intent === 'clearance_status' ||
    intent === 'freight_estimate' ||
    Boolean(primaryCargo) ||
    freightEstimates.length > 0 ||
    parsed.asksTracking ||
    parsed.asksShipments ||
    parsed.asksManifests ||
    parsed.asksContainers ||
    parsed.asksClearance ||
    parsed.asksDeliveryOrders
  ) {
    // When tracking intent is active with a matched shipment/container, put /tracking?search=ID right at the front!
    if (intent === 'cargo_tracking' && primaryCargo) {
      addMapTrackingAction({
        vessel: primaryCargo.vesselId
          ? fleetSummary.vessels.find((v) => v.id === primaryCargo.vesselId)
          : undefined,
        searchRef: primaryCargo.containerNumber ?? primaryCargo.billOfLadingNumber,
        primary: true,
      });
    } else if (intent === 'cargo_tracking' && !primaryCargo) {
      addMapTrackingAction({ searchRef: cargoRef, primary: true });
    }

    if (intent === 'freight_estimate' || freightEstimates.length > 0) {
      addTransportQuoteAction(intent === 'freight_estimate');
    }

    if (intent === 'clearance_status' || parsed.asksClearance || parsed.asksDeliveryOrders) {
      if (parsed.asksDeliveryOrders && !parsed.asksClearance) {
        addDeliveryOrdersAction(true);
        addClearanceAction(false);
      } else {
        addClearanceAction(true);
        addDeliveryOrdersAction(false);
      }
    }

    if (primaryCargo?.containerNumber || parsed.asksContainers || parsed.containerNumber) {
      addContainersAction(
        (intent === 'container_cargo_lookup' || intent === 'cargo_tracking') &&
          Boolean(primaryCargo?.containerNumber)
      );
    }

    if (parsed.asksManifests || parsed.manifestNumber) {
      addManifestsAction(Boolean(parsed.manifestNumber));
    }

    if (primaryCargo || parsed.asksShipments || parsed.billOfLading || parsed.shipmentRef) {
      addShipmentsAction(
        intent === 'container_cargo_lookup' && !primaryCargo?.containerNumber && !parsed.manifestNumber
      );
    }

    // Surface clearance, delivery orders, tracking & 3D actions alongside matched cargo
    if (primaryCargo) {
      addClearanceAction(false);
      addDeliveryOrdersAction(false);
      addMapTrackingAction({
        vessel: primaryCargo.vesselId
          ? fleetSummary.vessels.find((v) => v.id === primaryCargo.vesselId)
          : undefined,
        searchRef: primaryCargo.containerNumber ?? primaryCargo.billOfLadingNumber,
        primary: isPublicSafe || intent === 'cargo_tracking',
      });
      if (primaryCargo.vesselId) {
        const cargoVessel = fleetSummary.vessels.find((v) => v.id === primaryCargo.vesselId);
        addVessel3dAction(
          primaryCargo.vesselId,
          cargoVessel?.name ?? primaryCargo.vesselName ?? 'Vessel',
          cargoVessel?.nameAr,
          false
        );
      }
    } else if (parsed.asksTracking || parsed.asksContainers || parsed.asksShipments || parsed.asksManifests) {
      addMapTrackingAction({ searchRef: cargoRef, primary: intent === 'cargo_tracking' });
    }
  }

  return actions.slice(0, 6);
}
