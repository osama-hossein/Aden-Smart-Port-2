import {
  canViewSensitiveManifest,
  hasCapability,
} from '../../../security/permissions';
import type {
  CargoCategory,
  CargoItem,
  ClearanceWorkflow,
  ClearanceWorkflowStatus,
  Container,
  ContainerIsoType,
  ContainerStatus,
  Manifest,
  PortCall,
  Shipment,
  UserRole,
  Vessel,
  Voyage,
} from '../../../types/database';
import {
  buildVesselSchematicModel,
  type MappedContainerSlot,
} from '../vesselSchematicLogic';

export type ContainerColorMode = 'category' | 'clearance';

export type CargoVisualBucket =
  | 'refrigerated_food'
  | 'hazardous_chemicals'
  | 'electronics_machinery'
  | 'general_construction';

export type ClearanceVisualBucket =
  | 'cleared'
  | 'in_review'
  | 'inspection_payment'
  | 'on_hold';

export type CargoInteriorPropType =
  | 'pallets'
  | 'barrels'
  | 'vehicles'
  | 'machinery_crates'
  | 'timber_crates';

export interface Container3DItem {
  id: string;
  containerNumber: string;
  isoType: ContainerIsoType;
  bay: string;
  row: string;
  tier: string;
  coordinateCode: string;
  level: 'hold' | 'deck';
  bayIndex: number;
  rowIndex: number;
  tierIndex: number; // 0..5 bottom hold -> top deck
  /** 3D world-space slot position in scene units (X = bow/stern, Y = vertical, Z = port/starboard) */
  position: [number, number, number];
  /** Container dimensions [lengthX, heightY, widthZ] in scene units */
  dimensions: [number, number, number];
  /** Direction to slide container when opened (+1 starboard, -1 port) */
  extractSide: 1 | -1;
  isTrackedDbRecord: boolean;
  isReefer: boolean;
  isHazmat: boolean;
  setTemperatureC?: number;
  currentTemperatureC?: number;
  grossWeightKg: number;
  tareWeightKg: number;
  containerStatus: ContainerStatus;
  cargoCategory: CargoCategory;
  cargoBucket: CargoVisualBucket;
  interiorPropType: CargoInteriorPropType;
  cargoDescriptionEn: string;
  cargoDescriptionAr: string;
  hsCode?: string;
  packageCount?: number;
  packageUnit?: string;
  billOfLadingNumber?: string;
  manifestNumber?: string;
  originPortCode?: string;
  destinationPortCode?: string;
  clearanceStatus: ClearanceWorkflowStatus;
  clearanceBucket: ClearanceVisualBucket;
  clearanceStepLabelEn: string;
  clearanceStepLabelAr: string;
  holdReasonEn?: string;
  holdReasonAr?: string;
  importerNameEn?: string;
  importerNameAr?: string;
  consigneeNameEn?: string;
  consigneeNameAr?: string;
  consigneeOrgId?: string;
  isCommercialRedacted: boolean;
}

export interface TierDescriptor {
  tierIndex: number;
  code: string;
  level: 'hold' | 'deck';
  labelEn: string;
  labelAr: string;
  count: number;
}

export interface Vessel3DModelData {
  vessel: Vessel;
  /** Normalized 3D hull length (along X), beam (along Z), hull depth (along Y) */
  hullLength: number;
  hullBeam: number;
  hullDepth: number;
  deckY: number;
  holdFloorY: number;
  waterlineY: number;
  containers: Container3DItem[];
  tiers: TierDescriptor[];
  bayCentersX: Array<{ bay: string; x: number }>;
  isPublicMasked: boolean;
}

export const CARGO_BUCKET_META: Record<
  CargoVisualBucket,
  {
    colorHex: string;
    accentHex: string;
    labelEn: string;
    labelAr: string;
  }
> = {
  refrigerated_food: {
    colorHex: '#2563eb',
    accentHex: '#60a5fa',
    labelEn: 'Refrigerated / Food',
    labelAr: 'مبردات وأغذية',
  },
  hazardous_chemicals: {
    colorHex: '#dc2626',
    accentHex: '#f87171',
    labelEn: 'Hazardous / Chemicals',
    labelAr: 'مواد خطرة وكيماويات',
  },
  electronics_machinery: {
    colorHex: '#059669',
    accentHex: '#34d399',
    labelEn: 'Electronics / Machinery',
    labelAr: 'إلكترونيات وآلات',
  },
  general_construction: {
    colorHex: '#d97706',
    accentHex: '#fbbf24',
    labelEn: 'General / Construction',
    labelAr: 'بضائع عامة ومواد بناء',
  },
};

export const CLEARANCE_BUCKET_META: Record<
  ClearanceVisualBucket,
  {
    colorHex: string;
    accentHex: string;
    labelEn: string;
    labelAr: string;
  }
> = {
  cleared: {
    colorHex: '#059669',
    accentHex: '#34d399',
    labelEn: 'Cleared / Released',
    labelAr: 'مفرج عنها / مخلصة',
  },
  in_review: {
    colorHex: '#2563eb',
    accentHex: '#60a5fa',
    labelEn: 'Document Review',
    labelAr: 'قيد المراجعة',
  },
  inspection_payment: {
    colorHex: '#d97706',
    accentHex: '#fbbf24',
    labelEn: 'Inspection / Payment',
    labelAr: 'تفتيش / سداد رسوم',
  },
  on_hold: {
    colorHex: '#dc2626',
    accentHex: '#f87171',
    labelEn: 'Customs Hold',
    labelAr: 'حجز جمركي',
  },
};

export function classifyCargoBucket(
  category: CargoCategory,
  isReefer: boolean,
  isHazmat: boolean
): CargoVisualBucket {
  if (isHazmat || category === 'chemicals' || category === 'fuel_products') {
    return 'hazardous_chemicals';
  }
  if (
    isReefer ||
    category === 'foodstuffs' ||
    category === 'pharmaceuticals' ||
    category === 'humanitarian_aid'
  ) {
    return 'refrigerated_food';
  }
  if (
    category === 'electronics' ||
    category === 'machinery' ||
    category === 'vehicles'
  ) {
    return 'electronics_machinery';
  }
  return 'general_construction';
}

export function classifyClearanceBucket(
  status?: ClearanceWorkflowStatus
): ClearanceVisualBucket {
  switch (status) {
    case 'approved':
    case 'released':
      return 'cleared';
    case 'on_hold':
    case 'rejected':
      return 'on_hold';
    case 'inspection_required':
    case 'awaiting_payment':
      return 'inspection_payment';
    case 'initiated':
    case 'document_review':
    default:
      return 'in_review';
  }
}

export function resolveInteriorPropType(
  category: CargoCategory,
  bucket: CargoVisualBucket
): CargoInteriorPropType {
  if (category === 'vehicles') return 'vehicles';
  if (bucket === 'hazardous_chemicals') return 'barrels';
  if (bucket === 'refrigerated_food') return 'pallets';
  if (bucket === 'electronics_machinery') return 'machinery_crates';
  return 'timber_crates';
}

export function getContainerColorHex(
  item: Container3DItem,
  mode: ContainerColorMode
): string {
  if (mode === 'clearance') {
    return CLEARANCE_BUCKET_META[item.clearanceBucket].colorHex;
  }
  return CARGO_BUCKET_META[item.cargoBucket].colorHex;
}

export function isContainerVisibleForTierSlice(
  tierIndex: number,
  selectedTierCap: number,
  isolateSingleTier: boolean
): boolean {
  if (isolateSingleTier) {
    return tierIndex === selectedTierCap;
  }
  return tierIndex <= selectedTierCap;
}

const SIM_CARGO_PROFILES: Array<{
  category: CargoCategory;
  en: string;
  ar: string;
  hsCode: string;
}> = [
  {
    category: 'foodstuffs',
    en: 'Chilled Dairy, Poultry & Cold-Chain Provisions',
    ar: 'منتجات ألبان ودواجن ومواد غذائية مبردة',
    hsCode: '0207.14',
  },
  {
    category: 'pharmaceuticals',
    en: 'Temperature-Controlled Vaccines & Medical Supplies',
    ar: 'أدوية ومستلزمات طبية بسلسلة تبريد محكمة',
    hsCode: '3004.90',
  },
  {
    category: 'chemicals',
    en: 'Class 3 Industrial Solvents & Marine Lubricants (IMO DG)',
    ar: 'مذيبات صناعية وكيماويات مصنفة (شحنة خطرة)',
    hsCode: '3814.00',
  },
  {
    category: 'electronics',
    en: 'Solar Inverters, Grid Switchgear & Telecom Racks',
    ar: 'محولات طاقة شمسية ومعدات شبكات واتصالات',
    hsCode: '8504.40',
  },
  {
    category: 'machinery',
    en: 'Industrial Diesel Generators & Water Desalination Pumps',
    ar: 'مولدات كهربائية صناعية ومضخات تحلية مياه',
    hsCode: '8502.13',
  },
  {
    category: 'vehicles',
    en: 'Commercial Light-Duty Utility Trucks & Spare Axles',
    ar: 'مركبات نقل خفيفة وقطع غيار ميكانيكية',
    hsCode: '8704.21',
  },
  {
    category: 'construction_materials',
    en: 'Reinforced Structural Steel Beams & Ceramic Tiles',
    ar: 'حديد تسليح إنشائي ومواد بناء وسيراميك',
    hsCode: '7214.20',
  },
  {
    category: 'general_merchandise',
    en: 'Packaged Consumer Hardware & Retail Appliances',
    ar: 'أجهزة منزلية ومستلزمات تجارية معبأة',
    hsCode: '8418.21',
  },
];

const SIM_CLEARANCE_STATES: Array<{
  status: ClearanceWorkflowStatus;
  stepEn: string;
  stepAr: string;
  holdEn?: string;
  holdAr?: string;
}> = [
  {
    status: 'released',
    stepEn: 'Customs Release Approved',
    stepAr: 'تم الإفراج الجمركي النهائي',
  },
  {
    status: 'approved',
    stepEn: 'Gate-Out Pass Ready',
    stepAr: 'تصريح الخروج جاهز',
  },
  {
    status: 'document_review',
    stepEn: 'Manifest & B/L Verification',
    stepAr: 'التحقق من المنافيست والبوليصة',
  },
  {
    status: 'inspection_required',
    stepEn: 'X-Ray & Physical Inspection Queue',
    stepAr: 'قيد الفحص بالأشعة والمعاينة',
  },
  {
    status: 'awaiting_payment',
    stepEn: 'Port Dues & Tariff Settlement',
    stepAr: 'بانتظار سداد الرسوم الجمركية',
  },
  {
    status: 'on_hold',
    stepEn: 'Customs Compliance Hold',
    stepAr: 'حجز جمركي لاستكمال المستندات',
    holdEn: 'Pending hazardous material SDS & tariff valuation check.',
    holdAr: 'بانتظار استكمال شهادة السلامة والتقييم الجمركي.',
  },
];

function deterministicHash(seedStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export interface BuildVessel3DInput {
  vessel: Vessel;
  voyages: Voyage[];
  portCalls: PortCall[];
  manifests: Manifest[];
  shipments: Shipment[];
  containers: Container[];
  cargoItems: CargoItem[];
  clearanceWorkflows: ClearanceWorkflow[];
  isPublicMasked?: boolean;
  viewerOrgId?: string;
  viewerRole?: UserRole;
}

const TIER_DEFINITIONS: Array<{
  tierIndex: number;
  code: string;
  level: 'hold' | 'deck';
  labelEn: string;
  labelAr: string;
}> = [
  { tierIndex: 0, code: '02', level: 'hold', labelEn: 'Tier 02 · Hold Bottom', labelAr: 'الطبقة 02 · قاع العنبر' },
  { tierIndex: 1, code: '04', level: 'hold', labelEn: 'Tier 04 · Hold Mid', labelAr: 'الطبقة 04 · وسط العنبر' },
  { tierIndex: 2, code: '06', level: 'hold', labelEn: 'Tier 06 · Hold Upper', labelAr: 'الطبقة 06 · أعلى العنبر' },
  { tierIndex: 3, code: '82', level: 'deck', labelEn: 'Tier 82 · Deck Level 1', labelAr: 'الطبقة 82 · السطح الأول' },
  { tierIndex: 4, code: '84', level: 'deck', labelEn: 'Tier 84 · Deck Level 2', labelAr: 'الطبقة 84 · السطح الثاني' },
  { tierIndex: 5, code: '86', level: 'deck', labelEn: 'Tier 86 · Top Deck', labelAr: 'الطبقة 86 · السطح العلوي' },
];

export function buildVessel3DModelData(input: BuildVessel3DInput): Vessel3DModelData {
  const {
    vessel,
    voyages,
    portCalls,
    manifests,
    shipments,
    containers,
    cargoItems,
    clearanceWorkflows,
    isPublicMasked = false,
    viewerOrgId,
    viewerRole,
  } = input;

  // Always force container-bay stowage synthesis for the 3D container visualizer,
  // even when launched from a multipurpose/bulk vessel, by passing a container-mode copy if needed.
  const effectiveVesselForBays: Vessel =
    vessel.type === 'container' || vessel.type === 'roro' || vessel.type === 'passenger_ferry' || vessel.type === 'tug_pilot'
      ? vessel
      : { ...vessel, type: 'container' };

  const schematic = buildVesselSchematicModel({
    vessel: effectiveVesselForBays,
    voyages,
    portCalls,
    manifests,
    shipments,
    containers,
    cargoItems,
    clearanceWorkflows,
    isPublicMasked,
    viewerOrgId,
  });

  // Normalized 3D ship coordinate space (1 unit ≈ 10 meters)
  const hullLength = 26;
  const hullBeam = 6.6;
  const hullDepth = 3.2;
  const waterlineY = 0;
  const holdFloorY = -0.95;
  const deckY = 1.65;

  // Container geometry units
  const boxHeight = 0.72;
  const boxGapY = 0.04;
  const deckBaseOffset = 0.24; // hatch cover thickness

  const containerById = new Map<string, Container>();
  for (const c of containers) containerById.set(c.id, c);

  const shipmentById = new Map<string, Shipment>();
  for (const s of shipments) shipmentById.set(s.id, s);

  const cargoByContainerId = new Map<string, CargoItem>();
  const cargoByShipmentId = new Map<string, CargoItem>();
  for (const ci of cargoItems) {
    if (ci.containerId) cargoByContainerId.set(ci.containerId, ci);
    if (!cargoByShipmentId.has(ci.shipmentId)) cargoByShipmentId.set(ci.shipmentId, ci);
  }

  // Compute longitudinal X center for each bay (Bays 13, 11, 09, 07, 05, 03, 01 from stern -X to bow +X)
  const bayXMap = new Map<string, number>();
  const bayCentersX: Array<{ bay: string; x: number }> = [];
  const bayPositions: Record<string, number> = {
    '13': -9.4,
    '11': -3.7,
    '09': -1.35,
    '07': 1.0,
    '05': 3.35,
    '03': 5.7,
    '01': 8.05,
  };

  for (const bay of schematic.bays) {
    const x = bayPositions[bay.bay] ?? (bay.xMetersFromMidship / Math.max(1, vessel.lengthOverallMeters)) * hullLength;
    bayXMap.set(bay.bay, x);
    bayCentersX.push({ bay: bay.bay, x });
  }

  const tierCounts = new Map<number, number>();
  const items3D: Container3DItem[] = [];

  for (const slot of schematic.containerSlots) {
    if (slot.isDischarged || slot.isEmptySlot) continue;

    const baySpec = schematic.bays[slot.bayIndex] ?? schematic.bays[0];
    const rowCount = baySpec?.rows.length ?? 6;
    const usableBeam = hullBeam - 1.05; // keep inside hull side walls
    const colPitchZ = usableBeam / rowCount;
    const boxWidthZ = Math.min(0.84, colPitchZ - 0.07);
    const boxLengthX = slot.isoType.startsWith('20') ? 1.55 : 2.02;

    const x = bayXMap.get(slot.coordinate.bay) ?? 0;
    const z = -usableBeam / 2 + colPitchZ * (slot.rowIndex + 0.5);

    const holdTierCount = baySpec?.holdTiers.length ?? 3;
    let y: number;
    let normalizedTierIndex: number;
    if (slot.coordinate.level === 'hold') {
      const localHoldIdx = Math.max(0, baySpec.holdTiers.indexOf(slot.coordinate.tier));
      normalizedTierIndex = localHoldIdx;
      y = holdFloorY + boxHeight / 2 + localHoldIdx * (boxHeight + boxGapY);
    } else {
      const localDeckIdx = Math.max(0, baySpec.deckTiers.indexOf(slot.coordinate.tier));
      normalizedTierIndex = 3 + localDeckIdx;
      y = deckY + deckBaseOffset + boxHeight / 2 + localDeckIdx * (boxHeight + boxGapY);
    }

    // Determine category, description, and clearance status
    const realContainer = slot.containerId ? containerById.get(slot.containerId) : undefined;
    const realShipment = slot.shipmentId ? shipmentById.get(slot.shipmentId) : undefined;
    const consigneeOrgId =
      realContainer?.consigneeOrgId ??
      realShipment?.consigneeOrgId ??
      realShipment?.importerOrgId;

    const allowSensitiveForRole = viewerRole
      ? canViewSensitiveManifest(viewerRole, {
          isPublicSafe: isPublicMasked,
          isOwnerMasked: Boolean(slot.isCommercialRedacted),
          viewerOrgId,
          itemConsigneeOrgId: consigneeOrgId,
        })
      : !slot.isCommercialRedacted;
    const isCommercialRedacted = Boolean(slot.isCommercialRedacted) || !allowSensitiveForRole;
    const allowCustomsNotes = viewerRole
      ? hasCapability(viewerRole, 'canViewCustomsNotes') && !isCommercialRedacted
      : !isCommercialRedacted;

    const realCargo =
      (slot.containerId ? cargoByContainerId.get(slot.containerId) : undefined) ??
      (slot.shipmentId ? cargoByShipmentId.get(slot.shipmentId) : undefined);

    const h = deterministicHash(`${vessel.imoNumber}-${slot.containerNumber}-${slot.coordinate.code}`);

    let cargoCategory: CargoCategory;
    let cargoDescriptionEn = slot.cargoSummaryEn;
    let cargoDescriptionAr = slot.cargoSummaryAr;
    let isReefer = slot.isReefer;
    let isHazmat = slot.isHazmat;
    let hsCode = isCommercialRedacted ? undefined : slot.hsCode;

    if (slot.isTrackedDbRecord && realCargo) {
      cargoCategory = realCargo.category;
      if (!isCommercialRedacted) {
        cargoDescriptionEn = realCargo.descriptionEn;
        cargoDescriptionAr = realCargo.descriptionAr;
        hsCode = realCargo.hsCode;
      } else {
        cargoDescriptionEn = `${slot.isoType} Containerized Cargo (${isReefer ? 'Refrigerated' : isHazmat ? 'IMO Class' : 'Dry'})`;
        cargoDescriptionAr = `شحنة حاوية ${slot.isoType} (${isReefer ? 'مبردة' : isHazmat ? 'خطرة' : 'جافة'})`;
      }
    } else if (isHazmat) {
      cargoCategory = 'chemicals';
      if (isCommercialRedacted) {
        cargoDescriptionEn = `${slot.isoType} IMO Hazmat Container`;
        cargoDescriptionAr = `حاوية مواد خطرة ${slot.isoType}`;
      }
    } else if (isReefer) {
      cargoCategory = h % 3 === 0 ? 'pharmaceuticals' : 'foodstuffs';
      if (isCommercialRedacted) {
        cargoDescriptionEn = `${slot.isoType} Refrigerated Container`;
        cargoDescriptionAr = `حاوية مبردة ${slot.isoType}`;
      }
    } else {
      // Distribute manifest slots across all 4 color-coded visual buckets realistically
      const roll = h % 10;
      let profileIndex: number;
      if (roll <= 1) {
        profileIndex = roll === 0 ? 0 : 1; // Refrigerated/Food (Blue)
        isReefer = true;
      } else if (roll === 2) {
        profileIndex = 2; // Hazardous/Chemicals (Red)
        isHazmat = true;
      } else if (roll >= 3 && roll <= 5) {
        profileIndex = 3 + (h % 3); // Electronics, Machinery, Vehicles (Emerald)
      } else {
        profileIndex = 6 + (h % 2); // Construction & General (Amber)
      }
      const profile = SIM_CARGO_PROFILES[profileIndex];
      cargoCategory = profile.category;
      if (!isCommercialRedacted) {
        cargoDescriptionEn = profile.en;
        cargoDescriptionAr = profile.ar;
        hsCode = profile.hsCode;
      } else {
        cargoDescriptionEn = `${slot.isoType} Containerized Cargo (${isReefer ? 'Refrigerated' : isHazmat ? 'IMO Class' : 'Dry'})`;
        cargoDescriptionAr = `شحنة حاوية ${slot.isoType} (${isReefer ? 'مبردة' : isHazmat ? 'خطرة' : 'جافة'})`;
      }
    }

    const cargoBucket = classifyCargoBucket(cargoCategory, isReefer, isHazmat);
    const interiorPropType = resolveInteriorPropType(cargoCategory, cargoBucket);

    let clearanceStatus: ClearanceWorkflowStatus = slot.clearanceStatus ?? 'document_review';
    let clearanceStepLabelEn = slot.clearanceStepLabelEn ?? 'Manifest Verification';
    let clearanceStepLabelAr = slot.clearanceStepLabelAr ?? 'التحقق من المنافيست';
    let holdReasonEn = slot.holdReasonEn;
    let holdReasonAr = slot.holdReasonAr;

    if (!slot.isTrackedDbRecord) {
      const simClr = SIM_CLEARANCE_STATES[h % SIM_CLEARANCE_STATES.length];
      clearanceStatus = simClr.status;
      clearanceStepLabelEn = simClr.stepEn;
      clearanceStepLabelAr = simClr.stepAr;
      if (allowCustomsNotes) {
        holdReasonEn = simClr.holdEn;
        holdReasonAr = simClr.holdAr;
      } else {
        holdReasonEn = undefined;
        holdReasonAr = undefined;
      }
    }

    const clearanceBucket = classifyClearanceBucket(clearanceStatus);
    const extractSide: 1 | -1 = z >= 0 ? 1 : -1;

    tierCounts.set(normalizedTierIndex, (tierCounts.get(normalizedTierIndex) ?? 0) + 1);

    items3D.push({
      id: slot.id,
      containerNumber: slot.containerNumber,
      isoType: slot.isoType,
      bay: slot.coordinate.bay,
      row: slot.coordinate.row,
      tier: slot.coordinate.tier,
      coordinateCode: slot.coordinate.code,
      level: slot.coordinate.level,
      bayIndex: slot.bayIndex,
      rowIndex: slot.rowIndex,
      tierIndex: normalizedTierIndex,
      position: [Number(x.toFixed(3)), Number(y.toFixed(3)), Number(z.toFixed(3))],
      dimensions: [boxLengthX, boxHeight, boxWidthZ],
      extractSide,
      isTrackedDbRecord: slot.isTrackedDbRecord,
      isReefer,
      isHazmat,
      setTemperatureC: isReefer ? (slot.setTemperatureC ?? -18) : undefined,
      currentTemperatureC: isReefer ? (slot.currentTemperatureC ?? -17.8) : undefined,
      grossWeightKg: slot.grossWeightKg,
      tareWeightKg: slot.tareWeightKg,
      containerStatus: slot.containerStatus,
      cargoCategory,
      cargoBucket,
      interiorPropType,
      cargoDescriptionEn,
      cargoDescriptionAr,
      hsCode,
      packageCount: slot.packageCount,
      packageUnit: slot.packageUnit,
      billOfLadingNumber: isCommercialRedacted ? undefined : slot.billOfLadingNumber,
      manifestNumber: isCommercialRedacted ? undefined : slot.manifestNumber,
      originPortCode: slot.originPortCode,
      destinationPortCode: slot.destinationPortCode,
      clearanceStatus,
      clearanceBucket,
      clearanceStepLabelEn,
      clearanceStepLabelAr,
      holdReasonEn: allowCustomsNotes ? holdReasonEn : undefined,
      holdReasonAr: allowCustomsNotes ? holdReasonAr : undefined,
      importerNameEn: isCommercialRedacted
        ? undefined
        : (slot.importerNameEn ?? slot.consigneeNameEn),
      importerNameAr: isCommercialRedacted
        ? undefined
        : (slot.importerNameAr ?? slot.consigneeNameAr),
      consigneeNameEn: isCommercialRedacted ? undefined : slot.consigneeNameEn,
      consigneeNameAr: isCommercialRedacted ? undefined : slot.consigneeNameAr,
      consigneeOrgId,
      isCommercialRedacted,
    });

    // Keep linter happy about holdTierCount usage
    void holdTierCount;
  }

  const tiers: TierDescriptor[] = TIER_DEFINITIONS.map((t) => ({
    ...t,
    count: tierCounts.get(t.tierIndex) ?? 0,
  }));

  return {
    vessel,
    hullLength,
    hullBeam,
    hullDepth,
    deckY,
    holdFloorY,
    waterlineY,
    containers: items3D,
    tiers,
    bayCentersX,
    isPublicMasked,
  };
}

export function formatSlotWeightMt(grossWeightKg: number): string {
  return `${(grossWeightKg / 1000).toFixed(1)} MT (${grossWeightKg.toLocaleString('en-US')} kg)`;
}

export type { MappedContainerSlot };
