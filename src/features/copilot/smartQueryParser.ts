import type {
  CargoCategory,
  VesselOperationalStatus,
  VesselType,
} from '../../types/database';
import type {
  CopilotConversationContext,
  CopilotIntent,
  InlandDestinationId,
} from './copilotTypes';
import {
  detectCargoCategoryFromQuery,
  detectContainerSizeFromQuery,
  detectDestinationFromQuery,
  detectWeightMtFromQuery,
} from './freightEstimator';

export interface ParsedSmartQuery {
  raw: string;
  normalized: string;
  /** Explicit identifiers extracted from text */
  containerNumber?: string;
  billOfLading?: string;
  shipmentRef?: string;
  manifestNumber?: string;
  clearanceRef?: string;
  imoNumber?: string;
  berthCode?: string;
  terminalCode?: string;
  /** Domain attribute filters */
  vesselTypeFilter?: VesselType;
  vesselStatusFilter?: VesselOperationalStatus;
  clearanceStatusFilter?: 'on_hold' | 'under_inspection' | 'awaiting_payment' | 'approved' | 'released';
  cargoCategory?: CargoCategory;
  destinationId?: InlandDestinationId;
  containerSize?: '20ft' | '40ft';
  weightMt?: number;
  isReeferMentioned: boolean;
  isHazmatMentioned: boolean;
  /** Intent & conversational signals */
  asksFreight: boolean;
  asksFleet: boolean;
  asksVoyages: boolean;
  asksBerths: boolean;
  asksTerminals: boolean;
  asksWarehouses: boolean;
  asksManifests: boolean;
  asksShipments: boolean;
  asksContainers: boolean;
  asksTracking: boolean;
  asksClearance: boolean;
  asksDeliveryOrders: boolean;
  asksTraders: boolean;
  asksShippingCompanies: boolean;
  asksAgents: boolean;
  asksAnalytics: boolean;
  asksReports: boolean;
  asksAdminAudit: boolean;
  asksGreetingOrHelp: boolean;
  isFollowUp: boolean;
}

const ARABIC_DIGITS_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

/**
 * Normalizes Arabic & English text so diacritics, alef/ta-marbuta variants,
 * and Eastern Arabic numerals match deterministically.
 */
export function normalizeQueryText(raw: string): string {
  return raw
    .trim()
    .replace(/[٠-٩]/g, (d) => ARABIC_DIGITS_MAP[d] ?? d)
    .replace(/[\u064B-\u065F\u0670]/g, '') // Strip Arabic harakat/diacritics
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase();
}

function detectVesselTypeFilter(norm: string): VesselType | undefined {
  if (/(container ship|container vessel|boxship|سفينه حاويات|سفن الحاويات|سفن حاويات)/i.test(norm)) {
    return 'container';
  }
  if (/(oil tanker|tanker|crude|product tanker|ناقله نفط|ناقلات النفط|ناقلات نفط|ناقله بترول)/i.test(norm)) {
    return 'oil_tanker';
  }
  if (/(bulk carrier|bulker|grain ship|ناقله صب|بضائع صب|ناقلات الصب|سفن صب)/i.test(norm)) {
    return 'bulk_carrier';
  }
  if (/(general cargo|breakbulk|بضائع عامه|سفينه بضائع)/i.test(norm)) {
    return 'general_cargo';
  }
  if (/(ro-ro|roro|roll-on|دحرجه|رورو)/i.test(norm)) {
    return 'roro';
  }
  if (/(lpg|lng|gas carrier|غاز مسال|ناقله غاز)/i.test(norm)) {
    return 'lpg_carrier';
  }
  return undefined;
}

function detectVesselStatusFilter(norm: string): VesselOperationalStatus | undefined {
  if (/(anchorage|anchored|waiting|at anchor|المخطاف|في المخطاف|تنتظر الرسو|مخطاف)/i.test(norm)) {
    return 'anchorage';
  }
  if (/(approaching|inbound|arriving|تقترب|قادمه|في القناه)/i.test(norm)) {
    return 'approaching';
  }
  if (/(berthed|at quay|alongside|راسيه|علي الرصيف|متراكيه)/i.test(norm)) {
    return 'berthed';
  }
  if (/(cargo ops|discharging|loading|working cargo|تفريغ|تحميل|عمليات الشحن)/i.test(norm)) {
    return 'cargo_ops';
  }
  if (/(en route|en_route|at sea|في الطريق|في البحر)/i.test(norm)) {
    return 'en_route';
  }
  if (/(departing|sailing|مغادره|تغادر)/i.test(norm)) {
    return 'departing';
  }
  return undefined;
}

function detectClearanceStatusFilter(
  norm: string
): ParsedSmartQuery['clearanceStatusFilter'] {
  if (/(on hold|customs hold|blocked|held|موقوف|قيد جمركي|محجوز)/i.test(norm)) {
    return 'on_hold';
  }
  if (/(under inspection|physical inspection|inspection|تفتيش|معاينه|قيد الفحص)/i.test(norm)) {
    return 'under_inspection';
  }
  if (/(awaiting payment|unpaid|pending payment|due|بانتظار السداد|غير مسدد|سداد الرسوم)/i.test(norm)) {
    return 'awaiting_payment';
  }
  if (/(released|delivery order|gate out|مفرج|اذن تسليم|تم الافراج)/i.test(norm)) {
    return 'released';
  }
  if (/(approved|cleared|مخلص|تم التخليص|مفرج جمركيا)/i.test(norm)) {
    return 'approved';
  }
  return undefined;
}

function detectTerminalCode(norm: string): string | undefined {
  if (/\bact\b|aden container terminal|caltex|محطه عدن للحاويات|كالتكس/i.test(norm)) {
    return 'ACT';
  }
  if (/\bmw\b|ma'alla|maalla|المعلا|رصيف المعلا/i.test(norm)) {
    return 'MW';
  }
  if (/\boh\b|oil harbour|oil harbor|little aden|ميناء الزيت|البريقه/i.test(norm)) {
    return 'OH';
  }
  return undefined;
}

export function parseSmartQuery(
  rawQuery: string,
  prevContext?: CopilotConversationContext
): ParsedSmartQuery {
  const raw = rawQuery.trim();
  const normalized = normalizeQueryText(raw);

  const isoMatch = raw.match(/\b([A-Z]{4}\s?\d{7})\b/i);
  const containerNumber = isoMatch ? isoMatch[1].replace(/\s+/g, '').toUpperCase() : undefined;

  const blMatch = raw.match(/\b(BL-[A-Z0-9-]+)\b/i);
  const billOfLading = blMatch ? blMatch[1].toUpperCase() : undefined;

  const shpMatch = raw.match(/\b(SHP-[A-Z0-9-]+)\b/i);
  const shipmentRef = shpMatch ? shpMatch[1].toUpperCase() : undefined;

  const mnfMatch = raw.match(/\b(MNF-[A-Z0-9-]+)\b/i);
  const manifestNumber = mnfMatch ? mnfMatch[1].toUpperCase() : undefined;

  const clrMatch = raw.match(/\b(CLR-[A-Z0-9-]+)\b/i);
  const clearanceRef = clrMatch ? clrMatch[1].toUpperCase() : undefined;

  const imoMatch = raw.match(/\b(?:IMO\s*#?\s*)?(\d{7})\b/i);
  const imoNumber = imoMatch ? imoMatch[1] : undefined;

  const berthMatch = raw.match(/\b((?:ACT|MW|OH)-B\d+)\b/i);
  const berthCode = berthMatch ? berthMatch[1].toUpperCase() : undefined;

  const terminalCode = detectTerminalCode(normalized);
  const vesselTypeFilter = detectVesselTypeFilter(normalized);
  const vesselStatusFilter = detectVesselStatusFilter(normalized);
  const clearanceStatusFilter = detectClearanceStatusFilter(normalized);
  const cargoCategory = detectCargoCategoryFromQuery(raw);
  const destinationId = detectDestinationFromQuery(raw);
  const containerSize = detectContainerSizeFromQuery(raw);
  const weightMt = detectWeightMtFromQuery(raw);

  const isReeferMentioned = /(reefer|refrigerated|cold chain|cold-chain|chilled|frozen|مبرد|تبريد|ثلاجه|20rf|40rf)/i.test(
    normalized
  );
  const isHazmatMentioned = /(hazmat|hazardous|dangerous goods|imdg|chemical|flammable|مواد خطره|خطر|كيماو|كيميائ)/i.test(
    normalized
  );

  const asksFreight =
    /(freight|transport|inland|truck|haulage|cost|quote|fee|fees|tariff|estimate|price|deliver|delivery cost|how much|sana'a|sanaa|taiz|mukalla|تكلفه|نقل|شحن بري|تسعير|رسوم النقل|صنعاء|تعز|المكلا|تقدير|كم يكلف|كم التكلفه|توصيل)/i.test(
      normalized
    );

  const asksVoyages =
    /(voyage|voyages|itinerary|rotation|sailing schedule|vessel schedule|eta|etd|رحله|رحلات|جدول الرحلات|خط السير|مواعيد الوصول|مواعيد المغادره)/i.test(
      normalized
    );

  const asksTerminals =
    /(terminal|terminals|quay capacity|act terminal|ma'alla|maalla|oil harbour|oil harbor|محطه|محطات|محطه عدن|رصيف المعلا|ميناء الزيت|طاقه المحطات)/i.test(
      normalized
    );

  const asksWarehouses =
    /(warehouse|warehouses|storage|shed|silo|cold storage|bonded yard|yard capacity|مستودع|مستودعات|مخزن|مخازن|صوامع|صومعه|ساحه التخزين|تخزين)/i.test(
      normalized
    );

  const asksBerths =
    /(available berth|free berth|open berth|berth capacity|quay allocation|berths|which berth|assign berth|berth|الارصفه المتاحه|رصيف متاح|الارصفه الفارغه|حاله الارصفه|تخصيص رصيف|الارصفه|رصيف)/i.test(
      normalized
    );

  const asksFleet =
    /(how many vessel|how many ship|vessels in port|ships in port|vessel breakdown|fleet|in port|vessel status|list vessel|show vessel|all vessel|active vessel|origin port|flag state|كم عدد السفن|السفن في الميناء|السفن الحاليه|توزيع السفن|اسطول|قائمه السفن|جميع السفن|حاله السفن|السفن الراسيه|السفن في المخطاف)/i.test(
      normalized
    );

  const asksManifests =
    /(manifest|manifests|cargo list|import manifest|export manifest|منافيست|بيان الشحن|بيانات الشحن|قائمه الشحن|قوائم الشحن)/i.test(
      normalized
    ) || Boolean(manifestNumber);

  const asksShipments =
    /(shipment|shipments|consignment|bill of lading|\bb\/l\b|cargo|شحنه|شحنات|بوليصه|بوالص|بضاعه|البضاعه|بضائع)/i.test(
      normalized
    ) || Boolean(billOfLading || shipmentRef);

  const asksContainers =
    /(container|containers|\bteu\b|reefer|iso box|yard slot|حاويه|حاويات)/i.test(normalized) ||
    Boolean(containerNumber);

  const asksTracking =
    /(track|tracking|trace|locate|where is|find my|cargo status|shipment status|تتبع|تتبع البضاعه|تتبع بضاعه|تتبع شحنه|تتبع الشحنه|تتبع حاويه|تتبع الحاويه|تتبع بوليصه|اين شحنتي|اين حاويتي|اين بضاعتي|حاله الشحنه|حاله البضاعه)/i.test(
      normalized
    );

  const asksDeliveryOrders =
    /(delivery order|gate out|gate-out|release order|اذن تسليم|اذونات التسليم|اذن التسليم|بوابه الخروج)/i.test(
      normalized
    );

  const asksClearance =
    /(clearance|customs|hold|inspection|delivery order|duty|duties|demurrage|release|تخليص|جمرك|جمارك|معاينه|تفتيش|موقوف|اذن تسليم|رسوم جمركيه|ارضيات|افراج)/i.test(
      normalized
    ) || Boolean(clearanceRef);

  const asksTraders =
    /(trader|traders|importer|importers|exporter|exporters|consignee|kyc|تاجر|تجار|مستورد|مستوردين|مصدر|مصدرين|المرسل اليه)/i.test(
      normalized
    );

  const asksShippingCompanies =
    /(shipping line|shipping lines|shipping compan|carrier|carriers|maersk|msc line|cma cgm|شركه ملاحه|شركات الملاحه|خط ملاحي|الخطوط الملاحيه|الناقل البحري)/i.test(
      normalized
    );

  const asksAgents =
    /(agent|agents|broker|brokers|customs broker|freight forwarder|agency|وكيل|وكلاء|وكيل ملاحي|مخلص جمركي|مخلصين|وكاله ملاحيه)/i.test(
      normalized
    );

  const asksAnalytics =
    /(analytics|chart|charts|kpi|kpis|throughput|dwell time|statistics|stats|trend|trends|performance|dashboard metrics|تحليلات|احصائيات|مؤشرات|الاداء|معدل البقاء|رسوم بيانيه)/i.test(
      normalized
    );

  const asksReports =
    /(report|reports|financial report|revenue report|shift summary|export csv|csv export|port dues report|تقارير|تقرير|تقرير مالي|التقارير الماليه|تصدير|ملخص الورديه)/i.test(
      normalized
    );

  const asksAdminAudit =
    /(audit|audit log|audit logs|security log|activity log|trail|admin|system settings|manage users|user management|roles matrix|rbac matrix|سجل التدقيق|سجلات التدقيق|التدقيق|الامان|سجل النشاط|اداره المستخدمين|اداره الادوار|اعدادات النظام|المسؤول)/i.test(
      normalized
    );

  const asksGreetingOrHelp =
    /^(hi|hello|hey|help|start|menu|salam|مرحبا|اهلا|السلام عليكم|هلا|مساعده|ساعدني)[!?.؟\s]*$/i.test(
      normalized
    ) ||
    /(how do i use|how to use|how does this work|how can i use|using this|use my account|use the account|use the platform|use the system|what can you do|what can i do|my role|my account|my permissions|account guide|user guide|onboarding|getting started|help me|need help|tutorial|walkthrough|كيف استخدم|كيفيه استخدام|طريقه استخدام|كيف استعمل|كيف اشتغل|شرح الاستخدام|شرح المنصه|شرح النظام|شرح الحساب|استخدام الحساب|استخدام المنصه|حسابي|صلاحياتي|ما هي صلاحياتي|دوري في النظام|ما دوري|دليل الاستخدام|ماذا يمكنك|ماذا استطيع|كيف تساعدني|مساعده في|اريد مساعده)/i.test(
      normalized
    );

  // Detect conversational follow-up (references previous container/vessel without naming a new ID)
  const hasExplicitId = Boolean(
    containerNumber || billOfLading || shipmentRef || manifestNumber || clearanceRef || imoNumber
  );
  const mentionsFollowUpPronoun =
    /(what about|how about|and to|for it|its |this container|that container|this shipment|that vessel|same container|وماذا عن|وكم الي|لها|لهذه الحاويه|لهذه الشحنه|نفس الحاويه|الي صنعاء|الي تعز|الي المكلا)/i.test(
      normalized
    );
  const isFollowUp =
    !hasExplicitId &&
    !asksGreetingOrHelp &&
    Boolean(prevContext && (prevContext.lastContainerNumber || prevContext.lastBillOfLading || prevContext.lastVesselId)) &&
    (mentionsFollowUpPronoun || (asksFreight && Boolean(destinationId) && !cargoCategory && !containerSize));

  return {
    raw,
    normalized,
    containerNumber,
    billOfLading,
    shipmentRef,
    manifestNumber,
    clearanceRef,
    imoNumber,
    berthCode,
    terminalCode,
    vesselTypeFilter,
    vesselStatusFilter,
    clearanceStatusFilter,
    cargoCategory,
    destinationId,
    containerSize,
    weightMt,
    isReeferMentioned,
    isHazmatMentioned,
    asksFreight,
    asksFleet,
    asksVoyages,
    asksBerths,
    asksTerminals,
    asksWarehouses,
    asksManifests,
    asksShipments,
    asksContainers,
    asksTracking,
    asksClearance,
    asksDeliveryOrders,
    asksTraders,
    asksShippingCompanies,
    asksAgents,
    asksAnalytics,
    asksReports,
    asksAdminAudit,
    asksGreetingOrHelp,
    isFollowUp,
  };
}

export function classifySmartIntent(
  parsed: ParsedSmartQuery,
  matchedVessel: boolean,
  matchedCargoCount: number
): CopilotIntent {
  const hasExplicitCargoId = Boolean(
    parsed.containerNumber ||
      parsed.billOfLading ||
      parsed.shipmentRef ||
      parsed.manifestNumber ||
      parsed.clearanceRef
  );
  const asksDirectory =
    parsed.asksTraders || parsed.asksShippingCompanies || parsed.asksAgents;
  const asksInfra =
    parsed.asksBerths || parsed.asksTerminals || parsed.asksWarehouses;
  const asksAnalyticsOrReports = parsed.asksAnalytics || parsed.asksReports;

  const asksCargoOrTracking =
    parsed.asksTracking ||
    parsed.asksShipments ||
    parsed.asksContainers ||
    parsed.asksManifests;

  if (
    parsed.asksGreetingOrHelp &&
    !hasExplicitCargoId &&
    !matchedVessel &&
    !parsed.asksFreight &&
    !parsed.asksFleet &&
    !parsed.asksVoyages &&
    !asksInfra &&
    !parsed.asksClearance &&
    !asksCargoOrTracking &&
    !asksDirectory &&
    !asksAnalyticsOrReports &&
    !parsed.asksAdminAudit
  ) {
    return 'help_overview';
  }

  if (hasExplicitCargoId && parsed.asksFreight) return 'freight_estimate';
  if (hasExplicitCargoId && parsed.asksTracking) return 'cargo_tracking';
  if (hasExplicitCargoId) return 'container_cargo_lookup';
  if (parsed.asksFreight) return 'freight_estimate';
  if (parsed.asksAdminAudit && !parsed.asksFleet && !matchedVessel) return 'admin_audit';
  if (asksAnalyticsOrReports && !parsed.asksFleet && !matchedVessel && !parsed.asksClearance) {
    return 'analytics_reports';
  }
  if (asksDirectory && !parsed.asksFleet && !matchedVessel && matchedCargoCount === 0 && !parsed.asksTracking) {
    return 'traders_directory';
  }
  if (asksInfra && !parsed.asksFleet && !matchedVessel && !parsed.asksTracking) {
    return 'berth_availability';
  }
  if (matchedVessel && !parsed.asksFleet && !parsed.asksTracking) return 'vessel_lookup';
  if (parsed.asksTracking) return 'cargo_tracking';
  if ((parsed.asksClearance || parsed.asksDeliveryOrders) && matchedCargoCount > 0) {
    return 'clearance_status';
  }
  if (parsed.cargoCategory && matchedCargoCount > 0) return 'cargo_category_lookup';
  if (
    parsed.asksFleet ||
    parsed.asksVoyages ||
    parsed.vesselTypeFilter ||
    parsed.vesselStatusFilter
  ) {
    return 'fleet_status';
  }
  if (parsed.asksClearance || parsed.asksDeliveryOrders) return 'clearance_status';
  if (matchedCargoCount > 0 || asksCargoOrTracking) {
    return 'container_cargo_lookup';
  }
  if (asksDirectory) return 'traders_directory';
  if (asksInfra) return 'berth_availability';
  if (asksAnalyticsOrReports) return 'analytics_reports';
  if (parsed.asksAdminAudit) return 'admin_audit';
  return 'help_overview';
}
