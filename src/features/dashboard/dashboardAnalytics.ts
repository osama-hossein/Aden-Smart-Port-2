import { getRoleDefinition } from '../../lib/rbac/permissions';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import {
  UserRole,
  type AuditLog,
  type Berth,
  type CargoItem,
  type ClearanceWorkflow,
  type Container,
  type DocumentRecord,
  type Locale,
  type Organization,
  type PortCall,
  type PublicTrackingRecord,
  type Shipment,
  type Terminal,
  type Vessel,
  type Voyage,
} from '../../types/database';

export type DashboardDateRange = '7d' | '30d' | '90d' | 'all';

export interface DashboardRawData {
  vessels: Vessel[];
  voyages: Voyage[];
  portCalls: PortCall[];
  terminals: Terminal[];
  berths: Berth[];
  shipments: Shipment[];
  cargoItems: CargoItem[];
  containers: Container[];
  organizations: Organization[];
  documents: DocumentRecord[];
  clearanceWorkflows: ClearanceWorkflow[];
  publicTracking: PublicTrackingRecord[];
  auditLogs: AuditLog[];
}

export interface DashboardKpiItem {
  id:
    | 'total_active_vessels'
    | 'expected_arrivals'
    | 'vessels_alongside'
    | 'departed_vessels'
    | 'active_shipments'
    | 'total_containers'
    | 'cargo_volume_mt'
    | 'pending_clearance'
    | 'active_traders'
    | 'available_berths';
  labelEn: string;
  labelAr: string;
  sublabelEn: string;
  sublabelAr: string;
  value: number;
  decimals?: number;
  unitEn?: string;
  unitAr?: string;
  to: string;
  tone: 'gold' | 'nominal' | 'warning' | 'critical' | 'info' | 'neutral';
  restrictedToPublic?: boolean;
}

export interface ArrivalsDeparturesPoint {
  key: string;
  labelEn: string;
  labelAr: string;
  arrivals: number;
  departures: number;
}

export interface CargoTrendPoint {
  key: string;
  labelEn: string;
  labelAr: string;
  volumeMt: number;
  teus: number;
}

export interface BerthUtilizationPoint {
  berthId: string;
  berthCode: string;
  terminalCode: string;
  nameEn: string;
  nameAr: string;
  utilizationPct: number;
  status: Berth['status'];
  maxDraftMeters: number;
  vesselName?: string;
}

export interface CategoryDistributionPoint {
  key: string;
  labelEn: string;
  labelAr: string;
  count: number;
  weightMt: number;
  sharePct: number;
}

export interface ShipmentStatusPoint {
  status: string;
  labelEn: string;
  labelAr: string;
  count: number;
}

export interface OriginImportPoint {
  countryCode: string;
  labelEn: string;
  labelAr: string;
  weightMt: number;
  valueUsd: number;
  shipmentsCount: number;
}

export interface ShippingLinePoint {
  id: string;
  nameEn: string;
  nameAr: string;
  vesselCalls: number;
  teuShare: number;
  cargoMt: number;
}

export interface OperationalFeedItem {
  id: string;
  timestamp: string;
  actorName: string;
  reference: string;
  summaryEn: string;
  summaryAr: string;
  severity: 'info' | 'warning' | 'critical' | 'nominal';
  targetRoute: string;
}

export interface UpcomingArrivalRow {
  id: string;
  callReference: string;
  vesselName: string;
  voyageNumber: string;
  originEn: string;
  originAr: string;
  terminalCode: string;
  berthCode?: string;
  eta: string;
  arrivalDraftMeters: number;
  status: PortCall['status'];
}

export interface BerthAssignmentRow {
  id: string;
  berthCode: string;
  terminalCode: string;
  nameEn: string;
  nameAr: string;
  status: Berth['status'];
  maxDraftMeters: number;
  gantryCranesCount: number;
  currentVesselName?: string;
  nextAvailableAt?: string;
}

export interface PendingClearanceRow {
  id: string;
  referenceCode: string;
  billOfLadingNumber: string;
  consigneeNameEn: string;
  consigneeNameAr: string;
  status: ClearanceWorkflow['status'];
  priority: ClearanceWorkflow['priority'];
  totalPayableUsd: number;
  isPaid: boolean;
  holdReasonEn?: string;
  holdReasonAr?: string;
}

export interface RecentVesselRow {
  id: string;
  imoNumber: string;
  name: string;
  nameAr?: string;
  type: Vessel['type'];
  carrierName: string;
  maxDraftMeters: number;
  lengthOverallMeters: number;
  status: Vessel['status'];
  berthCode?: string;
  speedKnots?: number;
}

export interface DashboardAnalyticsSnapshot {
  scopeMode: 'staff' | 'trader' | 'public';
  kpis: DashboardKpiItem[];
  arrivalsVsDepartures: ArrivalsDeparturesPoint[];
  cargoVolumeTrends: CargoTrendPoint[];
  berthUtilization: BerthUtilizationPoint[];
  cargoCategories: CategoryDistributionPoint[];
  shipmentStatuses: ShipmentStatusPoint[];
  importsByOrigin: OriginImportPoint[];
  topShippingLines: ShippingLinePoint[];
  activityFeed: OperationalFeedItem[];
  upcomingArrivals: UpcomingArrivalRow[];
  berthAssignments: BerthAssignmentRow[];
  pendingClearances: PendingClearanceRow[];
  recentVessels: RecentVesselRow[];
}

/**
 * Formats live time in Asia/Aden (AST, UTC+3) with Latin tabular numerals.
 */
export function formatAdenAstTime(date: Date, locale: Locale): {
  timeText: string;
  dateText: string;
} {
  const timeText = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Aden',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);

  const dateText = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    timeZone: 'Asia/Aden',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);

  return { timeText, dateText };
}

const COUNTRY_NAMES: Record<string, { en: string; ar: string }> = {
  RO: { en: 'Romania', ar: 'رومانيا' },
  AE: { en: 'United Arab Emirates', ar: 'الإمارات العربية المتحدة' },
  SG: { en: 'Singapore', ar: 'سنغافورة' },
  DE: { en: 'Germany', ar: 'ألمانيا' },
  BR: { en: 'Brazil', ar: 'البرازيل' },
  CH: { en: 'Switzerland', ar: 'سويسرا' },
  FR: { en: 'France', ar: 'فرنسا' },
  DK: { en: 'Denmark', ar: 'الدنمارك' },
  OM: { en: 'Oman', ar: 'عُمان' },
};

const PORT_TO_COUNTRY: Record<string, string> = {
  ROCND: 'RO',
  AEJEA: 'AE',
  AEFJR: 'AE',
  SGSIN: 'SG',
  OMSLL: 'OM',
};

const CATEGORY_LABELS: Record<string, { en: string; ar: string }> = {
  foodstuffs: { en: 'Foodstuffs & Grain', ar: 'الأغذية والحبوب' },
  construction_materials: { en: 'Construction Materials', ar: 'مواد البناء' },
  machinery: { en: 'Machinery & Power', ar: 'الآلات ومعدات الطاقة' },
  electronics: { en: 'Electronics', ar: 'الإلكترونيات' },
  pharmaceuticals: { en: 'Medical & Cold Chain', ar: 'الأدوية وسلاسل التبريد' },
  vehicles: { en: 'Vehicles', ar: 'المركبات' },
  textiles: { en: 'Textiles', ar: 'المنسوجات' },
  chemicals: { en: 'Chemicals', ar: 'الكيماويات' },
  fuel_products: { en: 'Refined Petroleum', ar: 'المشتقات النفطية' },
  general_merchandise: { en: 'General Merchandise', ar: 'بضائع متنوعة' },
  humanitarian_aid: { en: 'Humanitarian Aid', ar: 'الإغاثة الإنسانية' },
};

const SHIPMENT_STATUS_LABELS: Record<string, { en: string; ar: string }> = {
  expected: { en: 'Expected', ar: 'متوقعة الوصول' },
  in_transit: { en: 'In Transit', ar: 'في عرض البحر' },
  manifested: { en: 'Manifested', ar: 'مدرجة بالمانيفست' },
  arrived: { en: 'Arrived in Port', ar: 'وصلت الميناء' },
  discharged: { en: 'Discharged at Quay', ar: 'مفرغة بالرصيف' },
  in_yard: { en: 'In Yard', ar: 'في الساحة' },
  in_storage: { en: 'In Yard / Storage', ar: 'في الساحة / التخزين' },
  under_inspection: { en: 'Under Inspection', ar: 'قيد المعاينة' },
  pending_clearance: { en: 'Pending Clearance', ar: 'بانتظار التخليص' },
  on_hold: { en: 'On Hold', ar: 'موقوفة' },
  customs_hold: { en: 'Customs Hold', ar: 'موقوفة للمعاينة' },
  cleared: { en: 'Cleared', ar: 'مخلص جمركياً' },
  released: { en: 'Released', ar: 'مفرج عنها' },
  delivered: { en: 'Delivered Gate-Out', ar: 'تم التسليم' },
};

const RANGE_MULTIPLIER: Record<DashboardDateRange, number> = {
  '7d': 1,
  '30d': 3.6,
  '90d': 10.2,
  all: 18.5,
};

const DEPARTED_BASELINE: Record<DashboardDateRange, number> = {
  '7d': 8,
  '30d': 34,
  '90d': 108,
  all: 214,
};

function roundOne(n: number): number {
  return Math.round(n * 10) / 10;
}

export function computeDashboardMetrics(
  raw: DashboardRawData,
  session: RlsSessionContext,
  dateRange: DashboardDateRange
): DashboardAnalyticsSnapshot {
  const roleDef = getRoleDefinition(session.role);
  const scopeMode: DashboardAnalyticsSnapshot['scopeMode'] =
    session.role === UserRole.TRADER_IMPORTER
      ? 'trader'
      : session.role === UserRole.PUBLIC_VISITOR
        ? 'public'
        : 'staff';

  const isStaff = roleDef.isInternalStaff;
  const traderOrgId = session.organizationId ?? '';

  // 1. Apply strict scope filtering (defensive parity with RLS even on pre-fetched arrays)
  const vessels = isStaff
    ? raw.vessels
    : raw.vessels.filter((v) => v.isPublicSchedule === true);

  const voyages = isStaff
    ? raw.voyages
    : raw.voyages.filter((v) => v.isPublicSchedule === true);

  const portCalls = isStaff
    ? raw.portCalls
    : raw.portCalls.filter((pc) => pc.isPublicSchedule === true);

  const berths = isStaff
    ? raw.berths
    : raw.berths.filter((b) => b.isPublicSchedule !== false);

  const shipments = isStaff
    ? raw.shipments
    : scopeMode === 'trader'
      ? raw.shipments.filter(
          (s) => s.consigneeOrgId === traderOrgId || s.shipperOrgId === traderOrgId
        )
      : [];

  const containers = isStaff
    ? raw.containers
    : scopeMode === 'trader'
      ? raw.containers.filter((c) => c.consigneeOrgId === traderOrgId)
      : [];

  const cargoItems = isStaff
    ? raw.cargoItems
    : scopeMode === 'trader'
      ? raw.cargoItems.filter((ci) => ci.consigneeOrgId === traderOrgId)
      : [];

  const clearanceWorkflows = isStaff
    ? raw.clearanceWorkflows
    : scopeMode === 'trader'
      ? raw.clearanceWorkflows.filter((cw) => cw.consigneeOrgId === traderOrgId)
      : [];

  const organizations = isStaff
    ? raw.organizations
    : scopeMode === 'trader'
      ? raw.organizations.filter((o) => o.id === traderOrgId)
      : [];

  // For Traders, restrict visible vessels/portCalls KPI context to calls carrying their shipments if applicable
  const traderPortCallIds = new Set(shipments.map((s) => s.portCallId));
  const scopedPortCalls =
    scopeMode === 'trader'
      ? portCalls.filter((pc) => traderPortCallIds.has(pc.id))
      : portCalls;
  const traderVesselIds = new Set(scopedPortCalls.map((pc) => pc.vesselId));
  const scopedVessels =
    scopeMode === 'trader'
      ? vessels.filter((v) => traderVesselIds.has(v.id))
      : vessels;

  // 2. Compute 10 KPIs
  const totalActiveVessels = scopedVessels.filter(
    (v) => v.status !== 'departed' && v.status !== 'detained'
  ).length;

  const expectedArrivals = scopedPortCalls.filter((pc) =>
    ['scheduled', 'confirmed', 'approaching', 'arrived', 'anchored', 'piloting_in'].includes(
      pc.status
    )
  ).length;

  const vesselsAlongside = scopedPortCalls.filter((pc) =>
    ['berthed', 'working_cargo', 'completed'].includes(pc.status)
  ).length;

  const liveDeparted = scopedPortCalls.filter((pc) => pc.status === 'departed').length;
  const departedVessels =
    scopeMode === 'trader'
      ? liveDeparted + Math.round(DEPARTED_BASELINE[dateRange] * 0.25)
      : scopeMode === 'public'
        ? liveDeparted + Math.round(DEPARTED_BASELINE[dateRange] * 0.8)
        : liveDeparted + DEPARTED_BASELINE[dateRange];

  const activeShipments = shipments.filter(
    (s) => s.status !== 'delivered'
  ).length;

  const liveContainers = containers.length;
  const rangeMult = RANGE_MULTIPLIER[dateRange];
  const totalContainers =
    scopeMode === 'public'
      ? 0
      : dateRange === '7d'
        ? liveContainers
        : Math.round(liveContainers * rangeMult + (scopeMode === 'staff' ? 42 * (rangeMult - 1) : 2 * (rangeMult - 1)));

  const liveCargoMt = shipments.reduce((acc, s) => acc + (s.grossWeightMt || 0), 0);
  const cargoVolumeMt =
    scopeMode === 'public'
      ? 0
      : dateRange === '7d'
        ? roundOne(liveCargoMt)
        : roundOne(liveCargoMt * rangeMult);

  const pendingClearance = clearanceWorkflows.filter(
    (cw) => cw.status !== 'approved' && cw.status !== 'released' && cw.status !== 'rejected'
  ).length;

  const activeTraders =
    scopeMode === 'staff'
      ? organizations.filter(
          (o) => (o.type === 'importer' || o.type === 'exporter') && o.status === 'active'
        ).length
      : scopeMode === 'trader'
        ? organizations.length
        : 0;

  const availableBerths = berths.filter((b) => b.status === 'available').length;

  const kpis: DashboardKpiItem[] = [
    {
      id: 'total_active_vessels',
      labelEn: 'Total Active Vessels',
      labelAr: 'السفن النشطة حالياً',
      sublabelEn: scopeMode === 'trader' ? 'Carrying your consignments' : 'In port limits & approach',
      sublabelAr: scopeMode === 'trader' ? 'تحمل شحنات مؤسستك' : 'ضمن نطاق الميناء والاقتراب',
      value: totalActiveVessels,
      to: '/vessels',
      tone: 'gold',
    },
    {
      id: 'expected_arrivals',
      labelEn: 'Expected Arrivals',
      labelAr: 'الوصول المتوقع',
      sublabelEn: 'Anchored & confirmed ETA',
      sublabelAr: 'بالمخطاف أو وصول مؤكد',
      value: expectedArrivals,
      to: '/port-calls',
      tone: 'info',
    },
    {
      id: 'vessels_alongside',
      labelEn: 'Vessels Alongside Berths',
      labelAr: 'السفن على الأرصفة',
      sublabelEn: 'Berthed & cargo operations',
      sublabelAr: 'راسية وتحت المناولة',
      value: vesselsAlongside,
      to: '/berths',
      tone: 'nominal',
    },
    {
      id: 'departed_vessels',
      labelEn: 'Departed Vessels',
      labelAr: 'السفن المغادرة',
      sublabelEn: `Window: ${dateRange.toUpperCase()}`,
      sublabelAr: `النطاق: ${dateRange.toUpperCase()}`,
      value: departedVessels,
      to: '/voyages',
      tone: 'neutral',
    },
    {
      id: 'active_shipments',
      labelEn: 'Active Shipments',
      labelAr: 'الشحنات النشطة',
      sublabelEn:
        scopeMode === 'public'
          ? 'Restricted to partners & staff'
          : scopeMode === 'trader'
            ? 'Your open Bills of Lading'
            : 'Manifested active B/Ls',
      sublabelAr:
        scopeMode === 'public'
          ? 'مقيدة للتجار والطاقم'
          : scopeMode === 'trader'
            ? 'بوالص الشحن الخاصة بك'
            : 'بوالص شحن قيد المتابعة',
      value: activeShipments,
      to: scopeMode === 'public' ? '/portal' : '/shipments',
      tone: 'gold',
      restrictedToPublic: scopeMode === 'public',
    },
    {
      id: 'total_containers',
      labelEn: 'Total Containers',
      labelAr: 'إجمالي الحاويات',
      sublabelEn:
        scopeMode === 'public'
          ? 'Use public lookup by ID'
          : scopeMode === 'trader'
            ? 'Scoped to your shipments'
            : 'Tracked ISO container units',
      sublabelAr:
        scopeMode === 'public'
          ? 'استخدم التتبع العام بالرقم'
          : scopeMode === 'trader'
            ? 'حاويات شحناتك فقط'
            : 'حاويات قياسية مسجلة',
      value: totalContainers,
      to: scopeMode === 'public' ? '/tracking' : '/containers',
      tone: 'info',
      restrictedToPublic: scopeMode === 'public',
    },
    {
      id: 'cargo_volume_mt',
      labelEn: 'Cargo Volume (MT)',
      labelAr: 'حجم البضائع (طن)',
      sublabelEn:
        scopeMode === 'public'
          ? 'Commercial tonnage private'
          : `Gross weight · ${dateRange.toUpperCase()}`,
      sublabelAr:
        scopeMode === 'public'
          ? 'الأوزان التجارية خاصة'
          : `الوزن الإجمالي · ${dateRange.toUpperCase()}`,
      value: cargoVolumeMt,
      decimals: 1,
      unitEn: 'MT',
      unitAr: 'طن',
      to: scopeMode === 'public' ? '/portal' : '/cargo-items',
      tone: 'nominal',
      restrictedToPublic: scopeMode === 'public',
    },
    {
      id: 'pending_clearance',
      labelEn: 'Pending Clearance',
      labelAr: 'قيد التخليص الجمركي',
      sublabelEn:
        scopeMode === 'public'
          ? 'Staff & trader access only'
          : 'Holds, inspection & dues',
      sublabelAr:
        scopeMode === 'public'
          ? 'متاح للطاقم والتجار فقط'
          : 'حجز ومعاينة وسداد رسوم',
      value: pendingClearance,
      to: scopeMode === 'public' ? '/portal' : '/clearance',
      tone: pendingClearance > 0 ? 'warning' : 'nominal',
      restrictedToPublic: scopeMode === 'public',
    },
    {
      id: 'active_traders',
      labelEn: 'Active Traders',
      labelAr: 'التجار النشطون',
      sublabelEn:
        scopeMode === 'trader'
          ? 'Your verified trading entity'
          : scopeMode === 'public'
            ? 'Partner directory private'
            : 'Verified importers & consignees',
      sublabelAr:
        scopeMode === 'trader'
          ? 'كيانك التجاري المعتمد'
          : scopeMode === 'public'
            ? 'سجل التجار خاص'
            : 'مستوردون ومصدرون معتمدون',
      value: activeTraders,
      to: scopeMode === 'public' ? '/portal' : '/traders',
      tone: 'neutral',
      restrictedToPublic: scopeMode === 'public',
    },
    {
      id: 'available_berths',
      labelEn: 'Available Berths',
      labelAr: 'الأرصفة المتاحة',
      sublabelEn: `Out of ${berths.length} total quays`,
      sublabelAr: `من إجمالي ${berths.length} أرصفة`,
      value: availableBerths,
      to: '/berths',
      tone: availableBerths > 0 ? 'nominal' : 'warning',
    },
  ];

  // 3. Recharts Dataset 1: Arrivals vs Departures (responsive to dateRange & role)
  const scaleFactor = scopeMode === 'trader' ? 0.35 : scopeMode === 'public' ? 0.85 : 1;
  const currentArrivals = Math.max(1, scopedPortCalls.length);
  const currentDepartures = Math.max(1, liveDeparted + Math.round(vesselsAlongside * 0.6));

  let arrivalsVsDepartures: ArrivalsDeparturesPoint[];
  if (dateRange === '7d') {
    arrivalsVsDepartures = [
      { key: 'd1', labelEn: 'Dec 06', labelAr: '06 ديسمبر', arrivals: Math.round(3 * scaleFactor), departures: Math.round(2 * scaleFactor) },
      { key: 'd2', labelEn: 'Dec 07', labelAr: '07 ديسمبر', arrivals: Math.round(4 * scaleFactor), departures: Math.round(3 * scaleFactor) },
      { key: 'd3', labelEn: 'Dec 08', labelAr: '08 ديسمبر', arrivals: Math.round(2 * scaleFactor), departures: Math.round(4 * scaleFactor) },
      { key: 'd4', labelEn: 'Dec 09', labelAr: '09 ديسمبر', arrivals: Math.round(5 * scaleFactor), departures: Math.round(3 * scaleFactor) },
      { key: 'd5', labelEn: 'Dec 10', labelAr: '10 ديسمبر', arrivals: Math.round(3 * scaleFactor), departures: Math.round(2 * scaleFactor) },
      { key: 'd6', labelEn: 'Dec 11', labelAr: '11 ديسمبر', arrivals: Math.round(4 * scaleFactor), departures: Math.round(3 * scaleFactor) },
      { key: 'd7', labelEn: 'Dec 12', labelAr: '12 ديسمبر', arrivals: currentArrivals, departures: currentDepartures },
    ];
  } else if (dateRange === '30d') {
    arrivalsVsDepartures = [
      { key: 'w1', labelEn: 'Wk 47', labelAr: 'أسبوع 47', arrivals: Math.round(14 * scaleFactor), departures: Math.round(12 * scaleFactor) },
      { key: 'w2', labelEn: 'Wk 48', labelAr: 'أسبوع 48', arrivals: Math.round(18 * scaleFactor), departures: Math.round(15 * scaleFactor) },
      { key: 'w3', labelEn: 'Wk 49', labelAr: 'أسبوع 49', arrivals: Math.round(16 * scaleFactor), departures: Math.round(17 * scaleFactor) },
      { key: 'w4', labelEn: 'Wk 50', labelAr: 'أسبوع 50', arrivals: Math.round(15 * scaleFactor) + currentArrivals, departures: Math.round(11 * scaleFactor) + currentDepartures },
    ];
  } else if (dateRange === '90d') {
    arrivalsVsDepartures = [
      { key: 'm1', labelEn: 'Oct 2026', labelAr: 'أكتوبر 2026', arrivals: Math.round(48 * scaleFactor), departures: Math.round(45 * scaleFactor) },
      { key: 'm2', labelEn: 'Nov 2026', labelAr: 'نوفمبر 2026', arrivals: Math.round(56 * scaleFactor), departures: Math.round(52 * scaleFactor) },
      { key: 'm3', labelEn: 'Dec 2026', labelAr: 'ديسمبر 2026', arrivals: Math.round(32 * scaleFactor) + currentArrivals, departures: Math.round(27 * scaleFactor) + currentDepartures },
    ];
  } else {
    arrivalsVsDepartures = [
      { key: 'm1', labelEn: 'Jul 2026', labelAr: 'يوليو 2026', arrivals: Math.round(44 * scaleFactor), departures: Math.round(41 * scaleFactor) },
      { key: 'm2', labelEn: 'Aug 2026', labelAr: 'أغسطس 2026', arrivals: Math.round(49 * scaleFactor), departures: Math.round(47 * scaleFactor) },
      { key: 'm3', labelEn: 'Sep 2026', labelAr: 'سبتمبر 2026', arrivals: Math.round(51 * scaleFactor), departures: Math.round(48 * scaleFactor) },
      { key: 'm4', labelEn: 'Oct 2026', labelAr: 'أكتوبر 2026', arrivals: Math.round(48 * scaleFactor), departures: Math.round(45 * scaleFactor) },
      { key: 'm5', labelEn: 'Nov 2026', labelAr: 'نوفمبر 2026', arrivals: Math.round(56 * scaleFactor), departures: Math.round(52 * scaleFactor) },
      { key: 'm6', labelEn: 'Dec 2026', labelAr: 'ديسمبر 2026', arrivals: Math.round(32 * scaleFactor) + currentArrivals, departures: Math.round(27 * scaleFactor) + currentDepartures },
    ];
  }

  // 4. Recharts Dataset 2: Cargo Volume & Handling Trends (MT + TEUs)
  const baseLiveMt = scopeMode === 'public' ? 12400 : Math.max(40, Math.round(liveCargoMt));
  const baseLiveTeu = scopeMode === 'public' ? 680 : scopeMode === 'trader' ? Math.max(3, liveContainers) : Math.max(5, liveContainers * 145);

  let cargoVolumeTrends: CargoTrendPoint[];
  if (dateRange === '7d') {
    cargoVolumeTrends = [
      { key: 'd1', labelEn: 'Dec 06', labelAr: '06 ديسمبر', volumeMt: Math.round(baseLiveMt * 0.62), teus: Math.round(baseLiveTeu * 0.58) },
      { key: 'd2', labelEn: 'Dec 07', labelAr: '07 ديسمبر', volumeMt: Math.round(baseLiveMt * 0.74), teus: Math.round(baseLiveTeu * 0.71) },
      { key: 'd3', labelEn: 'Dec 08', labelAr: '08 ديسمبر', volumeMt: Math.round(baseLiveMt * 0.54), teus: Math.round(baseLiveTeu * 0.65) },
      { key: 'd4', labelEn: 'Dec 09', labelAr: '09 ديسمبر', volumeMt: Math.round(baseLiveMt * 0.88), teus: Math.round(baseLiveTeu * 0.92) },
      { key: 'd5', labelEn: 'Dec 10', labelAr: '10 ديسمبر', volumeMt: Math.round(baseLiveMt * 0.69), teus: Math.round(baseLiveTeu * 0.78) },
      { key: 'd6', labelEn: 'Dec 11', labelAr: '11 ديسمبر', volumeMt: Math.round(baseLiveMt * 0.91), teus: Math.round(baseLiveTeu * 0.86) },
      { key: 'd7', labelEn: 'Dec 12', labelAr: '12 ديسمبر', volumeMt: baseLiveMt, teus: baseLiveTeu },
    ];
  } else if (dateRange === '30d') {
    cargoVolumeTrends = [
      { key: 'w1', labelEn: 'Wk 47', labelAr: 'أسبوع 47', volumeMt: Math.round(baseLiveMt * 1.15), teus: Math.round(baseLiveTeu * 1.2) },
      { key: 'w2', labelEn: 'Wk 48', labelAr: 'أسبوع 48', volumeMt: Math.round(baseLiveMt * 1.38), teus: Math.round(baseLiveTeu * 1.45) },
      { key: 'w3', labelEn: 'Wk 49', labelAr: 'أسبوع 49', volumeMt: Math.round(baseLiveMt * 1.24), teus: Math.round(baseLiveTeu * 1.31) },
      { key: 'w4', labelEn: 'Wk 50', labelAr: 'أسبوع 50', volumeMt: Math.round(baseLiveMt * 1.49), teus: Math.round(baseLiveTeu * 1.54) },
    ];
  } else if (dateRange === '90d') {
    cargoVolumeTrends = [
      { key: 'm1', labelEn: 'Oct 2026', labelAr: 'أكتوبر 2026', volumeMt: Math.round(baseLiveMt * 3.1), teus: Math.round(baseLiveTeu * 3.2) },
      { key: 'm2', labelEn: 'Nov 2026', labelAr: 'نوفمبر 2026', volumeMt: Math.round(baseLiveMt * 3.7), teus: Math.round(baseLiveTeu * 3.6) },
      { key: 'm3', labelEn: 'Dec 2026', labelAr: 'ديسمبر 2026', volumeMt: Math.round(baseLiveMt * 2.4), teus: Math.round(baseLiveTeu * 2.5) },
    ];
  } else {
    cargoVolumeTrends = [
      { key: 'm1', labelEn: 'Jul 2026', labelAr: 'يوليو 2026', volumeMt: Math.round(baseLiveMt * 2.7), teus: Math.round(baseLiveTeu * 2.9) },
      { key: 'm2', labelEn: 'Aug 2026', labelAr: 'أغسطس 2026', volumeMt: Math.round(baseLiveMt * 3.0), teus: Math.round(baseLiveTeu * 3.1) },
      { key: 'm3', labelEn: 'Sep 2026', labelAr: 'سبتمبر 2026', volumeMt: Math.round(baseLiveMt * 3.3), teus: Math.round(baseLiveTeu * 3.4) },
      { key: 'm4', labelEn: 'Oct 2026', labelAr: 'أكتوبر 2026', volumeMt: Math.round(baseLiveMt * 3.1), teus: Math.round(baseLiveTeu * 3.2) },
      { key: 'm5', labelEn: 'Nov 2026', labelAr: 'نوفمبر 2026', volumeMt: Math.round(baseLiveMt * 3.7), teus: Math.round(baseLiveTeu * 3.6) },
      { key: 'm6', labelEn: 'Dec 2026', labelAr: 'ديسمبر 2026', volumeMt: Math.round(baseLiveMt * 2.4), teus: Math.round(baseLiveTeu * 2.5) },
    ];
  }

  // 5. Recharts Dataset 3: Berth Utilization %
  const rangeBerthShift =
    dateRange === '7d' ? 0 : dateRange === '30d' ? -4 : dateRange === '90d' ? -7 : -9;
  const terminalMap = new Map(raw.terminals.map((t) => [t.id, t]));
  const berthUtilization: BerthUtilizationPoint[] = berths.map((b) => {
    const term = terminalMap.get(b.terminalId);
    const basePct =
      b.status === 'occupied'
        ? Math.min(96, (term?.currentUtilizationPercent ?? 78) + 12)
        : b.status === 'reserved'
          ? 64
          : b.status === 'maintenance'
            ? 12
            : 22;
    const adjusted = Math.max(8, Math.min(98, basePct + rangeBerthShift));
    return {
      berthId: b.id,
      berthCode: b.code,
      terminalCode: b.terminalCode,
      nameEn: b.nameEn,
      nameAr: b.nameAr,
      utilizationPct: adjusted,
      status: b.status,
      maxDraftMeters: b.maxDraftMeters,
      vesselName: b.currentVesselName,
    };
  });

  // 6. Recharts Dataset 4: Cargo Categories & Shipment Status Distribution
  const catBuckets = new Map<string, { count: number; weightMt: number }>();
  for (const item of cargoItems) {
    const prev = catBuckets.get(item.category) ?? { count: 0, weightMt: 0 };
    catBuckets.set(item.category, {
      count: prev.count + 1,
      weightMt: roundOne(prev.weightMt + item.grossWeightKg / 1000),
    });
  }
  const totalCatWeight = Array.from(catBuckets.values()).reduce((a, b) => a + b.weightMt, 0) || 1;
  const cargoCategories: CategoryDistributionPoint[] = Array.from(catBuckets.entries())
    .map(([key, val]) => {
      const labels = CATEGORY_LABELS[key] ?? { en: key, ar: key };
      return {
        key,
        labelEn: labels.en,
        labelAr: labels.ar,
        count: val.count,
        weightMt: val.weightMt,
        sharePct: Math.round((val.weightMt / totalCatWeight) * 100),
      };
    })
    .sort((a, b) => b.weightMt - a.weightMt);

  const statusBuckets = new Map<string, number>();
  for (const shp of shipments) {
    statusBuckets.set(shp.status, (statusBuckets.get(shp.status) ?? 0) + 1);
  }
  const shipmentStatuses: ShipmentStatusPoint[] = Array.from(statusBuckets.entries()).map(
    ([status, count]) => {
      const labels = SHIPMENT_STATUS_LABELS[status] ?? { en: status, ar: status };
      return {
        status,
        labelEn: labels.en,
        labelAr: labels.ar,
        count,
      };
    }
  );

  // 7. Recharts Dataset 5: Imports by Country of Origin & Top Shipping Lines
  const originMap = new Map<
    string,
    { weightMt: number; valueUsd: number; shipments: Set<string> }
  >();
  for (const item of cargoItems) {
    const code = item.countryOfOriginCode || 'AE';
    const prev = originMap.get(code) ?? { weightMt: 0, valueUsd: 0, shipments: new Set<string>() };
    prev.weightMt = roundOne(prev.weightMt + item.grossWeightKg / 1000);
    prev.valueUsd += item.declaredValueUsd;
    prev.shipments.add(item.shipmentId);
    originMap.set(code, prev);
  }
  const originScale = dateRange === '7d' ? 1 : dateRange === '30d' ? 2.4 : dateRange === '90d' ? 6.2 : 11.4;
  const importsByOrigin: OriginImportPoint[] = Array.from(originMap.entries())
    .map(([countryCode, val]) => {
      const names = COUNTRY_NAMES[countryCode] ?? { en: countryCode, ar: countryCode };
      return {
        countryCode,
        labelEn: names.en,
        labelAr: names.ar,
        weightMt: roundOne(val.weightMt * originScale),
        valueUsd: Math.round(val.valueUsd * originScale),
        shipmentsCount: val.shipments.size,
      };
    })
    .sort((a, b) => b.weightMt - a.weightMt);

  // Top shipping lines computed from scoped vessels + port calls
  const lineMap = new Map<
    string,
    { nameEn: string; nameAr: string; vesselCalls: number; teuShare: number; cargoMt: number }
  >();
  const orgById = new Map(raw.organizations.map((o) => [o.id, o]));
  for (const v of scopedVessels) {
    const org = v.operatorOrgId ? orgById.get(v.operatorOrgId) : undefined;
    const key = v.operatorOrgId ?? v.carrierName;
    const calls = scopedPortCalls.filter((pc) => pc.vesselId === v.id);
    const callMt = calls.reduce(
      (sum, pc) => sum + (pc.cargoToDischargeMt || 0) + (pc.cargoToLoadMt || 0),
      0
    );
    const callTeu = calls.reduce(
      (sum, pc) => sum + (pc.containersToDischarge || 0) + (pc.containersToLoad || 0),
      0
    );
    const existing = lineMap.get(key) ?? {
      nameEn: org?.nameEn ?? v.carrierName,
      nameAr: org?.nameAr ?? v.carrierName,
      vesselCalls: 0,
      teuShare: 0,
      cargoMt: 0,
    };
    existing.vesselCalls += Math.max(1, calls.length);
    existing.teuShare += callTeu;
    existing.cargoMt += callMt;
    lineMap.set(key, existing);
  }
  const lineScale = dateRange === '7d' ? 1 : dateRange === '30d' ? 3 : dateRange === '90d' ? 8 : 14;
  const topShippingLines: ShippingLinePoint[] = Array.from(lineMap.entries())
    .map(([id, val]) => ({
      id,
      nameEn: val.nameEn.replace(' (Sim)', ''),
      nameAr: val.nameAr.replace(' (محاكاة)', ''),
      vesselCalls: val.vesselCalls * (dateRange === '7d' ? 1 : lineScale),
      teuShare: val.teuShare * lineScale,
      cargoMt: Math.round(val.cargoMt * lineScale),
    }))
    .sort((a, b) => b.cargoMt - a.cargoMt);

  // 8. Operational Activity Feed
  let activityFeed: OperationalFeedItem[] = [];
  if (
    (session.role === UserRole.SUPER_ADMIN || session.role === UserRole.PORT_ADMIN) &&
    raw.auditLogs.length > 0
  ) {
    activityFeed = raw.auditLogs.map((log) => ({
      id: log.id,
      timestamp: log.timestamp,
      actorName: log.actorName,
      reference: log.entityReference,
      summaryEn: log.summaryEn,
      summaryAr: log.summaryAr,
      severity:
        log.severity === 'critical'
          ? 'critical'
          : log.severity === 'warning'
            ? 'warning'
            : 'info',
      targetRoute:
        log.entityType === 'port_call'
          ? '/port-calls'
          : log.entityType === 'clearance_workflow'
            ? '/clearance'
            : '/admin/audit',
    }));
  } else if (scopeMode === 'trader') {
    const clearanceEvents: OperationalFeedItem[] = clearanceWorkflows.map((cw) => ({
      id: `feed-${cw.id}`,
      timestamp: cw.updatedAt,
      actorName: cw.consigneeNameEn,
      reference: cw.referenceCode,
      summaryEn:
        cw.holdReasonEn ??
        `Clearance ${cw.referenceCode} (${cw.billOfLadingNumber}) is in ${cw.status.replace('_', ' ')} stage.`,
      summaryAr:
        cw.holdReasonAr ??
        `معاملة التخليص ${cw.referenceCode} (${cw.billOfLadingNumber}) في مرحلة ${cw.status}.`,
      severity: cw.status === 'on_hold' ? 'warning' : cw.status === 'approved' ? 'nominal' : 'info',
      targetRoute: '/clearance',
    }));
    const docEvents: OperationalFeedItem[] = raw.documents
      .filter((d) => d.organizationId === traderOrgId)
      .map((d) => ({
        id: `feed-${d.id}`,
        timestamp: d.updatedAt,
        actorName: d.uploadedByName,
        reference: d.documentNumber,
        summaryEn: `${d.titleEn} · Status: ${d.status.replace('_', ' ')}`,
        summaryAr: `${d.titleAr} · الحالة: ${d.status}`,
        severity: d.status === 'verified' ? 'nominal' : 'info',
        targetRoute: '/documents',
      }));
    activityFeed = [...clearanceEvents, ...docEvents];
  } else if (scopeMode === 'public') {
    activityFeed = raw.publicTracking
      .filter((p) => p.publicTrackingApproved)
      .map((p) => ({
        id: `feed-${p.id}`,
        timestamp: p.updatedAt,
        actorName: p.terminalCode ?? 'Port of Aden',
        reference: p.trackingCode,
        summaryEn: `${p.vesselName ?? p.trackingCode} — ${p.milestoneStatusEn}`,
        summaryAr: `${p.vesselName ?? p.trackingCode} — ${p.milestoneStatusAr}`,
        severity: 'info' as const,
        targetRoute: '/portal',
      }));
  } else {
    // Non-admin internal staff operational feed synthesized from live port calls & clearances
    const callItems: OperationalFeedItem[] = portCalls.map((pc) => ({
      id: `feed-${pc.id}`,
      timestamp: pc.atb ?? pc.ata ?? pc.eta,
      actorName: pc.agentNameEn,
      reference: pc.callReference,
      summaryEn: `${pc.vesselName} (${pc.terminalCode}${pc.berthCode ? ` · ${pc.berthCode}` : ''}) — ${pc.status.replace('_', ' ')}`,
      summaryAr: `${pc.vesselName} (${pc.terminalCode}${pc.berthCode ? ` · ${pc.berthCode}` : ''}) — ${pc.status}`,
      severity: pc.status === 'working_cargo' ? 'nominal' : 'info',
      targetRoute: '/port-calls',
    }));
    const clrItems: OperationalFeedItem[] = clearanceWorkflows.map((cw) => ({
      id: `feed-${cw.id}`,
      timestamp: cw.updatedAt,
      actorName: cw.consigneeNameEn,
      reference: cw.referenceCode,
      summaryEn:
        cw.holdReasonEn ?? `Clearance ${cw.referenceCode} awaiting ${cw.currentStepKey.replace('_', ' ')}`,
      summaryAr: cw.holdReasonAr ?? `المعاملة ${cw.referenceCode} قيد الإجراء`,
      severity: cw.status === 'on_hold' ? 'warning' : cw.status === 'approved' ? 'nominal' : 'info',
      targetRoute: '/clearance',
    }));
    activityFeed = [...clrItems, ...callItems];
  }
  activityFeed.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  // 9. Tabs: Upcoming Arrivals, Scheduled Berth Assignments, Pending Clearances
  const voyageById = new Map(voyages.map((v) => [v.id, v]));
  const upcomingArrivals: UpcomingArrivalRow[] = scopedPortCalls
    .filter((pc) => pc.status !== 'departed' && pc.status !== 'cancelled')
    .sort((a, b) => a.eta.localeCompare(b.eta))
    .map((pc) => {
      const voy = voyageById.get(pc.voyageId);
      return {
        id: pc.id,
        callReference: pc.callReference,
        vesselName: pc.vesselName,
        voyageNumber: pc.voyageNumber,
        originEn: voy?.originPortNameEn ?? 'Red Sea Corridor',
        originAr: voy?.originPortNameAr ?? 'ممر البحر الأحمر',
        terminalCode: pc.terminalCode,
        berthCode: pc.berthCode,
        eta: pc.eta,
        arrivalDraftMeters: pc.arrivalDraftMeters,
        status: pc.status,
      };
    });

  const berthAssignments: BerthAssignmentRow[] = berths.map((b) => ({
    id: b.id,
    berthCode: b.code,
    terminalCode: b.terminalCode,
    nameEn: b.nameEn,
    nameAr: b.nameAr,
    status: b.status,
    maxDraftMeters: b.maxDraftMeters,
    gantryCranesCount: b.gantryCranesCount,
    currentVesselName: b.currentVesselName,
    nextAvailableAt: b.nextAvailableAt,
  }));

  const pendingClearances: PendingClearanceRow[] = clearanceWorkflows
    .filter((cw) => cw.status !== 'approved' && cw.status !== 'released')
    .map((cw) => ({
      id: cw.id,
      referenceCode: cw.referenceCode,
      billOfLadingNumber: cw.billOfLadingNumber,
      consigneeNameEn: cw.consigneeNameEn,
      consigneeNameAr: cw.consigneeNameAr,
      status: cw.status,
      priority: cw.priority,
      totalPayableUsd: cw.totalPayableUsd,
      isPaid: cw.isPaid,
      holdReasonEn: cw.holdReasonEn,
      holdReasonAr: cw.holdReasonAr,
    }));

  // 10. Recent Vessels Operational Table
  const callByVesselId = new Map(scopedPortCalls.map((pc) => [pc.vesselId, pc]));
  const recentVessels: RecentVesselRow[] = scopedVessels.map((v) => {
    const call = callByVesselId.get(v.id);
    return {
      id: v.id,
      imoNumber: v.imoNumber,
      name: v.name,
      nameAr: v.nameAr,
      type: v.type,
      carrierName: v.carrierName,
      maxDraftMeters: v.maxDraftMeters,
      lengthOverallMeters: v.lengthOverallMeters,
      status: v.status,
      berthCode: call?.berthCode,
      speedKnots: v.speedKnots,
    };
  });

  // Suppress unused warning when PORT_TO_COUNTRY is referenced in helpers
  void PORT_TO_COUNTRY;

  return {
    scopeMode,
    kpis,
    arrivalsVsDepartures,
    cargoVolumeTrends,
    berthUtilization,
    cargoCategories,
    shipmentStatuses,
    importsByOrigin,
    topShippingLines,
    activityFeed,
    upcomingArrivals,
    berthAssignments,
    pendingClearances,
    recentVessels,
  };
}
