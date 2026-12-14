import type {
  CargoItem,
  ClearanceWorkflow,
  ClearanceWorkflowStatus,
  Container,
  ContainerIsoType,
  ContainerStatus,
  Manifest,
  PortCall,
  Shipment,
  Vessel,
  Voyage,
} from '../../types/database';

export type SchematicLayerMode = 'all' | 'machinery' | 'cargo' | 'stability';

export type MachineryZoneCategory =
  | 'propulsion'
  | 'power'
  | 'bunker'
  | 'ballast'
  | 'steering'
  | 'navigation'
  | 'thruster'
  | 'pumproom';

export interface MachineryZone {
  id: string;
  code: string;
  category: MachineryZoneCategory;
  nameEn: string;
  nameAr: string;
  deckLevelEn: string;
  deckLevelAr: string;
  /** Longitudinal station start (% of LOA from Stern = 0 to Bow = 100) */
  xStartPct: number;
  xEndPct: number;
  /** Vertical elevation inside hull SVG profile (% from Top = 0 to Keel = 100) */
  yStartPct: number;
  yEndPct: number;
  status: 'nominal' | 'standby' | 'caution';
  powerRatingKw?: number;
  capacityMt?: number;
  currentLoadMt?: number;
  isAdjustableBallast?: boolean;
  specsEn: string;
  specsAr: string;
  temperatureC?: number;
}

export interface BayCoordinate {
  bay: string; // e.g. '03'
  row: string; // e.g. '02' (port) or '01' (starboard)
  tier: string; // '02'|'04'|'06' (hold) or '82'|'84'|'86' (deck)
  code: string; // '03-02-84'
  level: 'hold' | 'deck';
}

export interface MappedContainerSlot {
  id: string;
  coordinate: BayCoordinate;
  bayIndex: number;
  rowIndex: number; // 0..rowCount-1 from Port to Starboard
  tierIndex: number; // 0..tierCount-1 from bottom hold to top deck
  isTrackedDbRecord: boolean;
  isDischarged?: boolean;
  isEmptySlot?: boolean;
  /** Physical position relative to hull center */
  xMetersFromMidship: number;
  yMetersFromCenterline: number; // negative = Port, positive = Starboard
  zMetersAboveKeel: number;
  /** Container data */
  containerId?: string;
  containerNumber: string;
  isoType: ContainerIsoType;
  tareWeightKg: number;
  grossWeightKg: number;
  isReefer: boolean;
  setTemperatureC?: number;
  currentTemperatureC?: number;
  isHazmat: boolean;
  containerStatus: ContainerStatus;
  /** Linked shipment & manifest metadata */
  shipmentId?: string;
  shipmentRef?: string;
  billOfLadingNumber?: string;
  manifestId?: string;
  manifestNumber?: string;
  originPortCode?: string;
  destinationPortCode?: string;
  cargoSummaryEn: string;
  cargoSummaryAr: string;
  hsCode?: string;
  packageCount?: number;
  packageUnit?: string;
  /** Clearance metadata */
  clearanceWorkflowId?: string;
  clearanceRef?: string;
  clearanceStatus?: ClearanceWorkflowStatus;
  clearanceStepLabelEn?: string;
  clearanceStepLabelAr?: string;
  holdReasonEn?: string;
  holdReasonAr?: string;
  /** Commercial fields (redacted when public-safe masking is active) */
  importerNameEn?: string;
  importerNameAr?: string;
  consigneeNameEn?: string;
  consigneeNameAr?: string;
  shippingAgentNameEn?: string;
  shippingAgentNameAr?: string;
  isCommercialRedacted?: boolean;
}

export interface BulkHoldOrTankSlot {
  id: string;
  code: string;
  kind: 'bulk_hold' | 'cargo_tank';
  side: 'center' | 'port' | 'starboard';
  nameEn: string;
  nameAr: string;
  xStartPct: number;
  xEndPct: number;
  yStartPct: number;
  yEndPct: number;
  xMetersFromMidship: number;
  yMetersFromCenterline: number;
  zMetersAboveKeel: number;
  capacityMt: number;
  loadedMt: number;
  fillPct: number;
  commodityEn: string;
  commodityAr: string;
  hsCode?: string;
  temperatureC?: number;
  shipmentId?: string;
  shipmentRef?: string;
  billOfLadingNumber?: string;
  manifestId?: string;
  manifestNumber?: string;
  originPortCode?: string;
  destinationPortCode?: string;
  clearanceWorkflowId?: string;
  clearanceStatus?: ClearanceWorkflowStatus;
  clearanceStepLabelEn?: string;
  clearanceStepLabelAr?: string;
  importerNameEn?: string;
  importerNameAr?: string;
  isCommercialRedacted?: boolean;
}

export interface CargoBaySpec {
  bay: string;
  holdNumber: number;
  labelEn: string;
  labelAr: string;
  xStartPct: number;
  xEndPct: number;
  xMetersFromMidship: number;
  rows: string[]; // Port -> Starboard ISO row codes (e.g. ['06','04','02','01','03','05'])
  holdTiers: string[]; // e.g. ['02','04','06']
  deckTiers: string[]; // e.g. ['82','84','86']
}

export interface BayWeightPoint {
  bayCode: string;
  label: string;
  xPct: number;
  cargoMt: number;
  holdMt: number;
  deckMt: number;
  slotCount: number;
}

export interface VesselStabilityMetrics {
  lightshipMt: number;
  consumablesMt: number;
  totalCargoMt: number;
  totalBallastMt: number;
  totalDisplacementMt: number;
  deadweightCapacityMt: number;
  dwtUtilizationPct: number;
  /** Longitudinal CoG relative to midship (+ = Forward, - = Aft) */
  lcgFromMidshipMeters: number;
  /** LCG as % of LOA from Aft Perpendicular (Stern) */
  lcgPctFromAp: number;
  /** Transverse CoG relative to centerline (+ = Starboard, - = Port) */
  tcgMeters: number;
  /** Vertical CoG above keel */
  vcgMeters: number;
  /** Estimated transverse metacentric height (GM) */
  gmMeters: number;
  /** Estimated longitudinal trim (+ = Bow heavy / trim by bow, - = Stern heavy / trim by stern) */
  trimMeters: number;
  /** Estimated heel angle in degrees (+ = Starboard list, - = Port list) */
  heelDegrees: number;
  forwardMassMt: number;
  aftMassMt: number;
  portMassMt: number;
  starboardMassMt: number;
  stabilityStatus: 'optimal' | 'caution' | 'critical';
  advisoryEn: string;
  advisoryAr: string;
  bayDistribution: BayWeightPoint[];
}

export interface VesselSchematicModel {
  vessel: Vessel;
  mode: 'container' | 'bulk_carrier' | 'oil_tanker';
  loaMeters: number;
  beamMeters: number;
  depthMeters: number;
  designDraftMeters: number;
  machineryZones: MachineryZone[];
  bays: CargoBaySpec[];
  containerSlots: MappedContainerSlot[];
  bulkOrTankSlots: BulkHoldOrTankSlot[];
  stability: VesselStabilityMetrics;
  linkedManifestCount: number;
  linkedShipmentCount: number;
  linkedContainerCount: number;
  isPublicMasked: boolean;
}

export interface BallastOverrides {
  aftBallastFactor?: number; // 0.1 to 1.5 multiplier
  fwdBallastFactor?: number; // 0.1 to 1.5 multiplier
}

export interface SchematicBuildInput {
  vessel: Vessel;
  voyages: Voyage[];
  portCalls: PortCall[];
  manifests: Manifest[];
  shipments: Shipment[];
  containers: Container[];
  cargoItems: CargoItem[];
  clearanceWorkflows: ClearanceWorkflow[];
  /** True when user is PUBLIC_VISITOR or a trader who does not own the cargo */
  isPublicMasked?: boolean;
  /** Trader organization ID if viewer is TRADER_IMPORTER (only own commercial fields shown) */
  viewerOrgId?: string;
  /** Interactive overrides: containerId/slotId -> target coordinate code or discharged state */
  slotDischargedOverrides?: Record<string, boolean>;
  slotCoordinateOverrides?: Record<string, BayCoordinate>;
  ballastOverrides?: BallastOverrides;
}

const DEFAULT_ROW_CODES_6 = ['06', '04', '02', '01', '03', '05'];
const DEFAULT_ROW_CODES_8 = ['08', '06', '04', '02', '01', '03', '05', '07'];
const HOLD_TIERS = ['02', '04', '06'];
const DECK_TIERS = ['82', '84', '86'];

export function formatBayRowTierCode(bay: string, row: string, tier: string): string {
  return `${bay.padStart(2, '0')}-${row.padStart(2, '0')}-${tier.padStart(2, '0')}`;
}

export function getRowSideLabel(rowCode: string): 'port' | 'starboard' {
  const num = Number.parseInt(rowCode, 10);
  // Standard ISO stowage: even rows are Port, odd rows (except 00) are Starboard
  return num % 2 === 0 ? 'port' : 'starboard';
}

export function computeRowOffsetMeters(rowIndex: number, totalRows: number, beamMeters: number): number {
  const centerIdx = (totalRows - 1) / 2;
  const normalized = (rowIndex - centerIdx) / Math.max(1, totalRows / 2);
  // Containers occupy ~84% of full beam width
  return Number((normalized * (beamMeters * 0.42)).toFixed(2));
}

export function computeTierHeightMeters(
  level: 'hold' | 'deck',
  tierIndexInLevel: number,
  depthMeters: number
): number {
  const doubleBottomMeters = 1.8;
  const containerHeightMeters = 2.6;
  if (level === 'hold') {
    return Number((doubleBottomMeters + 1.3 + tierIndexInLevel * containerHeightMeters).toFixed(2));
  }
  const hatchCoverMeters = depthMeters + 0.9;
  return Number((hatchCoverMeters + 1.3 + tierIndexInLevel * containerHeightMeters).toFixed(2));
}

function resolveSchematicMode(vessel: Vessel): 'container' | 'bulk_carrier' | 'oil_tanker' {
  if (vessel.type === 'bulk_carrier' || vessel.type === 'general_cargo') {
    return 'bulk_carrier';
  }
  if (vessel.type === 'oil_tanker' || vessel.type === 'lpg_carrier') {
    return 'oil_tanker';
  }
  return 'container';
}

function buildMachineryZones(
  vessel: Vessel,
  mode: 'container' | 'bulk_carrier' | 'oil_tanker',
  ballastOverrides?: BallastOverrides
): MachineryZone[] {
  const dwt = vessel.deadweightTonnage;
  const mainEngineKw = Math.round(Math.max(9200, Math.min(48000, dwt * 0.46)));
  const aftFactor = Math.max(0.1, Math.min(1.5, ballastOverrides?.aftBallastFactor ?? 1));
  const fwdFactor = Math.max(0.1, Math.min(1.5, ballastOverrides?.fwdBallastFactor ?? 1));

  const aftCap = Math.round(dwt * 0.045);
  const fwdCap = Math.round(dwt * 0.042);

  if (mode === 'bulk_carrier' || mode === 'oil_tanker') {
    const zones: MachineryZone[] = [
      {
        id: 'mach-steering',
        code: 'STG-01',
        category: 'steering',
        nameEn: 'Steering Gear & Rudder Flat',
        nameAr: 'غرفة الدفة والتوجيه الهيدروليكي',
        deckLevelEn: 'Aft Flat · Lower Deck',
        deckLevelAr: 'المؤخرة · السطح السفلي',
        xStartPct: 1.5,
        xEndPct: 8.5,
        yStartPct: 45,
        yEndPct: 72,
        status: 'nominal',
        powerRatingKw: 110,
        specsEn: 'Electro-hydraulic twin-ram rudder actuator · 35° port/stbd',
        specsAr: 'مشغل دفة هيدروليكي مزدوج · زاوية 35 درجة يمين/يسار',
        temperatureC: 36,
      },
      {
        id: 'mach-ballast-aft',
        code: 'WB-AFT',
        category: 'ballast',
        nameEn: 'Aft Peak & Wing Ballast Tanks',
        nameAr: 'خزانات الصابورة الخلفية والجانبية',
        deckLevelEn: 'Double Bottom · Stern',
        deckLevelAr: 'القاع المزدوج · المؤخرة',
        xStartPct: 3,
        xEndPct: 12.2,
        yStartPct: 86,
        yEndPct: 99,
        status: 'nominal',
        capacityMt: aftCap,
        currentLoadMt: Math.round(aftCap * 0.55 * aftFactor),
        isAdjustableBallast: true,
        specsEn: 'Seawater trim compensation tank · Automated ballast valves',
        specsAr: 'خزان توازن مائي لتعديل الميل الطولي · صمامات تحكم آلية',
      },
      {
        id: 'mach-main-engine',
        code: 'ME-01',
        category: 'propulsion',
        nameEn: 'Main Propulsion Engine & Shaftline',
        nameAr: 'المحرك الرئيسي وعمود الدوران والمروحة',
        deckLevelEn: 'Engine Room · Tank Top',
        deckLevelAr: 'غرفة المحركات · قاع السفينة',
        xStartPct: 12.8,
        xEndPct: 22.8,
        yStartPct: 48,
        yEndPct: 83,
        status: vessel.status === 'cargo_ops' || vessel.status === 'berthed' ? 'standby' : 'nominal',
        powerRatingKw: mainEngineKw,
        specsEn: `6-Cyl 2-Stroke Marine Diesel (${mainEngineKw.toLocaleString('en-US')} kW) · Fixed-pitch propeller`,
        specsAr: `محرك ديزل بحري ثنائي الأشواط (${mainEngineKw.toLocaleString('en-US')} كيلوواط) · مروحة دفع ثابتة`,
        temperatureC: vessel.status === 'en_route' ? 78 : 44,
      },
      {
        id: 'mach-aux-power',
        code: 'AUX-SWB',
        category: 'power',
        nameEn: 'Auxiliary Gensets & Switchboard',
        nameAr: 'المولدات المساعدة ولوحة التوزيع',
        deckLevelEn: 'Engine Casing · Deck 2',
        deckLevelAr: 'غرفة المولدات · الطابق الثاني',
        xStartPct: 13.4,
        xEndPct: 22.2,
        yStartPct: 32,
        yEndPct: 45,
        status: 'nominal',
        powerRatingKw: Math.round(mainEngineKw * 0.16),
        specsEn: '3× Marine Diesel Alternators · 440V/60Hz harbor & cargo power bus',
        specsAr: '3 مولدات ديزل مساعدة · شبكة طاقة 440 فولت لتشغيل المعدات والرافعات',
        temperatureC: 52,
      },
      {
        id: 'mach-bridge',
        code: 'NAV-BRG',
        category: 'navigation',
        nameEn: 'Navigation Bridge & Superstructure',
        nameAr: 'جسر القيادة والملاحة والاتصالات',
        deckLevelEn: 'Upper Bridge · A-Deck',
        deckLevelAr: 'برج القيادة العلوي',
        xStartPct: 13.4,
        xEndPct: 22.2,
        yStartPct: 4,
        yEndPct: 29,
        status: 'nominal',
        specsEn: 'ECDIS dual-radar, AIS transponder, GMDSS A3 & stability computer',
        specsAr: 'رادار ملاحي مزدوج، جهاز تتبع AIS، منظومة اتصال GMDSS وحاسوب الاتزان',
      },
      {
        id: 'mach-bunkers',
        code: 'FO-BNK',
        category: 'bunker',
        nameEn: 'VLSFO / MGO Bunker Tanks',
        nameAr: 'خزانات الوقود البحري منخفض الكبريت',
        deckLevelEn: 'Aft Wing Tanks',
        deckLevelAr: 'الخزانات الجانبية الخلفية',
        xStartPct: 12.8,
        xEndPct: 22.8,
        yStartPct: 86,
        yEndPct: 99,
        status: 'nominal',
        capacityMt: Math.round(dwt * 0.032),
        currentLoadMt: Math.round(dwt * 0.022),
        specsEn: 'Low-sulfur fuel oil (0.5% S) & marine gas oil reserves',
        specsAr: 'وقود بحري منخفض الكبريت (0.5%) واحتياطي زيت الديزل البحري',
        temperatureC: 48,
      },
      {
        id: 'mach-ballast-fwd',
        code: 'WB-FWD',
        category: 'ballast',
        nameEn: 'Fore Peak Ballast Tank',
        nameAr: 'خزان الصابورة الأمامي (المقدمة)',
        deckLevelEn: 'Fore Peak · Bow Section',
        deckLevelAr: 'قسم المقدمة · حوض الصابورة',
        xStartPct: 86.2,
        xEndPct: 95,
        yStartPct: 45,
        yEndPct: 74,
        status: 'nominal',
        capacityMt: fwdCap,
        currentLoadMt: Math.round(fwdCap * 0.5 * fwdFactor),
        isAdjustableBallast: true,
        specsEn: 'Forward trim & draft control ballast compartment',
        specsAr: 'خزان صابورة المقدمة لضبط الغاطس والميل الطولي',
      },
      {
        id: 'mach-bow-thruster',
        code: 'BT-01',
        category: 'thruster',
        nameEn: 'Bow Thruster Tunnel',
        nameAr: 'نفق دافع المقدمة الجانبي',
        deckLevelEn: 'Lower Bow · Keel Level',
        deckLevelAr: 'أسفل المقدمة · مستوى الغاطس',
        xStartPct: 86.2,
        xEndPct: 93,
        yStartPct: 77,
        yEndPct: 94,
        status: 'standby',
        powerRatingKw: 1500,
        specsEn: '1,500 kW transverse CP thruster for Aden harbor berthing',
        specsAr: 'دافع جانبي بقدرة 1,500 كيلوواط لمناورات الرسو في ميناء عدن',
      },
    ];

    if (mode === 'oil_tanker') {
      zones.push({
        id: 'mach-pumproom',
        code: 'PMP-RM',
        category: 'pumproom',
        nameEn: 'Cargo Pump Room & Inert Gas Manifold',
        nameAr: 'غرفة مضخات الشحنة والغاز الخامل',
        deckLevelEn: 'Mid-Aft Cofferdam',
        deckLevelAr: 'حاجز المضخات الرئيسي',
        xStartPct: 23.6,
        xEndPct: 29.0,
        yStartPct: 38,
        yEndPct: 88,
        status: 'nominal',
        powerRatingKw: 3200,
        specsEn: '3× Deep-well centrifugal cargo pumps (1,200 m³/hr each) + IGS',
        specsAr: '3 مضخات طرد مركزي للتفريغ (1,200 م³/ساعة) مع نظام الغاز الخامل',
        temperatureC: 31,
      });
    }
    return zones;
  }

  // Container vessel twin-island / semi-aft superstructure layout
  return [
    {
      id: 'mach-steering',
      code: 'STG-01',
      category: 'steering',
      nameEn: 'Steering Gear & Rudder Flat',
      nameAr: 'غرفة الدفة والتوجيه الهيدروليكي',
      deckLevelEn: 'Aft Flat · Lower Deck',
      deckLevelAr: 'المؤخرة · السطح السفلي',
      xStartPct: 1.5,
      xEndPct: 6.8,
      yStartPct: 45,
      yEndPct: 72,
      status: 'nominal',
      powerRatingKw: 145,
      specsEn: 'Electro-hydraulic rotary vane steering gear · Twin rudder feedback',
      specsAr: 'منظومة توجيه هيدروليكية دوارة · تحكم مزدوج بالدفة',
      temperatureC: 35,
    },
    {
      id: 'mach-ballast-aft',
      code: 'WB-AFT',
      category: 'ballast',
      nameEn: 'Aft Peak & Trim Ballast Tanks',
      nameAr: 'خزانات الصابورة الخلفية للاتزان',
      deckLevelEn: 'Double Bottom · Stern',
      deckLevelAr: 'القاع المزدوج · المؤخرة',
      xStartPct: 4,
      xEndPct: 14,
      yStartPct: 86,
      yEndPct: 99,
      status: 'nominal',
      capacityMt: aftCap,
      currentLoadMt: Math.round(aftCap * 0.56 * aftFactor),
      isAdjustableBallast: true,
      specsEn: 'Automatic anti-heeling & stern trim seawater ballast system',
      specsAr: 'منظومة صابورة آلية لمعادلة الميل العرضي والطولي',
    },
    {
      id: 'mach-main-engine',
      code: 'ME-01',
      category: 'propulsion',
      nameEn: 'Main Propulsion Engine & Shaftline',
      nameAr: 'المحرك الرئيسي وعمود الدوران',
      deckLevelEn: 'Engine Room · Tank Top',
      deckLevelAr: 'غرفة المحركات الرئيسية',
      xStartPct: 14.5,
      xEndPct: 26.5,
      yStartPct: 46,
      yEndPct: 82,
      status: vessel.status === 'cargo_ops' || vessel.status === 'berthed' ? 'standby' : 'nominal',
      powerRatingKw: mainEngineKw,
      specsEn: `8-Cyl Electronically Controlled Diesel (${mainEngineKw.toLocaleString('en-US')} kW) · Direct-drive shaft`,
      specsAr: `محرك ديزل إلكتروني 8 أسطوانات (${mainEngineKw.toLocaleString('en-US')} كيلوواط) · دفع مباشر`,
      temperatureC: vessel.status === 'en_route' ? 81 : 43,
    },
    {
      id: 'mach-aux-power',
      code: 'AUX-RFR',
      category: 'power',
      nameEn: 'Auxiliary Gensets & Reefer Power Bus',
      nameAr: 'المولدات المساعدة وشبكة تبريد الحاويات',
      deckLevelEn: 'Engine Casing · Deck 2',
      deckLevelAr: 'غرفة المولدات · الطابق الثاني',
      xStartPct: 15.2,
      xEndPct: 25.8,
      yStartPct: 31,
      yEndPct: 44,
      status: 'nominal',
      powerRatingKw: Math.round(mainEngineKw * 0.22),
      specsEn: '4× Diesel Generators feeding 440V reefer racks & gantry switchboards',
      specsAr: '4 مولدات ديزل لتغذية مقابس الحاويات المبردة والرافعات',
      temperatureC: 54,
    },
    {
      id: 'mach-bridge',
      code: 'NAV-BRG',
      category: 'navigation',
      nameEn: 'Accommodation Block & Navigation Bridge',
      nameAr: 'مبنى الإعاشة وبرج القيادة والملاحة',
      deckLevelEn: 'Superstructure · Bridge Deck',
      deckLevelAr: 'السطح العلوي · برج القيادة',
      xStartPct: 15.2,
      xEndPct: 25.8,
      yStartPct: 4,
      yEndPct: 29,
      status: 'nominal',
      specsEn: 'ECDIS, X/S-Band ARPA Radar, AIS Class A & Loadmaster Stability Console',
      specsAr: 'الخرائط الإلكترونية ECDIS، رادارات ملاحية، AIS ووحدة حسابات الاتزان',
    },
    {
      id: 'mach-bunkers',
      code: 'FO-BNK',
      category: 'bunker',
      nameEn: 'Heavy Fuel & MGO Service Bunkers',
      nameAr: 'خزانات الوقود البحري والخدمة',
      deckLevelEn: 'Double Bottom · Engine Wing',
      deckLevelAr: 'القاع المزدوج · جناح المحركات',
      xStartPct: 14.5,
      xEndPct: 26.5,
      yStartPct: 86,
      yEndPct: 99,
      status: 'nominal',
      capacityMt: Math.round(dwt * 0.036),
      currentLoadMt: Math.round(dwt * 0.024),
      specsEn: 'VLSFO heated bunker tanks (48°C) + low-sulfur MGO day tank',
      specsAr: 'خزانات وقود مسخنة (48°م) وخزان ديزل بحري للمناورات',
      temperatureC: 48,
    },
    {
      id: 'mach-ballast-fwd',
      code: 'WB-FWD',
      category: 'ballast',
      nameEn: 'Fore Peak Ballast & Trim Tank',
      nameAr: 'خزان الصابورة الأمامي بالمقدمة',
      deckLevelEn: 'Fore Peak · Bow',
      deckLevelAr: 'مقدمة السفينة · خزان الصابورة',
      xStartPct: 86.2,
      xEndPct: 95,
      yStartPct: 45,
      yEndPct: 74,
      status: 'nominal',
      capacityMt: fwdCap,
      currentLoadMt: Math.round(fwdCap * 0.48 * fwdFactor),
      isAdjustableBallast: true,
      specsEn: 'Fore peak seawater ballast tank for longitudinal trim optimization',
      specsAr: 'خزان صابورة أمامي لضبط الميل الطولي وغاطس المقدمة',
    },
    {
      id: 'mach-bow-thruster',
      code: 'BT-01',
      category: 'thruster',
      nameEn: 'Bow Thruster Tunnel',
      nameAr: 'نفق دافع المقدمة الجانبي',
      deckLevelEn: 'Lower Bow · Keel',
      deckLevelAr: 'أسفل المقدمة',
      xStartPct: 86.2,
      xEndPct: 93,
      yStartPct: 77,
      yEndPct: 94,
      status: 'standby',
      powerRatingKw: 1850,
      specsEn: '1,850 kW transverse bow thruster · Active during ACT/Maalla berthing',
      specsAr: 'دافع مقدمة بقوة 1,850 كيلوواط لمناورات الرسو',
    },
  ];
}

function buildContainerBaySpecs(vessel: Vessel): CargoBaySpec[] {
  const loa = vessel.lengthOverallMeters;
  const rows = vessel.beamMeters >= 38 ? DEFAULT_ROW_CODES_8 : DEFAULT_ROW_CODES_6;
  // Standard longitudinal bays: Bay 13 (aft of superstructure), then Bays 11, 09, 07, 05, 03, 01 going stern -> bow
  const specs: Array<{ bay: string; hold: number; xStart: number; xEnd: number }> = [
    { bay: '13', hold: 5, xStart: 7, xEnd: 13.5 },
    { bay: '11', hold: 4, xStart: 28, xEnd: 36.2 },
    { bay: '09', hold: 4, xStart: 37.2, xEnd: 45.4 },
    { bay: '07', hold: 3, xStart: 47.4, xEnd: 55.6 },
    { bay: '05', hold: 3, xStart: 56.6, xEnd: 64.8 },
    { bay: '03', hold: 2, xStart: 66.8, xEnd: 75.0 },
    { bay: '01', hold: 1, xStart: 76.2, xEnd: 84.4 },
  ];

  return specs.map((s) => {
    const centerPct = (s.xStart + s.xEnd) / 2;
    const xMetersFromMidship = Number((((centerPct - 50) / 100) * loa).toFixed(2));
    return {
      bay: s.bay,
      holdNumber: s.hold,
      labelEn: `Bay ${s.bay} · Hold ${s.hold}`,
      labelAr: `الخانة ${s.bay} · العنبر ${s.hold}`,
      xStartPct: s.xStart,
      xEndPct: s.xEnd,
      xMetersFromMidship,
      rows,
      holdTiers: s.bay === '13' ? ['02', '04'] : HOLD_TIERS,
      deckTiers: DECK_TIERS,
    };
  });
}

function redactIfRestricted(
  shipment: Shipment | undefined,
  viewerOrgId: string | undefined,
  isPublicMasked: boolean
): boolean {
  if (isPublicMasked) return true;
  if (viewerOrgId && shipment) {
    const owns =
      shipment.consigneeOrgId === viewerOrgId ||
      shipment.importerOrgId === viewerOrgId;
    return !owns;
  }
  return false;
}

function buildContainerSlots(
  vessel: Vessel,
  bays: CargoBaySpec[],
  depthMeters: number,
  input: SchematicBuildInput
): {
  slots: MappedContainerSlot[];
  linkedManifestIds: Set<string>;
  linkedShipmentIds: Set<string>;
  linkedContainerCount: number;
} {
  const {
    portCalls,
    manifests,
    shipments,
    containers,
    cargoItems,
    clearanceWorkflows,
    isPublicMasked = false,
    viewerOrgId,
    slotDischargedOverrides = {},
    slotCoordinateOverrides = {},
  } = input;

  const vesselCallIds = new Set(portCalls.filter((pc) => pc.vesselId === vessel.id).map((pc) => pc.id));
  const vesselManifests = manifests.filter((m) => m.vesselId === vessel.id);
  const vesselManifestIds = new Set(vesselManifests.map((m) => m.id));

  const shipmentById = new Map(shipments.map((s) => [s.id, s]));
  const manifestById = new Map(manifests.map((m) => [m.id, m]));
  const clearanceByShipmentId = new Map(clearanceWorkflows.map((c) => [c.shipmentId, c]));
  const cargoByContainerId = new Map<string, CargoItem>();
  const cargoByShipmentId = new Map<string, CargoItem>();
  for (const item of cargoItems) {
    if (item.containerId) cargoByContainerId.set(item.containerId, item);
    if (!cargoByShipmentId.has(item.shipmentId)) cargoByShipmentId.set(item.shipmentId, item);
  }

  // Match real DB containers assigned to this vessel
  const vesselContainers = containers.filter(
    (c) =>
      (c.portCallId && vesselCallIds.has(c.portCallId)) ||
      (c.manifestId && vesselManifestIds.has(c.manifestId)) ||
      c.vesselName === vessel.name
  );

  // Preferred Bay-Row-Tier coordinates for tracked DB containers so they sit in realistic positions
  const preferredTrackedCoords: BayCoordinate[] = [
    { bay: '05', row: '02', tier: '84', code: '05-02-84', level: 'deck' },
    { bay: '05', row: '01', tier: '04', code: '05-01-04', level: 'hold' },
    { bay: '07', row: '02', tier: '82', code: '07-02-82', level: 'deck' },
    { bay: '03', row: '04', tier: '06', code: '03-04-06', level: 'hold' },
    { bay: '09', row: '03', tier: '82', code: '09-03-82', level: 'deck' },
  ];

  const occupiedByCoord = new Map<string, MappedContainerSlot>();
  const linkedManifestIds = new Set<string>(vesselManifests.map((m) => m.id));
  const linkedShipmentIds = new Set<string>();

  const primaryManifest = vesselManifests[0];
  const primaryCall = portCalls.find((pc) => pc.vesselId === vessel.id);
  const vesselShipments = shipments.filter(
    (s) => vesselCallIds.has(s.portCallId) || vesselManifestIds.has(s.manifestId)
  );

  const slots: MappedContainerSlot[] = [];

  // 1. Map all tracked database containers for this vessel onto exact Bay-Row-Tier slots
  vesselContainers.forEach((ctr, index) => {
    const overrideCoord = slotCoordinateOverrides[ctr.id];
    const baseCoord =
      overrideCoord ??
      preferredTrackedCoords[index % preferredTrackedCoords.length] ?? {
        bay: '05',
        row: '02',
        tier: '82',
        code: '05-02-82',
        level: 'deck' as const,
      };
    const bayIndex = Math.max(0, bays.findIndex((b) => b.bay === baseCoord.bay));
    const baySpec = bays[bayIndex] ?? bays[0];
    const rowIndex = Math.max(0, baySpec.rows.indexOf(baseCoord.row));
    const tierList = baseCoord.level === 'hold' ? baySpec.holdTiers : baySpec.deckTiers;
    const tierIndex = Math.max(0, tierList.indexOf(baseCoord.tier));

    const shipment = ctr.shipmentId ? shipmentById.get(ctr.shipmentId) : undefined;
    const manifest =
      (ctr.manifestId ? manifestById.get(ctr.manifestId) : undefined) ??
      (shipment ? manifestById.get(shipment.manifestId) : undefined) ??
      primaryManifest;
    const clearance = ctr.shipmentId ? clearanceByShipmentId.get(ctr.shipmentId) : undefined;
    const cargo =
      cargoByContainerId.get(ctr.id) ??
      (ctr.shipmentId ? cargoByShipmentId.get(ctr.shipmentId) : undefined);

    if (manifest) linkedManifestIds.add(manifest.id);
    if (shipment) linkedShipmentIds.add(shipment.id);

    const isRedacted = redactIfRestricted(shipment, viewerOrgId, isPublicMasked);
    const activeStep = clearance?.steps.find((st) => st.key === clearance.currentStepKey);
    const isDischarged = slotDischargedOverrides[ctr.id] ?? false;

    const slot: MappedContainerSlot = {
      id: ctr.id,
      coordinate: {
        ...baseCoord,
        code: formatBayRowTierCode(baseCoord.bay, baseCoord.row, baseCoord.tier),
      },
      bayIndex,
      rowIndex,
      tierIndex: baseCoord.level === 'hold' ? tierIndex : baySpec.holdTiers.length + tierIndex,
      isTrackedDbRecord: true,
      isDischarged,
      xMetersFromMidship: baySpec.xMetersFromMidship,
      yMetersFromCenterline: computeRowOffsetMeters(rowIndex, baySpec.rows.length, vessel.beamMeters),
      zMetersAboveKeel: computeTierHeightMeters(baseCoord.level, tierIndex, depthMeters),
      containerId: ctr.id,
      containerNumber: ctr.containerNumber,
      isoType: ctr.isoType,
      tareWeightKg: ctr.tareWeightKg,
      grossWeightKg: ctr.grossWeightKg,
      isReefer: ctr.isReefer,
      setTemperatureC: ctr.setTemperatureC,
      currentTemperatureC: ctr.currentTemperatureC,
      isHazmat: ctr.isHazmat,
      containerStatus: ctr.status,
      shipmentId: shipment?.id,
      shipmentRef: shipment?.shipmentRef,
      billOfLadingNumber: isRedacted
        ? undefined
        : (ctr.billOfLadingNumber ?? shipment?.billOfLadingNumber),
      manifestId: manifest?.id,
      manifestNumber: manifest?.manifestNumber,
      originPortCode: shipment?.originPortCode ?? manifest?.portOfLoadingCode ?? 'AEJEA',
      destinationPortCode: shipment?.destinationPortCode ?? manifest?.portOfDischargeCode ?? 'YEADE',
      cargoSummaryEn: isRedacted
        ? `${ctr.isoType} Containerized Cargo (${ctr.isReefer ? 'Reefer' : 'Dry'})`
        : (cargo?.descriptionEn ?? `${ctr.isoType} Manifested Freight`),
      cargoSummaryAr: isRedacted
        ? `شحنة حاوية ${ctr.isoType} (${ctr.isReefer ? 'مبردة' : 'جافة'})`
        : (cargo?.descriptionAr ?? `بضائع مسجلة بالمنافيست ${ctr.isoType}`),
      hsCode: isRedacted ? undefined : cargo?.hsCode,
      packageCount: cargo?.quantity ?? shipment?.totalPackages,
      packageUnit: cargo?.unit ?? shipment?.packageType,
      clearanceWorkflowId: clearance?.id,
      clearanceRef: clearance?.referenceCode,
      clearanceStatus: clearance?.status,
      clearanceStepLabelEn: activeStep?.labelEn,
      clearanceStepLabelAr: activeStep?.labelAr,
      holdReasonEn: isRedacted ? undefined : clearance?.holdReasonEn,
      holdReasonAr: isRedacted ? undefined : clearance?.holdReasonAr,
      importerNameEn: isRedacted ? undefined : shipment?.importerNameEn,
      importerNameAr: isRedacted ? undefined : shipment?.importerNameAr,
      consigneeNameEn: isRedacted ? undefined : shipment?.consigneeNameEn,
      consigneeNameAr: isRedacted ? undefined : shipment?.consigneeNameAr,
      shippingAgentNameEn: isRedacted ? undefined : shipment?.shippingAgentNameEn,
      shippingAgentNameAr: isRedacted ? undefined : shipment?.shippingAgentNameAr,
      isCommercialRedacted: isRedacted,
    };

    slots.push(slot);
    occupiedByCoord.set(slot.coordinate.code, slot);
  });

  // 2. Populate realistic manifest stowage pattern across bays & holds so the cutaway + Bay-Row-Tier cross-section is dense and realistic
  // Deterministic seed based on vessel IMO digits so each container vessel has its own stowage fingerprint
  const imoSeed = Number.parseInt(vessel.imoNumber.slice(-4), 10) || 1204;
  let seq = 1;

  bays.forEach((baySpec, bayIndex) => {
    const allLevels: Array<{ level: 'hold' | 'deck'; tiers: string[] }> = [
      { level: 'hold', tiers: baySpec.holdTiers },
      { level: 'deck', tiers: baySpec.deckTiers },
    ];

    allLevels.forEach(({ level, tiers }) => {
      tiers.forEach((tierCode, tierLocalIdx) => {
        baySpec.rows.forEach((rowCode, rowIndex) => {
          const defaultCode = formatBayRowTierCode(baySpec.bay, rowCode, tierCode);
          if (occupiedByCoord.has(defaultCode)) {
            return;
          }

          // Taper top deck outer rows and forward bow tiers realistically
          const isOuterRow = rowIndex === 0 || rowIndex === baySpec.rows.length - 1;
          const isTopTier = tierLocalIdx === tiers.length - 1;
          const isFwdBay = baySpec.bay === '01';
          if (level === 'deck' && isTopTier && (isOuterRow || isFwdBay)) {
            return;
          }
          if (level === 'hold' && isFwdBay && isOuterRow && tierLocalIdx === 0) {
            return;
          }

          // Leave ~25% selective deck slots open to show realistic discharge progress / crane access
          const hash = (imoSeed + bayIndex * 31 + rowIndex * 17 + tierLocalIdx * 13 + seq * 7) % 11;
          if (level === 'deck' && hash === 0) {
            seq++;
            return;
          }

          const slotId = `sim-slot-${vessel.id}-${defaultCode}`;
          const coord = slotCoordinateOverrides[slotId] ?? {
            bay: baySpec.bay,
            row: rowCode,
            tier: tierCode,
            code: defaultCode,
            level,
          };

          const resolvedBayIdx = Math.max(0, bays.findIndex((b) => b.bay === coord.bay));
          const resolvedBay = bays[resolvedBayIdx] ?? baySpec;
          const resolvedRowIdx = Math.max(0, resolvedBay.rows.indexOf(coord.row));
          const resolvedTierList =
            coord.level === 'hold' ? resolvedBay.holdTiers : resolvedBay.deckTiers;
          const resolvedTierLocalIdx = Math.max(0, resolvedTierList.indexOf(coord.tier));

          const isReefer =
            coord.level === 'deck' &&
            (coord.bay === '07' || coord.bay === '09') &&
            (coord.row === '02' || coord.row === '01') &&
            coord.tier === '82';
          const isHazmat = coord.bay === '01' && coord.level === 'deck' && coord.row === '01' && coord.tier === '82';

          // Weight decreases smoothly with tier height (heavy boxes at bottom of hold, lighter boxes up top)
          const baseWeightKg =
            coord.level === 'hold'
              ? 26800 - resolvedTierLocalIdx * 2400 + (hash % 4) * 650
              : 19400 - resolvedTierLocalIdx * 2100 + (hash % 5) * 520;
          const isoType: ContainerIsoType = isReefer
            ? '40RF'
            : hash % 3 === 0
              ? '20GP'
              : '40HC';
          const prefix = vessel.carrierName.includes('MSC')
            ? 'MSCU'
            : vessel.carrierName.includes('CMA')
              ? 'CMAU'
              : 'MAEU';
          const containerNumber = `${prefix}${String(310400 + imoSeed + seq * 19).slice(0, 6)}${(seq % 9) + 1}`;

          const linkedShipment =
            vesselShipments.length > 0
              ? vesselShipments[seq % vesselShipments.length]
              : undefined;
          const clearance = linkedShipment
            ? clearanceByShipmentId.get(linkedShipment.id)
            : undefined;
          const isRedacted = redactIfRestricted(linkedShipment, viewerOrgId, isPublicMasked);
          const isDischarged = slotDischargedOverrides[slotId] ?? false;

          const containerStatus: ContainerStatus = isDischarged
            ? 'discharged'
            : vessel.status === 'cargo_ops' && hash % 5 === 1
              ? 'discharged'
              : clearance?.status === 'approved'
                ? 'cleared'
                : 'on_vessel';

          const stowSlot: MappedContainerSlot = {
            id: slotId,
            coordinate: {
              ...coord,
              code: formatBayRowTierCode(coord.bay, coord.row, coord.tier),
            },
            bayIndex: resolvedBayIdx,
            rowIndex: resolvedRowIdx,
            tierIndex:
              coord.level === 'hold'
                ? resolvedTierLocalIdx
                : resolvedBay.holdTiers.length + resolvedTierLocalIdx,
            isTrackedDbRecord: false,
            isDischarged,
            xMetersFromMidship: resolvedBay.xMetersFromMidship,
            yMetersFromCenterline: computeRowOffsetMeters(
              resolvedRowIdx,
              resolvedBay.rows.length,
              vessel.beamMeters
            ),
            zMetersAboveKeel: computeTierHeightMeters(
              coord.level,
              resolvedTierLocalIdx,
              depthMeters
            ),
            containerNumber,
            isoType,
            tareWeightKg: isoType === '20GP' ? 2300 : isReefer ? 4800 : 3900,
            grossWeightKg: baseWeightKg,
            isReefer,
            setTemperatureC: isReefer ? -18.0 : undefined,
            currentTemperatureC: isReefer ? -17.8 : undefined,
            isHazmat,
            containerStatus,
            shipmentId: linkedShipment?.id,
            shipmentRef: linkedShipment?.shipmentRef ?? (primaryCall ? `SHP-${primaryCall.callReference.slice(-4)}-${seq}` : undefined),
            billOfLadingNumber: isRedacted
              ? undefined
              : (linkedShipment?.billOfLadingNumber ?? `BL-${prefix}-26${String(100 + seq)}`),
            manifestId: primaryManifest?.id,
            manifestNumber:
              primaryManifest?.manifestNumber ??
              (primaryCall ? `MNF-ADN-${primaryCall.callReference.slice(-4)}` : 'MNF-SIM-001'),
            originPortCode: linkedShipment?.originPortCode ?? primaryManifest?.portOfLoadingCode ?? 'AEJEA',
            destinationPortCode: linkedShipment?.destinationPortCode ?? primaryManifest?.portOfDischargeCode ?? 'YEADE',
            cargoSummaryEn: isHazmat
              ? 'Class 3 Industrial Solvents & Lubricants (IMO DG)'
              : isReefer
                ? 'Temperature-Controlled Foodstuffs & Cold Freight'
                : 'General Containerized Trade Goods',
            cargoSummaryAr: isHazmat
              ? 'مواد كيميائية ومذيبات صناعية (شحنة خطرة مصنفة)'
              : isReefer
                ? 'مواد غذائية وسلع مبردة بتحكم حراري'
                : 'بضائع تجارية متنوعة داخل حاويات قياسية',
            hsCode: isRedacted ? undefined : isReefer ? '0207.14' : isHazmat ? '3814.00' : '8479.89',
            clearanceWorkflowId: clearance?.id,
            clearanceRef: clearance?.referenceCode,
            clearanceStatus:
              clearance?.status === 'on_hold'
                ? 'document_review'
                : (clearance?.status ?? (hash % 3 === 0 ? 'approved' : 'document_review')),
            clearanceStepLabelEn:
              clearance?.status === 'approved'
                ? 'Customs Release Approved'
                : 'Manifest Verification',
            clearanceStepLabelAr:
              clearance?.status === 'approved'
                ? 'تم الإفراج الجمركي'
                : 'التحقق من المنافيست',
            importerNameEn: isRedacted ? undefined : linkedShipment?.importerNameEn,
            importerNameAr: isRedacted ? undefined : linkedShipment?.importerNameAr,
            consigneeNameEn: isRedacted ? undefined : linkedShipment?.consigneeNameEn,
            consigneeNameAr: isRedacted ? undefined : linkedShipment?.consigneeNameAr,
            shippingAgentNameEn: isRedacted ? undefined : (linkedShipment?.shippingAgentNameEn ?? primaryCall?.agentNameEn),
            shippingAgentNameAr: isRedacted ? undefined : (linkedShipment?.shippingAgentNameAr ?? primaryCall?.agentNameAr),
            isCommercialRedacted: isRedacted,
          };

          slots.push(stowSlot);
          seq++;
        });
      });
    });
  });

  return {
    slots,
    linkedManifestIds,
    linkedShipmentIds,
    linkedContainerCount: vesselContainers.length,
  };
}

function buildBulkOrTankSlots(
  vessel: Vessel,
  mode: 'bulk_carrier' | 'oil_tanker',
  depthMeters: number,
  input: SchematicBuildInput
): {
  slots: BulkHoldOrTankSlot[];
  linkedManifestIds: Set<string>;
  linkedShipmentIds: Set<string>;
} {
  const {
    portCalls,
    manifests,
    shipments,
    cargoItems,
    clearanceWorkflows,
    isPublicMasked = false,
    viewerOrgId,
    slotDischargedOverrides = {},
  } = input;

  const vesselManifests = manifests.filter((m) => m.vesselId === vessel.id);
  const vesselCall = portCalls.find((pc) => pc.vesselId === vessel.id);
  const vesselShipments = shipments.filter(
    (s) =>
      (vesselCall && s.portCallId === vesselCall.id) ||
      vesselManifests.some((m) => m.id === s.manifestId)
  );
  const primaryShipment = vesselShipments[0];
  const primaryManifest = vesselManifests[0];
  const primaryCargo = primaryShipment
    ? cargoItems.find((c) => c.shipmentId === primaryShipment.id)
    : undefined;
  const primaryClearance = primaryShipment
    ? clearanceWorkflows.find((c) => c.shipmentId === primaryShipment.id)
    : undefined;
  const isRedacted = redactIfRestricted(primaryShipment, viewerOrgId, isPublicMasked);

  const linkedManifestIds = new Set(vesselManifests.map((m) => m.id));
  const linkedShipmentIds = new Set(vesselShipments.map((s) => s.id));

  const loa = vessel.lengthOverallMeters;

  if (mode === 'bulk_carrier') {
    const totalBulkMt = primaryShipment?.grossWeightMt ?? vesselCall?.cargoToDischargeMt ?? 18500;
    const holdWeights = [0.16, 0.22, 0.24, 0.21, 0.17];
    const holdStations = [
      { code: 'HOLD-5', nameEn: 'Cargo Hold 5 (Aft)', nameAr: 'العنبر 5 (الخلفي)', xStart: 24, xEnd: 35.5 },
      { code: 'HOLD-4', nameEn: 'Cargo Hold 4', nameAr: 'العنبر 4', xStart: 36.5, xEnd: 48.0 },
      { code: 'HOLD-3', nameEn: 'Cargo Hold 3 (Mid)', nameAr: 'العنبر 3 (الأوسط)', xStart: 49.0, xEnd: 60.5 },
      { code: 'HOLD-2', nameEn: 'Cargo Hold 2', nameAr: 'العنبر 2', xStart: 61.5, xEnd: 73.0 },
      { code: 'HOLD-1', nameEn: 'Cargo Hold 1 (Fwd)', nameAr: 'العنبر 1 (الأمامي)', xStart: 74.0, xEnd: 85.0 },
    ];

    const slots: BulkHoldOrTankSlot[] = holdStations.map((h, i) => {
      const id = `bulk-${vessel.id}-${h.code}`;
      const cap = Math.round((vessel.deadweightTonnage * 0.85) / 5);
      const isDischarged = slotDischargedOverrides[id] ?? false;
      const loadedMt = isDischarged ? 0 : Math.round(totalBulkMt * holdWeights[i]);
      const centerPct = (h.xStart + h.xEnd) / 2;

      return {
        id,
        code: h.code,
        kind: 'bulk_hold',
        side: 'center',
        nameEn: h.nameEn,
        nameAr: h.nameAr,
        xStartPct: h.xStart,
        xEndPct: h.xEnd,
        yStartPct: 30,
        yEndPct: 86,
        xMetersFromMidship: Number((((centerPct - 50) / 100) * loa).toFixed(2)),
        yMetersFromCenterline: 0,
        zMetersAboveKeel: Number((depthMeters * 0.44).toFixed(2)),
        capacityMt: cap,
        loadedMt,
        fillPct: Math.min(100, Math.round((loadedMt / cap) * 100)),
        commodityEn: isRedacted
          ? 'Bulk Agricultural Grain'
          : (primaryCargo?.descriptionEn ?? 'Bulk Milling Wheat (Hard Red)'),
        commodityAr: isRedacted
          ? 'حبوب زراعية سائبة'
          : (primaryCargo?.descriptionAr ?? 'قمح مطاحن صلب سائب'),
        hsCode: isRedacted ? undefined : (primaryCargo?.hsCode ?? '1001.99'),
        temperatureC: 19.4,
        shipmentId: primaryShipment?.id,
        shipmentRef: primaryShipment?.shipmentRef,
        billOfLadingNumber: isRedacted ? undefined : primaryShipment?.billOfLadingNumber,
        manifestId: primaryManifest?.id,
        manifestNumber: primaryManifest?.manifestNumber,
        originPortCode: primaryShipment?.originPortCode ?? 'ROCND',
        destinationPortCode: primaryShipment?.destinationPortCode ?? 'YEADE',
        clearanceWorkflowId: primaryClearance?.id,
        clearanceStatus: primaryClearance?.status,
        clearanceStepLabelEn: primaryClearance?.status === 'awaiting_payment' ? 'Port Dues Settlement' : 'Customs Verification',
        clearanceStepLabelAr: primaryClearance?.status === 'awaiting_payment' ? 'تسوية رسوم الميناء' : 'التحقق الجمركي',
        importerNameEn: isRedacted ? undefined : primaryShipment?.importerNameEn,
        importerNameAr: isRedacted ? undefined : primaryShipment?.importerNameAr,
        isCommercialRedacted: isRedacted,
      };
    });

    return { slots, linkedManifestIds, linkedShipmentIds };
  }

  // Oil tanker port/starboard cargo tanks (COT 1P/1S .. 4P/4S)
  const totalLiquidMt = vesselCall?.cargoToDischargeMt ?? 32000;
  const tankPairs = [
    { num: 4, xStart: 30, xEnd: 42.5, commodityEn: 'Marine Gas Oil (MGO)', commodityAr: 'زيت الديزل البحري' },
    { num: 3, xStart: 43.5, xEnd: 56.0, commodityEn: 'Ultra-Low Sulfur Diesel', commodityAr: 'ديزل منخفض الكبريت' },
    { num: 2, xStart: 57.0, xEnd: 69.5, commodityEn: 'Unleaded Motor Gasoline (95 RON)', commodityAr: 'بنزين سيارات (95 أوكتان)' },
    { num: 1, xStart: 70.5, xEnd: 83.0, commodityEn: 'Jet A-1 Aviation Turbine Fuel', commodityAr: 'وقود الطائرات النفاثة' },
  ];

  const slots: BulkHoldOrTankSlot[] = [];
  tankPairs.forEach((pair) => {
    (['port', 'starboard'] as const).forEach((side) => {
      const suffix = side === 'port' ? 'P' : 'S';
      const code = `COT-${pair.num}${suffix}`;
      const id = `tank-${vessel.id}-${code}`;
      const cap = Math.round((vessel.deadweightTonnage * 0.88) / 8);
      const isDischarged = slotDischargedOverrides[id] ?? false;
      const loadedMt = isDischarged ? 0 : Math.round(totalLiquidMt / 8);
      const centerPct = (pair.xStart + pair.xEnd) / 2;

      slots.push({
        id,
        code,
        kind: 'cargo_tank',
        side,
        nameEn: `Cargo Oil Tank ${pair.num} (${side === 'port' ? 'Port' : 'Starboard'})`,
        nameAr: `خزان الوقود ${pair.num} (${side === 'port' ? 'يسار' : 'يمين'})`,
        xStartPct: pair.xStart,
        xEndPct: pair.xEnd,
        yStartPct: side === 'port' ? 36 : 61,
        yEndPct: side === 'port' ? 60 : 86,
        xMetersFromMidship: Number((((centerPct - 50) / 100) * loa).toFixed(2)),
        yMetersFromCenterline: side === 'port' ? -(vessel.beamMeters * 0.24) : vessel.beamMeters * 0.24,
        zMetersAboveKeel: Number((depthMeters * 0.48).toFixed(2)),
        capacityMt: cap,
        loadedMt,
        fillPct: Math.min(100, Math.round((loadedMt / cap) * 100)),
        commodityEn: pair.commodityEn,
        commodityAr: pair.commodityAr,
        hsCode: isRedacted ? undefined : '2710.19',
        temperatureC: 26.5,
        manifestNumber: vesselCall ? `MNF-OH-${vesselCall.callReference.slice(-4)}` : 'MNF-OH-2604',
        originPortCode: 'AEFJR',
        destinationPortCode: 'YEADE',
        clearanceStatus: 'document_review',
        clearanceStepLabelEn: 'Pipeline & Customs Gauging',
        clearanceStepLabelAr: 'القياس الجمركي والضخ',
        isCommercialRedacted: isRedacted,
      });
    });
  });

  return { slots, linkedManifestIds, linkedShipmentIds };
}

export function computeVesselStabilityMetrics(params: {
  vessel: Vessel;
  mode: 'container' | 'bulk_carrier' | 'oil_tanker';
  depthMeters: number;
  machineryZones: MachineryZone[];
  bays: CargoBaySpec[];
  containerSlots: MappedContainerSlot[];
  bulkOrTankSlots: BulkHoldOrTankSlot[];
}): VesselStabilityMetrics {
  const {
    vessel,
    mode,
    depthMeters,
    machineryZones,
    bays,
    containerSlots,
    bulkOrTankSlots,
  } = params;

  const loa = vessel.lengthOverallMeters;
  const beam = vessel.beamMeters;

  // Lightship weight & center (stern machinery pushes lightship slightly aft of midship)
  const lightshipMt = Math.round(vessel.deadweightTonnage * 0.34);
  const lightshipLcg = -0.028 * loa;
  const lightshipTcg = 0;
  const lightshipVcg = depthMeters * 0.42;

  // Consumables (bunkers + engine fluids)
  const bunkerZones = machineryZones.filter((z) => z.category === 'bunker');
  const consumablesMt = bunkerZones.reduce((sum, z) => sum + (z.currentLoadMt ?? 0), 0);
  const consumablesLcg = -0.30 * loa;
  const consumablesVcg = depthMeters * 0.16;

  // Adjustable Ballast Tanks
  const ballastZones = machineryZones.filter((z) => z.category === 'ballast');
  let totalBallastMt = 0;
  let ballastMomentX = 0;
  let ballastMomentZ = 0;
  for (const bz of ballastZones) {
    const mass = bz.currentLoadMt ?? 0;
    const centerPct = (bz.xStartPct + bz.xEndPct) / 2;
    const xMeters = ((centerPct - 50) / 100) * loa;
    totalBallastMt += mass;
    ballastMomentX += mass * xMeters;
    ballastMomentZ += mass * (depthMeters * 0.18);
  }

  let totalCargoMt = 0;
  let cargoMomentX = 0;
  let cargoMomentY = 0;
  let cargoMomentZ = 0;
  let forwardCargoMt = 0;
  let aftCargoMt = 0;
  let portCargoMt = 0;
  let starboardCargoMt = 0;

  const bayDistributionMap = new Map<string, BayWeightPoint>();
  for (const b of bays) {
    bayDistributionMap.set(b.bay, {
      bayCode: b.bay,
      label: `B${b.bay}`,
      xPct: (b.xStartPct + b.xEndPct) / 2,
      cargoMt: 0,
      holdMt: 0,
      deckMt: 0,
      slotCount: 0,
    });
  }

  if (mode === 'container') {
    for (const slot of containerSlots) {
      if (slot.isDischarged || slot.isEmptySlot) continue;
      const massMt = slot.grossWeightKg / 1000;
      totalCargoMt += massMt;
      cargoMomentX += massMt * slot.xMetersFromMidship;
      cargoMomentY += massMt * slot.yMetersFromCenterline;
      cargoMomentZ += massMt * slot.zMetersAboveKeel;

      if (slot.xMetersFromMidship >= 0) forwardCargoMt += massMt;
      else aftCargoMt += massMt;

      if (slot.yMetersFromCenterline < -0.1) portCargoMt += massMt;
      else if (slot.yMetersFromCenterline > 0.1) starboardCargoMt += massMt;

      const bayEntry = bayDistributionMap.get(slot.coordinate.bay);
      if (bayEntry) {
        bayEntry.cargoMt = Number((bayEntry.cargoMt + massMt).toFixed(1));
        if (slot.coordinate.level === 'hold') {
          bayEntry.holdMt = Number((bayEntry.holdMt + massMt).toFixed(1));
        } else {
          bayEntry.deckMt = Number((bayEntry.deckMt + massMt).toFixed(1));
        }
        bayEntry.slotCount += 1;
      }
    }
  } else {
    for (const slot of bulkOrTankSlots) {
      const massMt = slot.loadedMt;
      totalCargoMt += massMt;
      cargoMomentX += massMt * slot.xMetersFromMidship;
      cargoMomentY += massMt * slot.yMetersFromCenterline;
      cargoMomentZ += massMt * slot.zMetersAboveKeel;

      if (slot.xMetersFromMidship >= 0) forwardCargoMt += massMt;
      else aftCargoMt += massMt;

      if (slot.yMetersFromCenterline < -0.1) portCargoMt += massMt;
      else if (slot.yMetersFromCenterline > 0.1) starboardCargoMt += massMt;

      bayDistributionMap.set(slot.code, {
        bayCode: slot.code,
        label: slot.code,
        xPct: (slot.xStartPct + slot.xEndPct) / 2,
        cargoMt: Number(massMt.toFixed(1)),
        holdMt: Number(massMt.toFixed(1)),
        deckMt: 0,
        slotCount: massMt > 0 ? 1 : 0,
      });
    }
  }

  const totalDisplacementMt = Math.round(
    lightshipMt + consumablesMt + totalBallastMt + totalCargoMt
  );
  const deadweightUsedMt = Math.round(consumablesMt + totalBallastMt + totalCargoMt);
  const dwtUtilizationPct = Number(
    Math.min(100, (deadweightUsedMt / Math.max(1, vessel.deadweightTonnage)) * 100).toFixed(1)
  );

  const lcgFromMidshipMeters = Number(
    (
      (lightshipMt * lightshipLcg +
        consumablesMt * consumablesLcg +
        ballastMomentX +
        cargoMomentX) /
      Math.max(1, totalDisplacementMt)
    ).toFixed(2)
  );
  const lcgPctFromAp = Number(
    Math.max(5, Math.min(95, 50 + (lcgFromMidshipMeters / Math.max(1, loa)) * 100)).toFixed(2)
  );

  const tcgMeters = Number(
    ((lightshipMt * lightshipTcg + cargoMomentY) / Math.max(1, totalDisplacementMt)).toFixed(3)
  );

  const vcgMeters = Number(
    (
      (lightshipMt * lightshipVcg +
        consumablesMt * consumablesVcg +
        ballastMomentZ +
        cargoMomentZ) /
      Math.max(1, totalDisplacementMt)
    ).toFixed(2)
  );

  // Hydrostatic approximation for transverse KM = KB + BM
  const draftEstimate = Math.max(
    4.5,
    vessel.maxDraftMeters * Math.min(1.05, 0.45 + 0.55 * (deadweightUsedMt / vessel.deadweightTonnage))
  );
  const kbMeters = draftEstimate * 0.53;
  const bmMeters = (beam * beam) / (12 * draftEstimate) * 0.86;
  const kmMeters = kbMeters + bmMeters;
  const gmMeters = Number(Math.max(0.1, kmMeters - vcgMeters).toFixed(2));

  // Longitudinal trim (m): positive = trim by bow, negative = trim by stern
  const trimMeters = Number(((lcgFromMidshipMeters / (loa * 0.018)) * 0.42).toFixed(2));

  // Transverse heel angle (deg) from tan(theta) = TCG / GM
  const heelDegrees = Number(
    ((Math.atan2(tcgMeters, Math.max(0.2, gmMeters)) * 180) / Math.PI).toFixed(2)
  );

  const absTrim = Math.abs(trimMeters);
  const absHeel = Math.abs(heelDegrees);

  let stabilityStatus: 'optimal' | 'caution' | 'critical' = 'optimal';
  let advisoryEn = 'Hydrostatic trim, transverse list, and metacentric height (GM) are within SOLAS intact stability envelope.';
  let advisoryAr = 'الميل الطولي والعرضي والارتفاع الميتاسنتري (GM) ضمن الحدود التشغيلية الآمنة.';

  if (gmMeters < 0.45 || absHeel > 3.0 || absTrim > 2.6) {
    stabilityStatus = 'critical';
    advisoryEn =
      gmMeters < 0.45
        ? 'Low metacentric height (GM < 0.45m) — reduce high deck tier stowage or flood double-bottom ballast.'
        : 'Excessive trim or list detected — redistribute bay weights or adjust fore/aft ballast tanks.';
    advisoryAr =
      gmMeters < 0.45
        ? 'انخفاض معامل الاتزان (GM < 0.45m) — يُنصح بتخفيف الطبقات العلوية أو ضخ الصابورة السفلية.'
        : 'تم رصد ميل طولي أو عرضي مرتفع — يرجى إعادة توزيع الأوزان أو موازنة خزانات الصابورة.';
  } else if (gmMeters < 0.85 || absHeel > 1.2 || absTrim > 1.6) {
    stabilityStatus = 'caution';
    advisoryEn = 'Moderate trim or asymmetric row loading — monitor crane discharge sequence to equalize beam list.';
    advisoryAr = 'ميل متوسط أو تفاوت عرضي في الأوزان — يُنصح بمراقبة تسلسل التفريغ بالرافعات.';
  }

  return {
    lightshipMt,
    consumablesMt,
    totalCargoMt: Number(totalCargoMt.toFixed(1)),
    totalBallastMt: Number(totalBallastMt.toFixed(1)),
    totalDisplacementMt,
    deadweightCapacityMt: vessel.deadweightTonnage,
    dwtUtilizationPct,
    lcgFromMidshipMeters,
    lcgPctFromAp,
    tcgMeters,
    vcgMeters,
    gmMeters,
    trimMeters,
    heelDegrees,
    forwardMassMt: Number(forwardCargoMt.toFixed(1)),
    aftMassMt: Number(aftCargoMt.toFixed(1)),
    portMassMt: Number(portCargoMt.toFixed(1)),
    starboardMassMt: Number(starboardCargoMt.toFixed(1)),
    stabilityStatus,
    advisoryEn,
    advisoryAr,
    bayDistribution: Array.from(bayDistributionMap.values()),
  };
}

export function buildVesselSchematicModel(input: SchematicBuildInput): VesselSchematicModel {
  const { vessel, manifests, shipments, isPublicMasked = false, ballastOverrides } = input;
  const mode = resolveSchematicMode(vessel);
  const depthMeters = Number(Math.max(14.5, vessel.maxDraftMeters * 1.48).toFixed(1));
  const machineryZones = buildMachineryZones(vessel, mode, ballastOverrides);

  let bays: CargoBaySpec[] = [];
  let containerSlots: MappedContainerSlot[] = [];
  let bulkOrTankSlots: BulkHoldOrTankSlot[] = [];
  let linkedManifestIds = new Set<string>();
  let linkedShipmentIds = new Set<string>();
  let linkedContainerCount = 0;

  if (mode === 'container') {
    bays = buildContainerBaySpecs(vessel);
    const built = buildContainerSlots(vessel, bays, depthMeters, input);
    containerSlots = built.slots;
    linkedManifestIds = built.linkedManifestIds;
    linkedShipmentIds = built.linkedShipmentIds;
    linkedContainerCount = built.linkedContainerCount;
  } else {
    const built = buildBulkOrTankSlots(vessel, mode, depthMeters, input);
    bulkOrTankSlots = built.slots;
    linkedManifestIds = built.linkedManifestIds;
    linkedShipmentIds = built.linkedShipmentIds;
  }

  // Ensure any direct vessel manifests/shipments are reflected in header counts
  manifests.filter((m) => m.vesselId === vessel.id).forEach((m) => linkedManifestIds.add(m.id));
  shipments
    .filter((s) => linkedManifestIds.has(s.manifestId))
    .forEach((s) => linkedShipmentIds.add(s.id));

  const stability = computeVesselStabilityMetrics({
    vessel,
    mode,
    depthMeters,
    machineryZones,
    bays,
    containerSlots,
    bulkOrTankSlots,
  });

  return {
    vessel,
    mode,
    loaMeters: vessel.lengthOverallMeters,
    beamMeters: vessel.beamMeters,
    depthMeters,
    designDraftMeters: vessel.maxDraftMeters,
    machineryZones,
    bays,
    containerSlots,
    bulkOrTankSlots,
    stability,
    linkedManifestCount: linkedManifestIds.size,
    linkedShipmentCount: linkedShipmentIds.size,
    linkedContainerCount: linkedContainerCount || containerSlots.length,
    isPublicMasked,
  };
}
