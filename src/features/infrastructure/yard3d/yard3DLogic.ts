import {
  canViewSensitiveManifest,
} from '../../../security/permissions';
import type {
  CargoCategory,
  CargoItem,
  ClearanceWorkflow,
  ClearanceWorkflowStatus,
  Container,
  ContainerIsoType,
  ContainerStatus,
  Organization,
  Shipment,
  Terminal,
  UserRole,
  Warehouse,
} from '../../../types/database';
import {
  CARGO_BUCKET_META,
  classifyCargoBucket,
  resolveInteriorPropType,
  type CargoInteriorPropType,
  type CargoVisualBucket,
} from '../../maritime/vessel3d/vessel3DLogic';

export type YardColorMode = 'category' | 'clearance';

export type YardClearanceStatusBucket = 'in_yard_inspection' | 'cleared_ready';

export type YardZoneKey =
  | 'all'
  | 'ACT'
  | 'MW'
  | 'OH'
  | 'wh-act-cy1'
  | 'wh-act-rf1'
  | 'wh-mw-shed1'
  | 'wh-mw-silo';

export type YardCargoKind = 'container_40' | 'container_20' | 'warehouse_bulk';

export interface YardCameraFocus {
  key: string;
  labelEn: string;
  labelAr: string;
  terminalCode: 'ALL' | 'ACT' | 'MW' | 'OH';
  position: [number, number, number];
  target: [number, number, number];
}

export interface YardBlockSpec {
  code: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  labelEn: string;
  labelAr: string;
  terminalCode: 'ACT' | 'MW';
  warehouseId: string;
  /** World-space center [x, z] of the block pad */
  center: [number, number];
  /** Pad footprint [widthX, depthZ] */
  size: [number, number];
  isReeferBlock: boolean;
  isHazmatBlock: boolean;
  bays: number;
  rows: number;
  maxTiers: number;
}

export interface YardCargoItem3D {
  id: string;
  kind: YardCargoKind;
  /** Container number (e.g. MSCU4829104) or Warehouse Lot ID (e.g. BULK-SILO-A01) */
  referenceCode: string;
  isoType?: ContainerIsoType;
  terminalCode: 'ACT' | 'MW' | 'OH';
  warehouseId: string;
  warehouseCode: string;
  warehouseNameEn: string;
  warehouseNameAr: string;
  blockCode: string;
  slotLabel: string;
  /** 3D world-space center of the cargo box [x, y, z] */
  position: [number, number, number];
  /** Box dimensions [lengthX, heightY, widthZ] in scene units */
  dimensions: [number, number, number];
  /** Rotation around Y in radians */
  rotationY: number;
  /** True when backed directly by an app database record */
  isTrackedDbRecord: boolean;
  isReefer: boolean;
  isHazmat: boolean;
  setTemperatureC?: number;
  currentTemperatureC?: number;
  grossWeightKg: number;
  cargoCategory: CargoCategory;
  cargoBucket: CargoVisualBucket;
  interiorPropType: CargoInteriorPropType;
  /** Number of packages/units inside this container or bulk lot (bound to Shipment/CargoItem) */
  itemCount: number;
  packageUnit: string;
  cargoNameEn: string;
  cargoNameAr: string;
  hsCode?: string;
  shipmentId?: string;
  shipmentRef?: string;
  billOfLadingNumber?: string;
  importerNameEn?: string;
  importerNameAr?: string;
  consigneeOrgId?: string;
  isOwnerMasked: boolean;
  ownerMaskReason?: 'public_policy' | 'other_organization';
  containerStatus?: ContainerStatus;
  clearanceStatus: ClearanceWorkflowStatus;
  clearanceBucket: YardClearanceStatusBucket;
  clearanceNoteEn: string;
  clearanceNoteAr: string;
  arrivalDateIso: string;
  storageDays: number;
}

export interface PortYard3DModelData {
  items: YardCargoItem3D[];
  blocks: YardBlockSpec[];
  cameraTargets: Record<string, YardCameraFocus>;
  stats: {
    totalUnits: number;
    containerCount: number;
    warehouseBulkCount: number;
    clearedCount: number;
    inYardInspectionCount: number;
    trackedDbCount: number;
    byTerminal: Record<'ACT' | 'MW' | 'OH', number>;
  };
  isPublicMasked: boolean;
}

export { CARGO_BUCKET_META, resolveInteriorPropType };
export type { CargoInteriorPropType, CargoVisualBucket };

export const YARD_CLEARANCE_META: Record<
  YardClearanceStatusBucket,
  {
    colorHex: string;
    accentHex: string;
    labelEn: string;
    labelAr: string;
  }
> = {
  in_yard_inspection: {
    colorHex: '#f59e0b',
    accentHex: '#fbbf24',
    labelEn: 'In Yard / Under Inspection',
    labelAr: 'في الساحة / قيد التفتيش',
  },
  cleared_ready: {
    colorHex: '#10b981',
    accentHex: '#34d399',
    labelEn: 'Customs Cleared / Ready for Pickup',
    labelAr: 'مخلّص جمركياً / جاهز للاستلام',
  },
};

/**
 * Physical layout of Aden's designated container stacking blocks (Blocks A–F).
 * Coordinate system (1 unit ≈ 8 meters):
 *   -X = West (Oil Harbor -> ACT Terminal), +X = East (Ma'alla Terminal)
 *   -Z = Landward (North / Yard & Warehouses), +Z = Seaward (South / Quay Wall & Aden Harbor)
 */
export const YARD_BLOCKS: YardBlockSpec[] = [
  {
    code: 'A',
    labelEn: 'Block A · Import Dry Yard',
    labelAr: 'بلوك A · ساحة الواردات الجافة',
    terminalCode: 'ACT',
    warehouseId: 'wh-act-cy1',
    center: [-16.5, -2.5],
    size: [9.2, 5.4],
    isReeferBlock: false,
    isHazmatBlock: false,
    bays: 4,
    rows: 3,
    maxTiers: 3,
  },
  {
    code: 'B',
    labelEn: 'Block B · Electronics & Machinery',
    labelAr: 'بلوك B · الإلكترونيات والآلات',
    terminalCode: 'ACT',
    warehouseId: 'wh-act-cy1',
    center: [-5.5, -2.5],
    size: [9.2, 5.4],
    isReeferBlock: false,
    isHazmatBlock: false,
    bays: 4,
    rows: 3,
    maxTiers: 3,
  },
  {
    code: 'C',
    labelEn: 'Block C · Reefer & Cold Chain (C2)',
    labelAr: 'بلوك C · الحاويات المبردة (C2)',
    terminalCode: 'ACT',
    warehouseId: 'wh-act-rf1',
    center: [-16.5, -10.5],
    size: [9.2, 5.4],
    isReeferBlock: true,
    isHazmatBlock: false,
    bays: 4,
    rows: 3,
    maxTiers: 3,
  },
  {
    code: 'D',
    labelEn: 'Block D · Transshipment & Heavy',
    labelAr: 'بلوك D · الترانزيت والحمولات الثقيلة',
    terminalCode: 'ACT',
    warehouseId: 'wh-act-cy1',
    center: [-5.5, -10.5],
    size: [9.2, 5.4],
    isReeferBlock: false,
    isHazmatBlock: false,
    bays: 4,
    rows: 3,
    maxTiers: 3,
  },
  {
    code: 'E',
    labelEn: 'Block E · Empty & General Stack',
    labelAr: 'بلوك E · الحاويات الفارغة والعامة',
    terminalCode: 'ACT',
    warehouseId: 'wh-act-cy1',
    center: [-16.5, -18.2],
    size: [9.2, 4.8],
    isReeferBlock: false,
    isHazmatBlock: false,
    bays: 4,
    rows: 3,
    maxTiers: 3,
  },
  {
    code: 'F',
    labelEn: 'Block F · Hazmat & Ma\'alla Staging',
    labelAr: 'بلوك F · المواد الخطرة وساحة المعلا',
    terminalCode: 'MW',
    warehouseId: 'wh-mw-shed1',
    center: [7.5, -2.5],
    size: [8.8, 5.2],
    isReeferBlock: false,
    isHazmatBlock: true,
    bays: 4,
    rows: 3,
    maxTiers: 2,
  },
];

export const PORT_CAMERA_PRESETS: Record<YardZoneKey, YardCameraFocus> = {
  all: {
    key: 'all',
    labelEn: 'Full Port Overview',
    labelAr: 'نظرة شاملة للميناء',
    terminalCode: 'ALL',
    position: [-2.0, 29.0, 38.0],
    target: [-3.5, 0.5, -6.5],
  },
  ACT: {
    key: 'ACT',
    labelEn: 'ACT Container Terminal',
    labelAr: 'محطة عدن للحاويات (ACT)',
    terminalCode: 'ACT',
    position: [-11.0, 17.5, 19.5],
    target: [-11.0, 1.0, -7.5],
  },
  MW: {
    key: 'MW',
    labelEn: "Ma'alla Terminal",
    labelAr: 'محطة المعلا (MW)',
    terminalCode: 'MW',
    position: [15.0, 16.5, 18.0],
    target: [14.5, 1.2, -7.5],
  },
  OH: {
    key: 'OH',
    labelEn: 'Oil Harbor',
    labelAr: 'ميناء الزيت (OH)',
    terminalCode: 'OH',
    position: [-33.0, 14.5, 16.5],
    target: [-35.5, 1.2, -5.0],
  },
  'wh-act-cy1': {
    key: 'wh-act-cy1',
    labelEn: 'ACT North Yard (CY-NORTH)',
    labelAr: 'الساحة الشمالية (CY-NORTH)',
    terminalCode: 'ACT',
    position: [-9.5, 14.0, 8.5],
    target: [-11.0, 1.0, -8.5],
  },
  'wh-act-rf1': {
    key: 'wh-act-rf1',
    labelEn: 'Reefer Block C2',
    labelAr: 'مجمع المبردات C2',
    terminalCode: 'ACT',
    position: [-16.5, 10.5, 1.5],
    target: [-16.5, 1.0, -10.5],
  },
  'wh-mw-shed1': {
    key: 'wh-mw-shed1',
    labelEn: "Ma'alla Transit Shed 3",
    labelAr: 'المستودع المغطى 3',
    terminalCode: 'MW',
    position: [11.5, 11.5, 1.5],
    target: [11.5, 1.2, -12.0],
  },
  'wh-mw-silo': {
    key: 'wh-mw-silo',
    labelEn: 'Aden Grain Silos',
    labelAr: 'صوامع الغلال',
    terminalCode: 'MW',
    position: [23.5, 13.0, 4.0],
    target: [23.0, 2.2, -11.0],
  },
};

export function resolveYardClearanceBucket(
  containerStatus?: ContainerStatus,
  clearanceStatus?: ClearanceWorkflowStatus
): YardClearanceStatusBucket {
  if (
    containerStatus === 'cleared' ||
    containerStatus === 'gate_out' ||
    clearanceStatus === 'approved' ||
    clearanceStatus === 'released'
  ) {
    return 'cleared_ready';
  }
  return 'in_yard_inspection';
}

export function getYardItemColorHex(item: YardCargoItem3D, mode: YardColorMode): string {
  if (mode === 'clearance') {
    return YARD_CLEARANCE_META[item.clearanceBucket].colorHex;
  }
  return CARGO_BUCKET_META[item.cargoBucket].colorHex;
}

export function computeStorageDays(
  arrivalIso: string | undefined,
  fallbackDwellDays?: number,
  referenceNowIso = '2026-12-13T12:00:00.000Z'
): number {
  if (typeof fallbackDwellDays === 'number' && fallbackDwellDays > 0) {
    return Math.round(fallbackDwellDays);
  }
  if (!arrivalIso) return 1;
  const arrivalMs = Date.parse(arrivalIso);
  const nowMs = Date.parse(referenceNowIso);
  if (Number.isNaN(arrivalMs) || Number.isNaN(nowMs)) {
    return Math.max(1, Math.round(fallbackDwellDays ?? 1));
  }
  const diffDays = Math.max(0, Math.round((nowMs - arrivalMs) / (1000 * 60 * 60 * 24)));
  return Math.max(1, diffDays);
}

export function formatStorageDuration(
  days: number,
  localize: (en: string, ar: string) => string
): string {
  const safeDays = Math.max(0, Math.round(days));
  if (safeDays === 0) {
    return localize('< 24 hours (Arrived today)', 'أقل من 24 ساعة (وصلت اليوم)');
  }
  if (safeDays === 1) {
    return localize('1 day (24 hrs)', 'يوم واحد (24 ساعة)');
  }
  return localize(`${safeDays} days (${safeDays * 24} hrs)`, `${safeDays} أيام (${safeDays * 24} ساعة)`);
}

function deterministicHash(seedStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const SIM_YARD_CARGO_PROFILES: Array<{
  category: CargoCategory;
  en: string;
  ar: string;
  hsCode: string;
  defaultUnit: string;
  baseCount: number;
  isReefer?: boolean;
  isHazmat?: boolean;
  tempC?: number;
}> = [
  {
    category: 'foodstuffs',
    en: 'Chilled Dairy, Poultry & Cold-Chain Provisions',
    ar: 'ألبان ودواجن مجمدة ومواد غذائية مبردة',
    hsCode: '0207.14',
    defaultUnit: 'CARTONS',
    baseCount: 1240,
    isReefer: true,
    tempC: -18,
  },
  {
    category: 'pharmaceuticals',
    en: 'Cold-Chain Essential Vaccines & Medical Supplies',
    ar: 'لقاحات طبية وأدوية بسلسلة تبريد محكمة',
    hsCode: '3004.90',
    defaultUnit: 'PALLETS',
    baseCount: 24,
    isReefer: true,
    tempC: 4,
  },
  {
    category: 'chemicals',
    en: 'IMO Class 3 Industrial Solvents & Lubricant Drums',
    ar: 'مذيبات صناعية وبراميل كيماويات مصنفة خطرة',
    hsCode: '3814.00',
    defaultUnit: 'DRUMS',
    baseCount: 64,
    isHazmat: true,
  },
  {
    category: 'fuel_products',
    en: 'Refined Aviation Fuel Additives & Marine Lubricants',
    ar: 'إضافات وقود الطائرات وزيوت بحرية مكررة',
    hsCode: '2710.19',
    defaultUnit: 'DRUMS',
    baseCount: 48,
    isHazmat: true,
  },
  {
    category: 'electronics',
    en: 'Solar Inverters, Lithium Battery Banks & Grid Switchgear',
    ar: 'محولات طاقة شمسية وبطاريات ولوحات توزيع كهربائية',
    hsCode: '8504.40',
    defaultUnit: 'CRATES',
    baseCount: 38,
  },
  {
    category: 'machinery',
    en: 'Industrial Diesel Generators & Desalination Pumps',
    ar: 'مولدات ديزل صناعية ومضخات تحلية مياه',
    hsCode: '8502.13',
    defaultUnit: 'SKIDS',
    baseCount: 12,
  },
  {
    category: 'construction_materials',
    en: 'Structural Steel Rebar Bundles & Ceramic Tiles',
    ar: 'حديد تسليح إنشائي ومواد بناء وسيراميك',
    hsCode: '7214.20',
    defaultUnit: 'BUNDLES',
    baseCount: 86,
  },
  {
    category: 'general_merchandise',
    en: 'Packaged Retail Appliances & Consumer Textiles',
    ar: 'أجهزة منزلية ومنتجات استهلاكية معبأة',
    hsCode: '8418.21',
    defaultUnit: 'PALLETS',
    baseCount: 32,
  },
  {
    category: 'vehicles',
    en: 'Commercial Light-Duty Pickup Trucks & Utility Vans (CKD/Ro-Ro)',
    ar: 'مركبات نقل خفيفة وشاحنات خدمية مؤمنة داخل الحاوية',
    hsCode: '8704.21',
    defaultUnit: 'VEHICLES',
    baseCount: 2,
  },
];

const SIM_IMPORTERS: Array<{ orgId: string; en: string; ar: string }> = [
  {
    orgId: 'org-redsea-trading',
    en: 'Red Sea Trading & Imports Co.',
    ar: 'شركة البحر الأحمر للتجارة والاستيراد',
  },
  {
    orgId: 'org-alrashed-foods',
    en: 'Al-Rashed Food & Grain Group',
    ar: 'مجموعة الراشد للأغذية والحبوب',
  },
  {
    orgId: 'org-saba-pharma',
    en: 'Saba Medical & Cold Chain Ltd.',
    ar: 'شركة سبأ للمستلزمات الطبية وسلاسل التبريد',
  },
  {
    orgId: 'org-aden-gulf-agent',
    en: 'Aden Industrial Supply Consortium',
    ar: 'اتحاد عدن للتوريدات الصناعية',
  },
];

function parseBlockLetter(blockStr: string | undefined, isReefer: boolean, isHazmat: boolean): YardBlockSpec['code'] {
  if (blockStr) {
    const first = blockStr.trim().toUpperCase().charAt(0);
    if (first === 'A' || first === 'B' || first === 'C' || first === 'D' || first === 'E' || first === 'F') {
      return first;
    }
  }
  if (isHazmat) return 'F';
  if (isReefer) return 'C';
  return 'A';
}

function getSlotWorldPosition(
  block: YardBlockSpec,
  bayIdx: number,
  rowIdx: number,
  tierIdx: number,
  is20Ft: boolean
): { position: [number, number, number]; dimensions: [number, number, number] } {
  const boxHeight = 0.78;
  const boxGapY = 0.04;
  const boxWidthZ = 0.92;
  const boxLengthX = is20Ft ? 1.48 : 1.98;

  const usableX = block.size[0] - 0.8;
  const usableZ = block.size[1] - 0.9;
  const bayStep = usableX / block.bays;
  const rowStep = usableZ / block.rows;

  const x = block.center[0] - usableX / 2 + bayStep * (bayIdx + 0.5);
  const z = block.center[1] - usableZ / 2 + rowStep * (rowIdx + 0.5);
  const y = 0.14 + boxHeight / 2 + tierIdx * (boxHeight + boxGapY);

  return {
    position: [Number(x.toFixed(3)), Number(y.toFixed(3)), Number(z.toFixed(3))],
    dimensions: [boxLengthX, boxHeight, boxWidthZ],
  };
}

export interface BuildPortYard3DInput {
  terminals: Terminal[];
  warehouses: Warehouse[];
  containers: Container[];
  shipments: Shipment[];
  cargoItems: CargoItem[];
  clearanceWorkflows: ClearanceWorkflow[];
  organizations?: Organization[];
  isPublicMasked?: boolean;
  viewerOrgId?: string;
  viewerRole?: UserRole;
}

export function buildPortYard3DModel(input: BuildPortYard3DInput): PortYard3DModelData {
  const {
    warehouses,
    containers,
    shipments,
    cargoItems,
    clearanceWorkflows,
    organizations = [],
    isPublicMasked = false,
    viewerOrgId,
    viewerRole,
  } = input;

  const shipmentById = new Map<string, Shipment>();
  for (const s of shipments) shipmentById.set(s.id, s);

  const clearanceByShipmentId = new Map<string, ClearanceWorkflow>();
  for (const cw of clearanceWorkflows) clearanceByShipmentId.set(cw.shipmentId, cw);

  const cargoByContainerId = new Map<string, CargoItem>();
  const cargoByShipmentId = new Map<string, CargoItem>();
  for (const ci of cargoItems) {
    if (ci.containerId) cargoByContainerId.set(ci.containerId, ci);
    if (!cargoByShipmentId.has(ci.shipmentId)) cargoByShipmentId.set(ci.shipmentId, ci);
  }

  const orgById = new Map<string, Organization>();
  for (const org of organizations) orgById.set(org.id, org);

  const warehouseById = new Map<string, Warehouse>();
  for (const wh of warehouses) warehouseById.set(wh.id, wh);

  const blockByCode = new Map<YardBlockSpec['code'], YardBlockSpec>();
  for (const b of YARD_BLOCKS) blockByCode.set(b.code, b);

  // Track occupied slots per block: key = `${blockCode}-${bay}-${row}-${tier}`
  const occupiedSlots = new Set<string>();
  const stackHeight = new Map<string, number>(); // `${blockCode}-${bay}-${row}` -> next tier index
  const items: YardCargoItem3D[] = [];

  const checkMasking = (
    ownerOrgId: string | undefined
  ): { masked: boolean; reason?: 'public_policy' | 'other_organization' } => {
    if (isPublicMasked) return { masked: true, reason: 'public_policy' };
    if (viewerOrgId && ownerOrgId && ownerOrgId !== viewerOrgId) {
      return { masked: true, reason: 'other_organization' };
    }
    if (viewerOrgId && !ownerOrgId) {
      return { masked: true, reason: 'other_organization' };
    }
    if (
      viewerRole &&
      !canViewSensitiveManifest(viewerRole, {
        isPublicSafe: isPublicMasked,
        isOwnerMasked: false,
        viewerOrgId,
        itemConsigneeOrgId: ownerOrgId,
      })
    ) {
      return { masked: true, reason: 'public_policy' };
    }
    return { masked: false };
  };

  const reserveSlotInBlock = (
    block: YardBlockSpec,
    preferredBay: number,
    preferredRow: number,
    preferredTier?: number
  ): { bay: number; row: number; tier: number } | null => {
    const tryCell = (bay: number, row: number): { bay: number; row: number; tier: number } | null => {
      const cellKey = `${block.code}-${bay}-${row}`;
      const currentH = stackHeight.get(cellKey) ?? 0;
      const tier =
        preferredTier !== undefined && preferredTier >= currentH && preferredTier < block.maxTiers
          ? preferredTier
          : currentH;
      if (tier >= block.maxTiers) return null;
      const slotKey = `${cellKey}-${tier}`;
      if (occupiedSlots.has(slotKey)) return null;
      occupiedSlots.add(slotKey);
      stackHeight.set(cellKey, Math.max(currentH, tier + 1));
      return { bay, row, tier };
    };

    const clampedBay = Math.max(0, Math.min(block.bays - 1, preferredBay));
    const clampedRow = Math.max(0, Math.min(block.rows - 1, preferredRow));
    const direct = tryCell(clampedBay, clampedRow);
    if (direct) return direct;

    for (let t = 0; t < block.maxTiers; t++) {
      for (let b = 0; b < block.bays; b++) {
        for (let r = 0; r < block.rows; r++) {
          const cellKey = `${block.code}-${b}-${r}`;
          if ((stackHeight.get(cellKey) ?? 0) === t) {
            const res = tryCell(b, r);
            if (res) return res;
          }
        }
      }
    }
    return null;
  };

  // 1. Place all REAL land-side database containers into their exact Blocks A–F slots
  const landContainers = containers.filter(
    (c) => c.status !== 'on_vessel' && c.status !== 'gate_out'
  );

  for (const cnt of landContainers) {
    const blockCode = parseBlockLetter(cnt.yardLocation?.block, cnt.isReefer, cnt.isHazmat);
    const block = blockByCode.get(blockCode) ?? YARD_BLOCKS[0];

    const parsedBay = cnt.yardLocation?.bay ? Number(cnt.yardLocation.bay) % block.bays : 0;
    const parsedRow = cnt.yardLocation?.row ? Number(cnt.yardLocation.row) % block.rows : 0;
    const slot = reserveSlotInBlock(block, parsedBay, parsedRow);
    if (!slot) continue;

    const is20Ft = cnt.isoType.startsWith('20');
    const { position, dimensions } = getSlotWorldPosition(
      block,
      slot.bay,
      slot.row,
      slot.tier,
      is20Ft
    );

    const shipment = cnt.shipmentId ? shipmentById.get(cnt.shipmentId) : undefined;
    const clearance = shipment ? clearanceByShipmentId.get(shipment.id) : undefined;
    const cargo =
      cargoByContainerId.get(cnt.id) ??
      (shipment ? cargoByShipmentId.get(shipment.id) : undefined);

    const ownerOrgId = cnt.consigneeOrgId ?? shipment?.importerOrgId ?? shipment?.consigneeOrgId;
    const org = ownerOrgId ? orgById.get(ownerOrgId) : undefined;
    const mask = checkMasking(ownerOrgId);

    const cargoCategory: CargoCategory =
      cargo?.category ??
      (cnt.isHazmat
        ? 'chemicals'
        : cnt.isReefer
          ? 'foodstuffs'
          : cnt.loadStatus === 'empty'
            ? 'general_merchandise'
            : 'machinery');

    const cargoBucket = classifyCargoBucket(cargoCategory, cnt.isReefer, cnt.isHazmat);
    const interiorPropType = resolveInteriorPropType(cargoCategory, cargoBucket);
    const itemCount =
      cnt.loadStatus === 'empty'
        ? 0
        : cargo?.quantity ??
          (shipment && shipment.containerCount > 0
            ? Math.max(1, Math.round(shipment.totalPackages / shipment.containerCount))
            : 24);
    const packageUnit =
      cnt.loadStatus === 'empty'
        ? 'EMPTY'
        : cargo?.unit ?? shipment?.packageType ?? 'PALLETS';
    const clearanceStatus: ClearanceWorkflowStatus =
      clearance?.status ??
      (cnt.status === 'cleared'
        ? 'released'
        : cnt.status === 'customs_hold'
          ? 'on_hold'
          : 'inspection_required');
    const clearanceBucket = resolveYardClearanceBucket(cnt.status, clearanceStatus);

    const wh =
      (cnt.warehouseId ? warehouseById.get(cnt.warehouseId) : undefined) ??
      warehouseById.get(block.warehouseId);

    const arrivalIso = cnt.dischargedAt ?? cnt.createdAt ?? '2026-12-11T08:00:00.000Z';
    const storageDays = computeStorageDays(arrivalIso, cnt.dwellDays);

    const defaultEmptyEn =
      cnt.loadStatus === 'empty'
        ? `Empty ${cnt.isoType} Positioning Unit`
        : `${cnt.isoType} Containerized Cargo`;
    const defaultEmptyAr =
      cnt.loadStatus === 'empty'
        ? `حاوية فارغة ${cnt.isoType} قيد إعادة التموضع`
        : `شحنة حاوية ${cnt.isoType}`;

    const cargoNameEn = mask.masked
      ? `${cnt.isoType} ${cnt.isReefer ? 'Refrigerated' : cnt.isHazmat ? 'IMO Hazmat' : 'Dry'} Yard Unit`
      : cargo?.descriptionEn ?? defaultEmptyEn;
    const cargoNameAr = mask.masked
      ? `حاوية ساحة ${cnt.isoType} (${cnt.isReefer ? 'مبردة' : cnt.isHazmat ? 'خطرة' : 'جافة'})`
      : cargo?.descriptionAr ?? defaultEmptyAr;

    const bayDisp = cnt.yardLocation?.bay ?? String(slot.bay + 1).padStart(2, '0');
    const rowDisp = cnt.yardLocation?.row ?? String(slot.row + 1).padStart(2, '0');
    const tierDisp = cnt.yardLocation?.tier ?? slot.tier + 1;

    items.push({
      id: cnt.id,
      kind: is20Ft ? 'container_20' : 'container_40',
      referenceCode: cnt.containerNumber,
      isoType: cnt.isoType,
      terminalCode: block.terminalCode,
      warehouseId: wh?.id ?? block.warehouseId,
      warehouseCode: wh?.code ?? (block.isReeferBlock ? 'RF-BLOCK-C2' : 'CY-NORTH'),
      warehouseNameEn: wh?.nameEn ?? block.labelEn,
      warehouseNameAr: wh?.nameAr ?? block.labelAr,
      blockCode: `Block ${block.code}`,
      slotLabel: `${block.terminalCode} · Block ${cnt.yardLocation?.block ?? block.code} · Bay ${bayDisp} · Row ${rowDisp} · T${tierDisp}`,
      position,
      dimensions,
      rotationY: 0,
      isTrackedDbRecord: true,
      isReefer: cnt.isReefer,
      isHazmat: cnt.isHazmat,
      setTemperatureC: cnt.setTemperatureC,
      currentTemperatureC: cnt.currentTemperatureC,
      grossWeightKg: cnt.grossWeightKg,
      cargoCategory,
      cargoBucket,
      interiorPropType,
      itemCount,
      packageUnit,
      cargoNameEn,
      cargoNameAr,
      hsCode: mask.masked ? undefined : cargo?.hsCode,
      shipmentId: shipment?.id ?? cnt.shipmentId,
      shipmentRef: mask.masked ? undefined : shipment?.shipmentRef,
      billOfLadingNumber: mask.masked ? undefined : cnt.billOfLadingNumber ?? shipment?.billOfLadingNumber,
      importerNameEn: mask.masked
        ? undefined
        : shipment?.importerNameEn ?? org?.nameEn ?? 'Port Equipment Pool (Empty)',
      importerNameAr: mask.masked
        ? undefined
        : shipment?.importerNameAr ?? org?.nameAr ?? 'مجمع معدات الميناء (فارغة)',
      consigneeOrgId: ownerOrgId,
      isOwnerMasked: mask.masked,
      ownerMaskReason: mask.reason,
      containerStatus: cnt.status,
      clearanceStatus,
      clearanceBucket,
      clearanceNoteEn:
        clearance?.steps.find((s) => s.key === clearance.currentStepKey)?.labelEn ??
        (clearanceBucket === 'cleared_ready'
          ? 'Customs Cleared · Gate-Out Ready'
          : cnt.status === 'customs_hold'
            ? 'On Customs Hold · Inspection Required'
            : 'In Yard · Awaiting Customs Release'),
      clearanceNoteAr:
        clearance?.steps.find((s) => s.key === clearance.currentStepKey)?.labelAr ??
        (clearanceBucket === 'cleared_ready'
          ? 'تم الإفراج الجمركي · جاهز للاستلام'
          : cnt.status === 'customs_hold'
            ? 'حجز جمركي · قيد التفتيش والمعاينة'
            : 'في الساحة · بانتظار التخليص الجمركي'),
      arrivalDateIso: arrivalIso,
      storageDays,
    });
  }

  // 2. Populate realistic container stacks across Blocks A–F (respecting live yard density)
  const BLOCK_TARGET_COUNTS: Record<YardBlockSpec['code'], number> = {
    A: 22,
    B: 20,
    C: 18,
    D: 19,
    E: 16,
    F: 12,
  };
  const CARRIER_PREFIXES = ['MSCU', 'MAEU', 'CMAU', 'HLXU', 'OOLU', 'ONEU', 'HLCU'];

  for (const block of YARD_BLOCKS) {
    const existingInBlock = items.filter((i) => i.blockCode === `Block ${block.code}`).length;
    const targetCount = BLOCK_TARGET_COUNTS[block.code];
    const wh = warehouseById.get(block.warehouseId);

    for (let idx = existingInBlock; idx < targetCount; idx++) {
      const seed = `YARD-${block.code}-${idx}`;
      const h = deterministicHash(seed);
      const prefBay = h % block.bays;
      const prefRow = Math.floor(h / 7) % block.rows;
      const slot = reserveSlotInBlock(block, prefBay, prefRow);
      if (!slot) break;

      const is20Ft = h % 3 === 0;
      const isoType: ContainerIsoType = block.isReeferBlock
        ? '40RF'
        : block.isHazmatBlock && h % 2 === 0
          ? '20TK'
          : is20Ft
            ? '20GP'
            : '40HC';
      const { position, dimensions } = getSlotWorldPosition(
        block,
        slot.bay,
        slot.row,
        slot.tier,
        isoType.startsWith('20')
      );

      // Select realistic cargo category per block specialty (including Ro-Ro/Vehicles in Blocks B & D)
      let profileIdx: number;
      if (block.isReeferBlock) {
        profileIdx = h % 2; // 0 foodstuffs, 1 pharma (Blue)
      } else if (block.isHazmatBlock) {
        profileIdx = h % 4 < 3 ? 2 + (h % 2) : 6; // Mostly Red hazmat/chemicals + some steel
      } else if (block.code === 'B') {
        profileIdx = h % 5 === 0 ? 8 : h % 5 < 3 ? 4 + (h % 2) : 6 + (h % 2); // Vehicles + Electronics/Machinery
      } else if (block.code === 'A') {
        const roll = h % 6;
        profileIdx = roll === 0 ? 0 : roll === 1 ? 2 : roll <= 3 ? 4 : 6;
      } else if (block.code === 'D') {
        profileIdx = h % 4 === 0 ? 8 : 4 + (h % 4); // Vehicles + machinery/construction/general
      } else {
        profileIdx = h % 5 === 0 ? 5 : 6 + (h % 2); // Block E: mostly Amber general/construction
      }

      const profile = SIM_YARD_CARGO_PROFILES[profileIdx];
      const isReefer = Boolean(profile.isReefer || block.isReeferBlock);
      const isHazmat = Boolean(profile.isHazmat || (block.isHazmatBlock && profileIdx <= 3));
      const cargoBucket = classifyCargoBucket(profile.category, isReefer, isHazmat);
      const interiorPropType = resolveInteriorPropType(profile.category, cargoBucket);
      const itemCount =
        profile.category === 'vehicles'
          ? isoType.startsWith('20')
            ? 1
            : 2
          : Math.max(4, profile.baseCount + ((h % 13) - 6) * (profile.baseCount > 100 ? 15 : 1));

      const isCleared = (h % 10) >= 4; // ~60% cleared/ready, ~40% in yard / under inspection
      const clearanceStatus: ClearanceWorkflowStatus = isCleared
        ? h % 2 === 0
          ? 'released'
          : 'approved'
        : h % 3 === 0
          ? 'on_hold'
          : 'inspection_required';
      const clearanceBucket = resolveYardClearanceBucket(
        isCleared ? 'cleared' : 'in_yard',
        clearanceStatus
      );

      const importer = SIM_IMPORTERS[h % SIM_IMPORTERS.length];
      const mask = checkMasking(importer.orgId);

      const prefix = CARRIER_PREFIXES[h % CARRIER_PREFIXES.length];
      const serial = String(1000000 + (h % 8999999));
      const containerNumber = `${prefix}${serial}`;
      const blNumber = `BL-${prefix.slice(0, 3)}-ADN-${260100 + (h % 890)}`;

      const storageDays = 1 + (h % 11);
      const arrivalDate = new Date(Date.parse('2026-12-13T08:00:00.000Z') - storageDays * 86400000);
      const arrivalDateIso = arrivalDate.toISOString();

      items.push({
        id: `sim-yard-${block.code}-${slot.bay}-${slot.row}-${slot.tier}`,
        kind: isoType.startsWith('20') ? 'container_20' : 'container_40',
        referenceCode: containerNumber,
        isoType,
        terminalCode: block.terminalCode,
        warehouseId: wh?.id ?? block.warehouseId,
        warehouseCode: wh?.code ?? (block.isReeferBlock ? 'RF-BLOCK-C2' : 'CY-NORTH'),
        warehouseNameEn: wh?.nameEn ?? block.labelEn,
        warehouseNameAr: wh?.nameAr ?? block.labelAr,
        blockCode: `Block ${block.code}`,
        slotLabel: `${block.terminalCode} · Block ${block.code} · Bay ${String(slot.bay + 1).padStart(2, '0')} · Row ${String(slot.row + 1).padStart(2, '0')} · T${slot.tier + 1}`,
        position,
        dimensions,
        rotationY: 0,
        isTrackedDbRecord: false,
        isReefer,
        isHazmat,
        setTemperatureC: isReefer ? (profile.tempC ?? -18) : undefined,
        currentTemperatureC: isReefer ? Number(((profile.tempC ?? -18) + 0.3).toFixed(1)) : undefined,
        grossWeightKg: isoType.startsWith('20') ? 16400 + (h % 9000) : 24200 + (h % 7200),
        cargoCategory: profile.category,
        cargoBucket,
        interiorPropType,
        itemCount,
        packageUnit: profile.defaultUnit,
        cargoNameEn: mask.masked
          ? `${isoType} ${isReefer ? 'Cold-Chain' : isHazmat ? 'Hazardous' : 'Dry'} Yard Container`
          : profile.en,
        cargoNameAr: mask.masked
          ? `حاوية ${isoType} (${isReefer ? 'مبردة' : isHazmat ? 'خطرة' : 'جافة'})`
          : profile.ar,
        hsCode: mask.masked ? undefined : profile.hsCode,
        shipmentRef: mask.masked ? undefined : `SHP-ADN-${2610 + (h % 85)}`,
        billOfLadingNumber: mask.masked ? undefined : blNumber,
        importerNameEn: mask.masked ? undefined : importer.en,
        importerNameAr: mask.masked ? undefined : importer.ar,
        consigneeOrgId: importer.orgId,
        isOwnerMasked: mask.masked,
        ownerMaskReason: mask.reason,
        containerStatus: isCleared ? 'cleared' : 'in_yard',
        clearanceStatus,
        clearanceBucket,
        clearanceNoteEn:
          clearanceBucket === 'cleared_ready'
            ? 'Customs Cleared · Delivery Order Issued'
            : clearanceStatus === 'on_hold'
              ? 'Under Customs Compliance Inspection'
              : 'In Yard · Awaiting Customs Clearance',
        clearanceNoteAr:
          clearanceBucket === 'cleared_ready'
            ? 'مخلّص جمركياً · إذن التسليم جاهز'
            : clearanceStatus === 'on_hold'
              ? 'قيد التفتيش والمراجعة الجمركية'
              : 'في الساحة · بانتظار استكمال التخليص',
        arrivalDateIso,
        storageDays,
      });
    }
  }

  // 3. Populate Covered Warehouse & Bulk Cargo Stacks in Ma'alla Transit Shed 3, Grain Silos, and Oil Harbor
  const shedWh = warehouseById.get('wh-mw-shed1');
  const siloWh = warehouseById.get('wh-mw-silo');

  // 3a. Real bulk grain shipment from DB (crg-04 / BL-ABC-ADN-260705) placed at Aden Grain Silo Complex
  const bulkGrainCargo = cargoItems.find((ci) => ci.warehouseId === 'wh-mw-silo');
  const bulkGrainShipment = bulkGrainCargo
    ? shipmentById.get(bulkGrainCargo.shipmentId)
    : shipments.find((s) => s.packageType === 'BULK_HOLD');

  const siloLots: Array<{
    id: string;
    ref: string;
    pos: [number, number, number];
    dim: [number, number, number];
    en: string;
    ar: string;
    weightKg: number;
    category: CargoCategory;
    isTracked: boolean;
    bl?: string;
    importerEn: string;
    importerAr: string;
    orgId: string;
    cleared: boolean;
    dwell: number;
  }> = [
    {
      id: bulkGrainCargo?.id ?? 'bulk-silo-01',
      ref: 'SILO-A1-WHEAT',
      pos: [21.2, 0.72, -13.6],
      dim: [2.2, 1.15, 1.5],
      en: bulkGrainCargo?.descriptionEn ?? 'Bulk Milling Wheat (Hard Red · 18,500 MT)',
      ar: bulkGrainCargo?.descriptionAr ?? 'قمح مطاحن صلب سائب (18,500 طن)',
      weightKg: bulkGrainCargo?.grossWeightKg ?? 18500000,
      category: 'foodstuffs',
      isTracked: Boolean(bulkGrainCargo),
      bl: bulkGrainCargo?.billOfLadingNumber ?? bulkGrainShipment?.billOfLadingNumber ?? 'BL-ABC-ADN-260705',
      importerEn: bulkGrainShipment?.importerNameEn ?? 'Al-Rashed Food & Grain Group',
      importerAr: bulkGrainShipment?.importerNameAr ?? 'مجموعة الراشد للأغذية والحبوب',
      orgId: bulkGrainShipment?.importerOrgId ?? 'org-alrashed-foods',
      cleared: false,
      dwell: 2,
    },
    {
      id: 'bulk-silo-02',
      ref: 'SILO-A2-FLOUR',
      pos: [24.6, 0.72, -13.6],
      dim: [2.2, 1.15, 1.5],
      en: 'Fortified Baker\'s Flour & Bagged Sugar Reserve',
      ar: 'مخزون دقيق المخابز المدعم وأكياس السكر',
      weightKg: 9400000,
      category: 'foodstuffs',
      isTracked: false,
      bl: 'BL-ABC-ADN-260698',
      importerEn: 'Al-Rashed Food & Grain Group',
      importerAr: 'مجموعة الراشد للأغذية والحبوب',
      orgId: 'org-alrashed-foods',
      cleared: true,
      dwell: 5,
    },
  ];

  for (const lot of siloLots) {
    const mask = checkMasking(lot.orgId);
    const clearanceBucket: YardClearanceStatusBucket = lot.cleared
      ? 'cleared_ready'
      : 'in_yard_inspection';
    const arrivalIso = new Date(
      Date.parse('2026-12-13T08:00:00.000Z') - lot.dwell * 86400000
    ).toISOString();

    items.push({
      id: lot.id,
      kind: 'warehouse_bulk',
      referenceCode: lot.ref,
      terminalCode: 'MW',
      warehouseId: siloWh?.id ?? 'wh-mw-silo',
      warehouseCode: siloWh?.code ?? 'MW-SILO-A',
      warehouseNameEn: siloWh?.nameEn ?? 'Aden Grain Silo Complex',
      warehouseNameAr: siloWh?.nameAr ?? 'مجمع صوامع الغلال بعدن',
      blockCode: 'MW-SILO-A',
      slotLabel: `MW · Silo Complex · Bay ${lot.ref}`,
      position: lot.pos,
      dimensions: lot.dim,
      rotationY: 0,
      isTrackedDbRecord: lot.isTracked,
      isReefer: false,
      isHazmat: false,
      grossWeightKg: lot.weightKg,
      cargoCategory: lot.category,
      cargoBucket: classifyCargoBucket(lot.category, false, false),
      interiorPropType: 'pallets',
      itemCount: Math.max(1, Math.round(lot.weightKg / 1000)),
      packageUnit: 'MT',
      cargoNameEn: mask.masked ? 'Bulk Food Grain Silo Lot' : lot.en,
      cargoNameAr: mask.masked ? 'دفعة حبوب غذائية سائبة بالصوامع' : lot.ar,
      shipmentId: lot.isTracked ? bulkGrainShipment?.id : undefined,
      shipmentRef: mask.masked ? undefined : lot.isTracked ? bulkGrainShipment?.shipmentRef : 'SHP-ADN-2604',
      billOfLadingNumber: mask.masked ? undefined : lot.bl,
      importerNameEn: mask.masked ? undefined : lot.importerEn,
      importerNameAr: mask.masked ? undefined : lot.importerAr,
      consigneeOrgId: lot.orgId,
      isOwnerMasked: mask.masked,
      ownerMaskReason: mask.reason,
      clearanceStatus: lot.cleared ? 'released' : 'inspection_required',
      clearanceBucket,
      clearanceNoteEn: lot.cleared
        ? 'Customs Cleared · Bulk Dispatch Open'
        : 'In Silo · Phytosanitary & Customs Verification',
      clearanceNoteAr: lot.cleared
        ? 'مخلّص جمركياً · السحب من الصومعة متاح'
        : 'في الصومعة · فحص الحجر الزراعي والجمارك',
      arrivalDateIso: arrivalIso,
      storageDays: lot.dwell,
    });
  }

  // 3b. Ma'alla Bonded Transit Shed 3 (indoor covered warehouse cargo stacks)
  const shedCargoGrid: Array<{
    col: number;
    row: number;
    profileIdx: number;
    cleared: boolean;
    dwell: number;
    weightKg: number;
  }> = [
    { col: 0, row: 0, profileIdx: 4, cleared: true, dwell: 3, weightKg: 18400 },
    { col: 1, row: 0, profileIdx: 5, cleared: false, dwell: 5, weightKg: 22100 },
    { col: 2, row: 0, profileIdx: 6, cleared: true, dwell: 2, weightKg: 31500 },
    { col: 3, row: 0, profileIdx: 7, cleared: true, dwell: 4, weightKg: 14800 },
    { col: 0, row: 1, profileIdx: 1, cleared: false, dwell: 1, weightKg: 9600 },
    { col: 1, row: 1, profileIdx: 6, cleared: false, dwell: 7, weightKg: 28900 },
    { col: 2, row: 1, profileIdx: 5, cleared: true, dwell: 3, weightKg: 19200 },
    { col: 3, row: 1, profileIdx: 7, cleared: false, dwell: 6, weightKg: 16400 },
    { col: 0, row: 2, profileIdx: 0, cleared: true, dwell: 2, weightKg: 12900 },
    { col: 1, row: 2, profileIdx: 4, cleared: true, dwell: 4, weightKg: 15100 },
    { col: 2, row: 2, profileIdx: 6, cleared: false, dwell: 8, weightKg: 34200 },
    { col: 3, row: 2, profileIdx: 2, cleared: false, dwell: 3, weightKg: 11200 },
  ];

  shedCargoGrid.forEach((cell, idx) => {
    const profile = SIM_YARD_CARGO_PROFILES[cell.profileIdx];
    const importer = SIM_IMPORTERS[idx % SIM_IMPORTERS.length];
    const mask = checkMasking(importer.orgId);
    const x = 6.2 + cell.col * 2.55;
    const z = -9.6 - cell.row * 2.3;
    const clearanceBucket: YardClearanceStatusBucket = cell.cleared
      ? 'cleared_ready'
      : 'in_yard_inspection';
    const arrivalIso = new Date(
      Date.parse('2026-12-13T08:00:00.000Z') - cell.dwell * 86400000
    ).toISOString();

    items.push({
      id: `shed-lot-${idx + 1}`,
      kind: 'warehouse_bulk',
      referenceCode: `SHED03-B${cell.col + 1}R${cell.row + 1}`,
      terminalCode: 'MW',
      warehouseId: shedWh?.id ?? 'wh-mw-shed1',
      warehouseCode: shedWh?.code ?? 'MW-SHED-03',
      warehouseNameEn: shedWh?.nameEn ?? "Ma'alla Bonded Transit Shed 3",
      warehouseNameAr: shedWh?.nameAr ?? 'المستودع الجمركي المغطى رقم 3',
      blockCode: 'MW-SHED-03',
      slotLabel: `MW · Shed 3 · Aisle ${cell.row + 1} · Rack ${cell.col + 1}`,
      position: [Number(x.toFixed(2)), 0.74, Number(z.toFixed(2))],
      dimensions: [1.85, 1.15, 1.35],
      rotationY: 0,
      isTrackedDbRecord: false,
      isReefer: Boolean(profile.isReefer),
      isHazmat: Boolean(profile.isHazmat),
      grossWeightKg: cell.weightKg,
      cargoCategory: profile.category,
      cargoBucket: classifyCargoBucket(profile.category, Boolean(profile.isReefer), Boolean(profile.isHazmat)),
      interiorPropType: resolveInteriorPropType(
        profile.category,
        classifyCargoBucket(profile.category, Boolean(profile.isReefer), Boolean(profile.isHazmat))
      ),
      itemCount: profile.baseCount,
      packageUnit: profile.defaultUnit,
      cargoNameEn: mask.masked ? 'Bonded Transit Shed Palletized Lot' : profile.en,
      cargoNameAr: mask.masked ? 'شحنة طبليات بالمستودع الجمركي المغطى' : profile.ar,
      hsCode: mask.masked ? undefined : profile.hsCode,
      shipmentRef: mask.masked ? undefined : `SHP-MW-${2650 + idx}`,
      billOfLadingNumber: mask.masked ? undefined : `BL-MW-ADN-2605${10 + idx}`,
      importerNameEn: mask.masked ? undefined : importer.en,
      importerNameAr: mask.masked ? undefined : importer.ar,
      consigneeOrgId: importer.orgId,
      isOwnerMasked: mask.masked,
      ownerMaskReason: mask.reason,
      clearanceStatus: cell.cleared ? 'released' : 'inspection_required',
      clearanceBucket,
      clearanceNoteEn: cell.cleared
        ? 'Customs Cleared · Ready for Truck Loading'
        : 'Bonded Shed · Under Customs Valuation & Check',
      clearanceNoteAr: cell.cleared
        ? 'مخلّص جمركياً · جاهز لتحميل الشاحنات'
        : 'المستودع الجمركي · قيد الفحص والتقييم',
      arrivalDateIso: arrivalIso,
      storageDays: cell.dwell,
    });
  });

  // 3c. Oil Harbor ISO Tank & Liquid Bulk Staging Lots
  const oilLots = [
    {
      id: 'oh-lot-1',
      ref: 'OH-TANK-01',
      pos: [-32.5, 0.56, -1.8] as [number, number, number],
      en: 'Refined Ultra-Low Sulfur Diesel (Bulk Reserve)',
      ar: 'ديزل مكرر منخفض الكبريت (احتياطي صب سائل)',
      cleared: true,
      dwell: 2,
      weightKg: 29400,
    },
    {
      id: 'oh-lot-2',
      ref: 'OH-TANK-02',
      pos: [-35.2, 0.56, -1.8] as [number, number, number],
      en: 'Marine Gas Oil & Bunkering Distillate ISO Tank',
      ar: 'وقود بحري ومقطرات تموين سفن (صهريج قياسي)',
      cleared: false,
      dwell: 4,
      weightKg: 26800,
    },
    {
      id: 'oh-lot-3',
      ref: 'OH-TANK-03',
      pos: [-37.9, 0.56, -1.8] as [number, number, number],
      en: 'Industrial LPG Cylinder Conditioning Manifold Lot',
      ar: 'دفعة غاز بترولي مسال وصمامات صناعية',
      cleared: false,
      dwell: 3,
      weightKg: 24100,
    },
    {
      id: 'oh-lot-4',
      ref: 'OH-TANK-04',
      pos: [-33.8, 0.56, -3.6] as [number, number, number],
      en: 'Petrochemical Base Oil Drums (Class 3 Hazmat)',
      ar: 'براميل زيوت أساسية بتروكيماوية (مواد خطرة)',
      cleared: true,
      dwell: 6,
      weightKg: 21600,
    },
  ];

  oilLots.forEach((lot, idx) => {
    const importer = SIM_IMPORTERS[idx % SIM_IMPORTERS.length];
    const mask = checkMasking(importer.orgId);
    const arrivalIso = new Date(
      Date.parse('2026-12-13T08:00:00.000Z') - lot.dwell * 86400000
    ).toISOString();

    items.push({
      id: lot.id,
      kind: 'container_20',
      referenceCode: lot.ref,
      isoType: '20TK',
      terminalCode: 'OH',
      warehouseId: 'wh-oh-tankfarm',
      warehouseCode: 'OH-MANIFOLD',
      warehouseNameEn: 'Oil Harbor Tank Farm & Hazmat Pad',
      warehouseNameAr: 'حظيرة صهاريج ميناء الزيت ومنصة المواد الخطرة',
      blockCode: 'OH-PAD',
      slotLabel: `OH · Tank Staging Pad · Slot 0${idx + 1}`,
      position: lot.pos,
      dimensions: [1.55, 0.82, 0.94],
      rotationY: 0,
      isTrackedDbRecord: false,
      isReefer: false,
      isHazmat: true,
      grossWeightKg: lot.weightKg,
      cargoCategory: 'fuel_products',
      cargoBucket: 'hazardous_chemicals',
      interiorPropType: 'barrels',
      itemCount: 48 + idx * 8,
      packageUnit: 'DRUMS',
      cargoNameEn: mask.masked ? 'Liquid Bulk / IMO Hazmat Tank Unit' : lot.en,
      cargoNameAr: mask.masked ? 'وحدة صهريج مشتقات نفطية ومواد خطرة' : lot.ar,
      hsCode: mask.masked ? undefined : '2710.19',
      shipmentRef: mask.masked ? undefined : `SHP-OH-260${idx + 1}`,
      billOfLadingNumber: mask.masked ? undefined : `BL-OH-ADN-26040${idx + 1}`,
      importerNameEn: mask.masked ? undefined : importer.en,
      importerNameAr: mask.masked ? undefined : importer.ar,
      consigneeOrgId: importer.orgId,
      isOwnerMasked: mask.masked,
      ownerMaskReason: mask.reason,
      containerStatus: lot.cleared ? 'cleared' : 'in_yard',
      clearanceStatus: lot.cleared ? 'released' : 'inspection_required',
      clearanceBucket: lot.cleared ? 'cleared_ready' : 'in_yard_inspection',
      clearanceNoteEn: lot.cleared
        ? 'Safety & Customs Cleared · Pipeline/Tanker Ready'
        : 'Oil Harbor · Hazmat & Lab Sampling Inspection',
      clearanceNoteAr: lot.cleared
        ? 'تم الإفراج الجمركي وفحص السلامة · جاهز للسحب'
        : 'ميناء الزيت · قيد الفحص المخبري وسلامة المواد الخطرة',
      arrivalDateIso: arrivalIso,
      storageDays: lot.dwell,
    });
  });

  // Compute summary stats
  const byTerminal: Record<'ACT' | 'MW' | 'OH', number> = { ACT: 0, MW: 0, OH: 0 };
  let containerCount = 0;
  let warehouseBulkCount = 0;
  let clearedCount = 0;
  let inYardInspectionCount = 0;
  let trackedDbCount = 0;

  for (const item of items) {
    byTerminal[item.terminalCode] += 1;
    if (item.kind === 'warehouse_bulk') {
      warehouseBulkCount += 1;
    } else {
      containerCount += 1;
    }
    if (item.clearanceBucket === 'cleared_ready') {
      clearedCount += 1;
    } else {
      inYardInspectionCount += 1;
    }
    if (item.isTrackedDbRecord) {
      trackedDbCount += 1;
    }
  }

  // Merge any custom warehouses into camera targets cleanly
  const cameraTargets: Record<string, YardCameraFocus> = { ...PORT_CAMERA_PRESETS };
  for (const wh of warehouses) {
    if (!cameraTargets[wh.id]) {
      const base =
        wh.terminalCode === 'MW'
          ? PORT_CAMERA_PRESETS.MW
          : wh.terminalCode === 'OH'
            ? PORT_CAMERA_PRESETS.OH
            : PORT_CAMERA_PRESETS.ACT;
      cameraTargets[wh.id] = {
        key: wh.id,
        labelEn: wh.nameEn,
        labelAr: wh.nameAr,
        terminalCode: (wh.terminalCode as 'ACT' | 'MW' | 'OH') || 'ACT',
        position: base.position,
        target: base.target,
      };
    }
  }

  return {
    items,
    blocks: YARD_BLOCKS,
    cameraTargets,
    stats: {
      totalUnits: items.length,
      containerCount,
      warehouseBulkCount,
      clearedCount,
      inYardInspectionCount,
      trackedDbCount,
      byTerminal,
    },
    isPublicMasked,
  };
}
