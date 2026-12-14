import type {
  Berth,
  CargoItem,
  ClearanceWorkflow,
  Container,
  GeoPoint,
  Manifest,
  PortCall,
  PublicTrackingRecord,
  Shipment,
  ShipmentStatus,
  ShipmentTimelineStep,
  Terminal,
  Vessel,
  Voyage,
} from '../../types/database';

export interface ValidationResult {
  valid: boolean;
  errors: Array<{ en: string; ar: string }>;
}

// ============================================================================
// 1. Manifest, Shipment & Container Validation + Transactional Rollup Helpers
// ============================================================================

export function validateManifestInput(
  input: {
    manifestNumber: string;
    portCallId: string;
    voyageId: string;
    vesselId: string;
    portOfLoadingCode: string;
    portOfDischargeCode: string;
  },
  existingManifests: Manifest[],
  editingId?: string
): ValidationResult {
  const errors: Array<{ en: string; ar: string }> = [];
  const mnfNo = input.manifestNumber.trim().toUpperCase();

  if (!mnfNo || mnfNo.length < 4) {
    errors.push({
      en: 'Manifest number must be at least 4 characters.',
      ar: 'يجب أن يتكون رقم المنافيست من 4 أحرف على الأقل.',
    });
  } else {
    const duplicate = existingManifests.find(
      (m) => m.id !== editingId && m.manifestNumber.trim().toUpperCase() === mnfNo
    );
    if (duplicate) {
      errors.push({
        en: `Manifest number ${mnfNo} already exists.`,
        ar: `رقم المنافيست ${mnfNo} مسجل مسبقاً.`,
      });
    }
  }

  if (!input.vesselId || !input.voyageId || !input.portCallId) {
    errors.push({
      en: 'Manifest must be linked to an active Vessel, Voyage, and Port Call.',
      ar: 'يجب ربط المنافيست بسفينة ورحلة بحرية وزيارة ميناء صالحة.',
    });
  }

  if (!/^[A-Z]{5}$/.test(input.portOfLoadingCode.trim().toUpperCase())) {
    errors.push({
      en: 'Port of Loading must be a 5-letter UN/LOCODE (e.g. AEJEA).',
      ar: 'يجب أن يكون رمز ميناء الشحن مكوناً من 5 أحرف وفق UN/LOCODE (مثال: AEJEA).',
    });
  }

  if (!/^[A-Z]{5}$/.test(input.portOfDischargeCode.trim().toUpperCase())) {
    errors.push({
      en: 'Port of Discharge must be a 5-letter UN/LOCODE (e.g. YEADE).',
      ar: 'يجب أن يكون رمز ميناء التفريغ مكوناً من 5 أحرف وفق UN/LOCODE (مثال: YEADE).',
    });
  }

  return { valid: errors.length === 0, errors };
}

export function validateShipmentInput(
  input: {
    shipmentRef: string;
    billOfLadingNumber: string;
    manifestId: string;
    importerNameEn: string;
    consigneeNameEn: string;
    notifyPartyName: string;
    shippingAgentNameEn: string;
    finalBuyerNameEn: string;
    totalPackages: number;
    grossWeightMt: number;
    declaredValueUsd: number;
  },
  existingShipments: Shipment[],
  editingId?: string
): ValidationResult {
  const errors: Array<{ en: string; ar: string }> = [];
  const bl = input.billOfLadingNumber.trim().toUpperCase();
  const ref = input.shipmentRef.trim().toUpperCase();

  if (!bl || bl.length < 5) {
    errors.push({
      en: 'Bill of Lading (B/L) number must be at least 5 characters.',
      ar: 'يجب أن يتكون رقم بوليصة الشحن من 5 أحرف على الأقل.',
    });
  } else {
    const dupBl = existingShipments.find(
      (s) => s.id !== editingId && s.billOfLadingNumber.trim().toUpperCase() === bl
    );
    if (dupBl) {
      errors.push({
        en: `Bill of Lading ${bl} is already registered on another shipment.`,
        ar: `بوليصة الشحن ${bl} مسجلة لشحنة أخرى بالفعل.`,
      });
    }
  }

  if (!ref || ref.length < 5) {
    errors.push({
      en: 'Shipment Reference is required (e.g. SHP-ADN-2605).',
      ar: 'مرجع الشحنة مطلوب (مثال: SHP-ADN-2605).',
    });
  } else {
    const dupRef = existingShipments.find(
      (s) => s.id !== editingId && (s.shipmentRef ?? '').trim().toUpperCase() === ref
    );
    if (dupRef) {
      errors.push({
        en: `Shipment Reference ${ref} already exists.`,
        ar: `مرجع الشحنة ${ref} موجود مسبقاً.`,
      });
    }
  }

  if (!input.manifestId) {
    errors.push({
      en: 'Parent Cargo Manifest is required.',
      ar: 'يجب ربط الشحنة بمانيفست شحن رئيسي.',
    });
  }

  // Explicitly require all 5 commercial/operational parties separately
  if (!input.importerNameEn.trim()) {
    errors.push({
      en: 'Importer name is required.',
      ar: 'اسم المستورد مطلوب.',
    });
  }
  if (!input.consigneeNameEn.trim()) {
    errors.push({
      en: 'Consignee name is required.',
      ar: 'اسم المرسل إليه مطلوب.',
    });
  }
  if (!input.notifyPartyName.trim()) {
    errors.push({
      en: 'Notify Party is required.',
      ar: 'طرف الإخطار مطلوب.',
    });
  }
  if (!input.shippingAgentNameEn.trim()) {
    errors.push({
      en: 'Shipping Agent is required.',
      ar: 'الوكيل الملاحي مطلوب.',
    });
  }
  if (!input.finalBuyerNameEn.trim()) {
    errors.push({
      en: 'Final Buyer name is required.',
      ar: 'اسم المشتري النهائي مطلوب.',
    });
  }

  if (!(input.totalPackages > 0)) {
    errors.push({
      en: 'Total packages must be greater than zero.',
      ar: 'إجمالي الطرود يجب أن يكون أكبر من صفر.',
    });
  }
  if (!(input.grossWeightMt > 0)) {
    errors.push({
      en: 'Gross weight (MT) must be greater than zero.',
      ar: 'الوزن الإجمالي (طن متري) يجب أن يكون أكبر من صفر.',
    });
  }
  if (input.declaredValueUsd < 0) {
    errors.push({
      en: 'Declared value cannot be negative.',
      ar: 'القيمة المصرح بها لا يمكن أن تكون سالبة.',
    });
  }

  return { valid: errors.length === 0, errors };
}

export const ISO_6346_REGEX = /^[A-Z]{4}\d{7}$/;

export function validateContainerInput(
  input: {
    containerNumber: string;
    tareWeightKg: number;
    grossWeightKg: number;
    isReefer: boolean;
    setTemperatureC?: number;
  },
  existingContainers: Container[],
  editingId?: string
): ValidationResult {
  const errors: Array<{ en: string; ar: string }> = [];
  const isoNo = input.containerNumber.trim().toUpperCase();

  if (!ISO_6346_REGEX.test(isoNo)) {
    errors.push({
      en: 'Container number must match ISO 6346 (4 letters + 7 digits, e.g. MSCU4829104).',
      ar: 'رقم الحاوية يجب أن يطابق معيار ISO 6346 (4 أحرف + 7 أرقام مثل MSCU4829104).',
    });
  } else {
    const duplicate = existingContainers.find(
      (c) => c.id !== editingId && c.containerNumber.trim().toUpperCase() === isoNo
    );
    if (duplicate) {
      errors.push({
        en: `Container ${isoNo} is already registered in the terminal inventory.`,
        ar: `الحاوية ${isoNo} مسجلة مسبقاً في سجل المحطة.`,
      });
    }
  }

  if (!(input.tareWeightKg > 0)) {
    errors.push({
      en: 'Tare weight must be greater than 0 kg.',
      ar: 'الوزن الفارغ يجب أن يكون أكبر من 0 كجم.',
    });
  }

  if (input.grossWeightKg < input.tareWeightKg) {
    errors.push({
      en: 'Gross weight cannot be less than container tare weight.',
      ar: 'الوزن الإجمالي لا يمكن أن يقل عن الوزن الفارغ للحاوية.',
    });
  }

  if (
    input.isReefer &&
    (input.setTemperatureC === undefined ||
      Number.isNaN(input.setTemperatureC) ||
      input.setTemperatureC < -35 ||
      input.setTemperatureC > 25)
  ) {
    errors.push({
      en: 'Reefer set temperature must be between -35°C and +25°C.',
      ar: 'درجة حرارة التبريد المحددة يجب أن تكون بين -35°م و +25°م.',
    });
  }

  return { valid: errors.length === 0, errors };
}

export function recomputeManifestTotals(
  manifest: Manifest,
  shipments: Shipment[],
  containers: Container[]
): Pick<
  Manifest,
  'totalShipments' | 'totalContainers' | 'totalPackages' | 'totalGrossWeightMt'
> {
  const linkedShipments = shipments.filter((s) => s.manifestId === manifest.id);
  const linkedShipmentIds = new Set(linkedShipments.map((s) => s.id));
  const linkedContainers = containers.filter(
    (c) => c.manifestId === manifest.id || (c.shipmentId && linkedShipmentIds.has(c.shipmentId))
  );

  const totalPackages = linkedShipments.reduce((acc, s) => acc + (s.totalPackages || 0), 0);
  const totalGrossWeightMt =
    Math.round(linkedShipments.reduce((acc, s) => acc + (s.grossWeightMt || 0), 0) * 10) / 10;

  return {
    totalShipments: linkedShipments.length,
    totalContainers: linkedContainers.length,
    totalPackages,
    totalGrossWeightMt,
  };
}

export function recomputeShipmentContainerCount(
  shipmentId: string,
  containers: Container[]
): number {
  return containers.filter((c) => c.shipmentId === shipmentId).length;
}

// ============================================================================
// 2. Stored Maritime Coordinates & Sea-Lane Route Builders (Non-Live Simulation)
// ============================================================================

export interface PortCoordinateMeta {
  code: string;
  nameEn: string;
  nameAr: string;
  coords: GeoPoint;
}

export const PORT_COORDINATES: Record<string, PortCoordinateMeta> = {
  YEADE: {
    code: 'YEADE',
    nameEn: 'Port of Aden',
    nameAr: 'ميناء عدن',
    coords: { lat: 12.7855, lng: 44.9745 },
  },
  YEMUK: {
    code: 'YEMUK',
    nameEn: 'Mukalla',
    nameAr: 'المكلا',
    coords: { lat: 14.5306, lng: 49.1242 },
  },
  AEJEA: {
    code: 'AEJEA',
    nameEn: 'Jebel Ali',
    nameAr: 'جبل علي',
    coords: { lat: 24.9857, lng: 55.0273 },
  },
  AEFJR: {
    code: 'AEFJR',
    nameEn: 'Fujairah',
    nameAr: 'الفجيرة',
    coords: { lat: 25.1744, lng: 56.3578 },
  },
  OMSLL: {
    code: 'OMSLL',
    nameEn: 'Salalah',
    nameAr: 'صلالة',
    coords: { lat: 16.9394, lng: 54.0044 },
  },
  OMSOH: {
    code: 'OMSOH',
    nameEn: 'Sohar',
    nameAr: 'صحار',
    coords: { lat: 24.4765, lng: 56.6305 },
  },
  DJJIB: {
    code: 'DJJIB',
    nameEn: 'Djibouti',
    nameAr: 'جيبوتي',
    coords: { lat: 11.6015, lng: 43.1338 },
  },
  SAJED: {
    code: 'SAJED',
    nameEn: 'Jeddah',
    nameAr: 'جدة',
    coords: { lat: 21.4648, lng: 39.1525 },
  },
  SGSIN: {
    code: 'SGSIN',
    nameEn: 'Singapore',
    nameAr: 'سنغافورة',
    coords: { lat: 1.2644, lng: 103.822 },
  },
  LKCMB: {
    code: 'LKCMB',
    nameEn: 'Colombo',
    nameAr: 'كولومبو',
    coords: { lat: 6.9497, lng: 79.8428 },
  },
  EGPSD: {
    code: 'EGPSD',
    nameEn: 'Port Said',
    nameAr: 'بورسعيد',
    coords: { lat: 31.2653, lng: 32.3019 },
  },
  ROCND: {
    code: 'ROCND',
    nameEn: 'Constanta',
    nameAr: 'كونستانتا',
    coords: { lat: 44.1422, lng: 28.6594 },
  },
};

export interface VoyageRoutePolyline {
  voyageId: string;
  voyageNumber: string;
  vesselId: string;
  vesselName: string;
  originPortCode: string;
  destinationPortCode: string;
  waypoints: Array<{ code: string; nameEn: string; nameAr: string; coords: GeoPoint }>;
  coordinates: [number, number][];
}

function getWaypointMeta(code: string): { code: string; nameEn: string; nameAr: string; coords: GeoPoint } | null {
  const upper = code.trim().toUpperCase();
  const known = PORT_COORDINATES[upper];
  if (known) return known;
  return null;
}

export function buildVoyageRoutePolylines(
  voyages: Voyage[],
  portCalls: PortCall[],
  vessels: Vessel[],
  terminals: Terminal[]
): VoyageRoutePolyline[] {
  return voyages.map((voy) => {
    const vessel = vessels.find((v) => v.id === voy.vesselId);
    const linkedPc = portCalls.find((pc) => pc.voyageId === voy.id);
    const linkedTerminal = terminals.find((t) => t.id === linkedPc?.terminalId);

    const rawCodes = [
      voy.originPortCode,
      ...voy.previousPorts,
      voy.destinationPortCode,
    ];

    const dedupedCodes: string[] = [];
    for (const c of rawCodes) {
      const upper = c.trim().toUpperCase();
      if (upper && !dedupedCodes.includes(upper)) {
        dedupedCodes.push(upper);
      }
    }

    const waypoints: VoyageRoutePolyline['waypoints'] = [];
    for (const code of dedupedCodes) {
      const meta = getWaypointMeta(code);
      if (meta) {
        if (code === 'YEADE' && linkedTerminal) {
          waypoints.push({
            ...meta,
            nameEn: `${meta.nameEn} (${linkedTerminal.code})`,
            nameAr: `${meta.nameAr} (${linkedTerminal.code})`,
            coords: linkedTerminal.coordinates,
          });
        } else {
          waypoints.push(meta);
        }
      }
    }

    // Build strict [lat, lng] sea-only maritime corridor bends (Hormuz / Gulf of Aden / Bab-el-Mandeb)
    const coords: [number, number][] = [];
    for (let idx = 0; idx < waypoints.length; idx++) {
      const wp = waypoints[idx];
      const prev = idx > 0 ? waypoints[idx - 1] : null;

      if (prev && prev.code === 'AEJEA' && wp.code === 'OMSLL') {
        coords.push([26.45, 56.55], [22.55, 59.95]);
      } else if (
        prev &&
        ['AEJEA', 'AEFJR', 'OMSOH', 'OMSLL', 'YEMUK', 'LKCMB', 'SGSIN'].includes(prev.code) &&
        wp.code === 'YEADE'
      ) {
        if (['AEJEA', 'AEFJR', 'OMSOH'].includes(prev.code)) {
          coords.push([26.45, 56.55], [22.55, 59.95], [16.5, 54.2]);
        }
        coords.push([14.2, 49.4], [12.715, 45.28], [12.6815, 45.092]);
      } else if (
        prev &&
        ['OMSLL', 'YEMUK', 'AEFJR'].includes(prev.code) &&
        wp.code === 'DJJIB'
      ) {
        coords.push([14.2, 49.4], [12.25, 45.1], [11.95, 43.95]);
      } else if (
        prev &&
        ['SAJED', 'EGPSD', 'ROCND', 'DJJIB'].includes(prev.code) &&
        wp.code === 'YEADE'
      ) {
        if (prev.code === 'ROCND') {
          coords.push([36.2, 26.8]); // Aegean Sea passage
        }
        if (prev.code === 'EGPSD' || prev.code === 'ROCND') {
          coords.push([27.5, 34.4]); // Gulf of Suez / Northern Red Sea
        }
        coords.push([12.635, 43.35], [12.56, 43.85], [12.655, 44.62]); // Bab-el-Mandeb Strait
      }

      if (wp.code === 'YEADE') {
        coords.push([12.712, 44.956], [12.748, 44.956], [12.768, 44.956]);
        if (linkedTerminal?.code === 'ACT') {
          coords.push([12.782, 44.962], [12.785, 44.969]);
        } else if (linkedTerminal?.code === 'MW') {
          coords.push([12.782, 44.962], [12.785, 44.969], [12.7905, 44.9785]);
        } else if (linkedTerminal?.code === 'OH') {
          coords.push([12.7685, 44.938]);
        }
      }

      coords.push([wp.coords.lat, wp.coords.lng]);
    }

    return {
      voyageId: voy.id,
      voyageNumber: voy.voyageNumber,
      vesselId: voy.vesselId,
      vesselName: voy.vesselName,
      originPortCode: voy.originPortCode,
      destinationPortCode: voy.destinationPortCode,
      waypoints,
      coordinates: coords,
    };
  });
}

// ============================================================================
// 3. Unified Tracking Lookup, 9-Step Lifecycle & Public-Safe Sanitization
// ============================================================================

export interface TrackingSearchContext {
  shipments: Shipment[];
  containers: Container[];
  manifests: Manifest[];
  cargoItems: CargoItem[];
  portCalls: PortCall[];
  voyages: Voyage[];
  vessels: Vessel[];
  terminals: Terminal[];
  berths: Berth[];
  clearanceWorkflows: ClearanceWorkflow[];
  publicTracking: PublicTrackingRecord[];
}

export interface TrackingLookupResult {
  matchedBy: 'shipment_ref' | 'bill_of_lading' | 'container' | 'vessel_call' | 'public_code';
  queryNormalized: string;
  trackingCode: string;
  shipment?: Shipment;
  container?: Container;
  linkedContainers: Container[];
  cargoItems: CargoItem[];
  manifest?: Manifest;
  portCall?: PortCall;
  voyage?: Voyage;
  vessel?: Vessel;
  terminal?: Terminal;
  berth?: Berth;
  clearance?: ClearanceWorkflow;
  publicRecord?: PublicTrackingRecord;
  timeline: ShipmentTimelineStep[];
  isPublicSafe: boolean;
}

export interface PublicSafeTrackingSummary {
  trackingCode: string;
  kind: 'container' | 'bill_of_lading' | 'vessel_call';
  vesselName: string;
  voyageNumber?: string;
  terminalCode?: string;
  terminalNameEn?: string;
  terminalNameAr?: string;
  berthCode?: string;
  originPortCode?: string;
  destinationPortCode?: string;
  eta?: string;
  etd?: string;
  milestoneStatusEn: string;
  milestoneStatusAr: string;
  containerCount?: number;
  isoTypes?: string[];
  timeline: ShipmentTimelineStep[];
  vesselId?: string;
  voyageId?: string;
  isPublicSafe: true;
  isSimulated: true;
}

function normalizeStatusToStage(
  shipmentStatus?: ShipmentStatus,
  portCallStatus?: PortCall['status'],
  containerStatus?: Container['status']
): { stage: number; isHold: boolean } {
  if (shipmentStatus === 'on_hold' || shipmentStatus === 'customs_hold' || containerStatus === 'customs_hold') {
    return { stage: 7, isHold: true };
  }
  switch (shipmentStatus) {
    case 'expected':
    case 'manifested':
      return { stage: 1, isHold: false };
    case 'in_transit':
      return { stage: 3, isHold: false };
    case 'arrived':
      return { stage: 4, isHold: false };
    case 'discharged':
      return { stage: 5, isHold: false };
    case 'in_yard':
    case 'in_storage':
      return { stage: 6, isHold: false };
    case 'under_inspection':
    case 'pending_clearance':
      return { stage: 7, isHold: false };
    case 'cleared':
    case 'released':
      return { stage: 8, isHold: false };
    case 'delivered':
      return { stage: 9, isHold: false };
  }

  if (containerStatus === 'gate_out') return { stage: 9, isHold: false };
  if (containerStatus === 'cleared') return { stage: 8, isHold: false };
  if (containerStatus === 'inspection') return { stage: 7, isHold: false };
  if (containerStatus === 'in_yard') return { stage: 6, isHold: false };
  if (containerStatus === 'discharged') return { stage: 5, isHold: false };
  if (containerStatus === 'on_vessel' || containerStatus === 'in_transit') {
    if (portCallStatus === 'anchored' || portCallStatus === 'arrived') return { stage: 4, isHold: false };
    if (portCallStatus === 'berthed' || portCallStatus === 'working_cargo') return { stage: 4, isHold: false };
    return { stage: 3, isHold: false };
  }

  switch (portCallStatus) {
    case 'scheduled':
    case 'confirmed':
      return { stage: 1, isHold: false };
    case 'approaching':
      return { stage: 3, isHold: false };
    case 'arrived':
    case 'anchored':
    case 'piloting_in':
      return { stage: 4, isHold: false };
    case 'berthed':
    case 'working_cargo':
      return { stage: 5, isHold: false };
    case 'completed':
    case 'ready_to_sail':
    case 'departed':
      return { stage: 8, isHold: false };
    default:
      return { stage: 2, isHold: false };
  }
}

export function buildNineStepLifecycle(input: {
  shipment?: Shipment;
  container?: Container;
  linkedContainers?: Container[];
  manifest?: Manifest;
  portCall?: PortCall;
  voyage?: Voyage;
  terminal?: Terminal;
  clearance?: ClearanceWorkflow;
  publicRecord?: PublicTrackingRecord;
}): ShipmentTimelineStep[] {
  const {
    shipment,
    container,
    linkedContainers = [],
    manifest,
    portCall,
    voyage,
    terminal,
    clearance,
    publicRecord,
  } = input;

  if (shipment?.trackingTimeline && shipment.trackingTimeline.length === 9) {
    return shipment.trackingTimeline;
  }

  const primaryContainer = container ?? linkedContainers[0];
  const { stage, isHold } = normalizeStatusToStage(
    shipment?.status,
    portCall?.status,
    primaryContainer?.status
  );

  const originCode = shipment?.originPortCode ?? voyage?.originPortCode ?? manifest?.portOfLoadingCode ?? 'ORIGIN';
  const originEn = voyage?.originPortNameEn ?? PORT_COORDINATES[originCode]?.nameEn ?? originCode;
  const originAr = voyage?.originPortNameAr ?? PORT_COORDINATES[originCode]?.nameAr ?? originCode;
  const terminalCode = terminal?.code ?? portCall?.terminalCode ?? 'ACT';
  const berthCode = portCall?.berthCode ?? (terminalCode ? `${terminalCode}-B1` : 'Berth');

  const yardStr = primaryContainer?.yardLocation
    ? `Block ${primaryContainer.yardLocation.block} · Bay ${primaryContainer.yardLocation.bay}-${primaryContainer.yardLocation.row} T${primaryContainer.yardLocation.tier}`
    : `${terminalCode} Container Yard`;
  const yardStrAr = primaryContainer?.yardLocation
    ? `مربع ${primaryContainer.yardLocation.block} · باي ${primaryContainer.yardLocation.bay}-${primaryContainer.yardLocation.row} طبقة ${primaryContainer.yardLocation.tier}`
    : `ساحة محطة ${terminalCode}`;

  const templates: Array<Omit<ShipmentTimelineStep, 'state'>> = [
    {
      stepNumber: 1,
      key: 'manifest_booked',
      titleEn: 'Manifest Filed & Booked',
      titleAr: 'قيد المنافيست والحجز',
      timestamp: manifest?.submittedAt ?? shipment?.createdAt ?? portCall?.createdAt,
      locationEn: `${originEn} (${originCode})`,
      locationAr: `${originAr} (${originCode})`,
      departmentEn: 'Documentation & Manifest Desk',
      departmentAr: 'قسم التوثيق والمنافيست',
      notesEn: manifest
        ? `Manifest ${manifest.manifestNumber} lodged for ${shipment?.billOfLadingNumber ?? 'voyage'}.`
        : 'Electronic cargo booking registered in port community system.',
      notesAr: manifest
        ? `تم إيداع المنافيست ${manifest.manifestNumber} لبوليصة الشحن.`
        : 'تم تسجيل الحجز الإلكتروني في منظومة الميناء.',
    },
    {
      stepNumber: 2,
      key: 'vessel_departed_origin',
      titleEn: 'Vessel Departed Origin Port',
      titleAr: 'مغادرة السفينة ميناء الشحن',
      timestamp: voyage?.departureDate,
      locationEn: `${originEn} Departure Channel`,
      locationAr: `قناة مغادرة ${originAr}`,
      departmentEn: 'Carrier Maritime Operations',
      departmentAr: 'عمليات الخط الملاحي',
      notesEn: voyage
        ? `${voyage.vesselName} sailed on voyage ${voyage.voyageNumber}.`
        : 'Carrier confirmed vessel departure from port of loading.',
      notesAr: voyage
        ? `أبحرت ${voyage.vesselName} في الرحلة ${voyage.voyageNumber}.`
        : 'تم تأكيد إبحار السفينة من ميناء التحميل.',
    },
    {
      stepNumber: 3,
      key: 'maritime_transit',
      titleEn: 'In Maritime Transit',
      titleAr: 'في عرض البحر (عبور بحري)',
      timestamp: voyage?.departureDate ?? portCall?.eta,
      locationEn: 'Arabian Sea / Gulf of Aden Corridor',
      locationAr: 'بحر العرب / ممر خليج عدن',
      departmentEn: 'Vessel Traffic & Routing (Sim)',
      departmentAr: 'مراقبة الملاحة والخطوط (محاكاة)',
      notesEn: `En route to Aden (YEADE) · Estimated Arrival ${portCall?.eta ? portCall.eta.slice(0, 10) : 'Scheduled'}.`,
      notesAr: 'في المسار الملاحي نحو ميناء عدن وفق الجدول التشغيلي.',
    },
    {
      stepNumber: 4,
      key: 'arrived_aden_harbor',
      titleEn: 'Arrived Aden Harbor / Anchored',
      titleAr: 'الوصول إلى مرفأ عدن / المخطاف',
      timestamp: portCall?.ata ?? portCall?.eta,
      locationEn: `Aden Fairway & Outer Anchorage`,
      locationAr: 'قناة عدن والمخطاف الخارجي',
      departmentEn: 'Harbor Master & Pilotage',
      departmentAr: 'قبطانية الميناء والإرشاد البحري',
      notesEn: portCall?.ata
        ? `Vessel arrived harbor; assigned ${berthCode} at Terminal ${terminalCode}.`
        : `Scheduled berth window at ${berthCode} (${terminalCode}).`,
      notesAr: portCall?.ata
        ? `وصلت السفينة المرفأ وخُصص لها الرصيف ${berthCode} بمحطة ${terminalCode}.`
        : `موعد الرسو المجدول على الرصيف ${berthCode}.`,
    },
    {
      stepNumber: 5,
      key: 'discharged_at_terminal',
      titleEn: 'Discharged at Terminal Quay',
      titleAr: 'التفريغ على رصيف المحطة',
      timestamp: primaryContainer?.dischargedAt ?? portCall?.atb,
      locationEn: `${terminalCode} · ${berthCode}`,
      locationAr: `محطة ${terminalCode} · رصيف ${berthCode}`,
      departmentEn: 'Quayside Gantry & Stevedoring',
      departmentAr: 'عمليات الرافعات الجسرية والرصيف',
      notesEn:
        shipment?.containerCount === 0
          ? 'Direct bulk discharge conveyor / grab operations at quay.'
          : `Unloaded from vessel bay onto terminal prime movers.`,
      notesAr:
        shipment?.containerCount === 0
          ? 'تفريغ مباشر للبضائع السائبة على الرصيف.'
          : 'تم إنزال الحاويات من السفينة إلى قاطرات الرصيف.',
    },
    {
      stepNumber: 6,
      key: 'stacked_in_yard',
      titleEn: 'Stacked in Yard / Bonded Shed',
      titleAr: 'التستيف في الساحة / المستودع',
      timestamp: primaryContainer?.dischargedAt ?? shipment?.updatedAt,
      locationEn: yardStr,
      locationAr: yardStrAr,
      departmentEn: 'Container Yard & Warehousing',
      departmentAr: 'إدارة الساحات والمستودعات',
      notesEn: primaryContainer?.isReefer
        ? `Reefer plugged at ${primaryContainer.setTemperatureC ?? -18}°C telemetry setpoint.`
        : `Cargo positioned inside customs-bonded port storage zone.`,
      notesAr: primaryContainer?.isReefer
        ? `توصيل الحاوية المبردة عند درجة ${primaryContainer.setTemperatureC ?? -18}°م.`
        : 'تم تسكين الشحنة داخل المنطقة الجمركية المخصصة.',
    },
    {
      stepNumber: 7,
      key: 'customs_inspection',
      titleEn: isHold ? 'Customs Hold / Physical Inspection' : 'Customs Risk & Inspection Review',
      titleAr: isHold ? 'قيد جمركي / معاينة ميدانية' : 'المراجعة الجمركية والمعاينة',
      timestamp: clearance?.updatedAt ?? shipment?.updatedAt,
      locationEn: `${terminalCode} Inspection Bay`,
      locationAr: `منصة الفحص والمعاينة — ${terminalCode}`,
      departmentEn: 'Customs Clearance & Inspection',
      departmentAr: 'التخليص والتفتيش الجمركي',
      notesEn: isHold
        ? clearance?.holdReasonEn ?? 'Hold active pending HS classification or physical exam.'
        : 'Documentary verification, HS tariff check, and scanning workflow.',
      notesAr: isHold
        ? clearance?.holdReasonAr ?? 'الشحنة موقوفة مؤقتاً لاستكمال المعاينة الميدانية.'
        : 'مراجعة المستندات الجمركية وفحص المطابقة.',
    },
    {
      stepNumber: 8,
      key: 'cleared_released',
      titleEn: 'Dues Settled & Customs Released',
      titleAr: 'سداد الرسوم والإفراج الجمركي',
      timestamp: clearance?.releasedAt ?? clearance?.paidAt ?? primaryContainer?.releasedAt,
      locationEn: 'Aden Port Finance & Customs Gate',
      locationAr: 'الإدارة المالية وبوابة الإفراج الجمركي',
      departmentEn: 'Port Finance & Clearance Approval',
      departmentAr: 'المالية واعتماد الإفراج',
      notesEn: clearance?.isPaid
        ? `Port dues settled and Delivery Order authorized for gate pickup.`
        : 'Awaiting final tariff payment confirmation and electronic release.',
      notesAr: clearance?.isPaid
        ? 'تم سداد رسوم الميناء وإصدار إذن التسليم للاستلام.'
        : 'بانتظار تأكيد سداد الرسوم وإصدار إذن الإفراج الإلكتروني.',
    },
    {
      stepNumber: 9,
      key: 'delivered_gate_out',
      titleEn: 'Delivered Gate-Out',
      titleAr: 'الخروج من البوابة والتسليم',
      timestamp: primaryContainer?.status === 'gate_out' ? primaryContainer.releasedAt : undefined,
      locationEn: `${terminalCode} Outbound Gate`,
      locationAr: `بوابة الخروج — محطة ${terminalCode}`,
      departmentEn: 'Port Security & Gate Control',
      departmentAr: 'أمن الميناء والتحكم بالبوابات',
      notesEn:
        stage >= 9
          ? 'Cargo exited port perimeter with verified gate pass.'
          : publicRecord?.milestoneStatusEn ?? 'Pending final truck gate-out dispatch.',
      notesAr:
        stage >= 9
          ? 'غادرت الشحنة حرم الميناء بتصريح خروج معتمد.'
          : publicRecord?.milestoneStatusAr ?? 'بانتظار خروج الشاحنة من بوابة الميناء.',
    },
  ];

  return templates.map((step) => {
    let state: ShipmentTimelineStep['state'] = 'pending';
    if (step.stepNumber < stage) {
      state = 'completed';
    } else if (step.stepNumber === stage) {
      if (isHold && step.stepNumber === 7) {
        state = 'hold';
      } else if (stage === 9) {
        state = 'completed';
      } else {
        state = 'active';
      }
    }
    return {
      ...step,
      state,
    };
  });
}

export function resolveTrackingLookup(
  rawQuery: string,
  ctx: TrackingSearchContext,
  options: { isPublicSafe?: boolean } = {}
): TrackingLookupResult | null {
  const q = rawQuery.trim().toUpperCase();
  if (!q) return null;

  const isPublicSafe = Boolean(options.isPublicSafe);

  // 1. Direct container ISO match
  let matchedContainer = ctx.containers.find(
    (c) => c.containerNumber.trim().toUpperCase() === q
  );
  // 2. Direct Shipment Ref match
  let matchedShipment = ctx.shipments.find(
    (s) => (s.shipmentRef ?? '').trim().toUpperCase() === q
  );
  // 3. Direct B/L match
  const shipmentByBl = ctx.shipments.find(
    (s) => s.billOfLadingNumber.trim().toUpperCase() === q
  );
  if (!matchedShipment && shipmentByBl) {
    matchedShipment = shipmentByBl;
  }

  let matchedBy: TrackingLookupResult['matchedBy'] = 'bill_of_lading';
  if (matchedContainer) {
    matchedBy = 'container';
    if (!matchedShipment && matchedContainer.shipmentId) {
      matchedShipment = ctx.shipments.find((s) => s.id === matchedContainer!.shipmentId);
    }
    if (!matchedShipment && matchedContainer.billOfLadingNumber) {
      matchedShipment = ctx.shipments.find(
        (s) =>
          s.billOfLadingNumber.trim().toUpperCase() ===
          matchedContainer!.billOfLadingNumber!.trim().toUpperCase()
      );
    }
  } else if (matchedShipment) {
    matchedBy =
      (matchedShipment.shipmentRef ?? '').trim().toUpperCase() === q
        ? 'shipment_ref'
        : 'bill_of_lading';
  }

  // 4. PortCall Call Reference match
  let matchedPortCall = ctx.portCalls.find(
    (pc) => pc.callReference.trim().toUpperCase() === q
  );
  if (matchedPortCall && !matchedShipment) {
    matchedBy = 'vessel_call';
  }

  // 5. PublicTrackingRecord fallback (essential for Public Visitor or public code queries)
  const matchedPublic = ctx.publicTracking.find(
    (p) => p.trackingCode.trim().toUpperCase() === q
  );

  if (!matchedShipment && !matchedContainer && !matchedPortCall && !matchedPublic) {
    // Also support partial substring match on B/L, ShipmentRef, Container, or PublicCode
    const partialContainer = ctx.containers.find((c) =>
      c.containerNumber.trim().toUpperCase().includes(q)
    );
    const partialShipment = ctx.shipments.find(
      (s) =>
        s.billOfLadingNumber.trim().toUpperCase().includes(q) ||
        (s.shipmentRef ?? '').trim().toUpperCase().includes(q)
    );
    const partialPublic = ctx.publicTracking.find((p) =>
      p.trackingCode.trim().toUpperCase().includes(q)
    );
    if (partialContainer) {
      return resolveTrackingLookup(partialContainer.containerNumber, ctx, options);
    }
    if (partialShipment) {
      return resolveTrackingLookup(partialShipment.billOfLadingNumber, ctx, options);
    }
    if (partialPublic) {
      return resolveTrackingLookup(partialPublic.trackingCode, ctx, options);
    }
    return null;
  }

  if (!matchedShipment && !matchedContainer && !matchedPortCall && matchedPublic) {
    matchedBy = 'public_code';
    if (matchedPublic.kind === 'vessel_call') {
      matchedPortCall = ctx.portCalls.find(
        (pc) => pc.callReference.trim().toUpperCase() === matchedPublic.trackingCode.trim().toUpperCase()
      );
    }
  }

  const linkedContainers = matchedShipment
    ? ctx.containers.filter((c) => c.shipmentId === matchedShipment!.id)
    : matchedContainer
      ? [matchedContainer]
      : [];

  if (!matchedContainer && linkedContainers.length > 0) {
    matchedContainer = linkedContainers[0];
  }

  const manifest = matchedShipment
    ? ctx.manifests.find((m) => m.id === matchedShipment!.manifestId)
    : matchedContainer?.manifestId
      ? ctx.manifests.find((m) => m.id === matchedContainer!.manifestId)
      : undefined;

  const portCall =
    matchedPortCall ??
    ctx.portCalls.find(
      (pc) =>
        pc.id === matchedShipment?.portCallId ||
        pc.id === matchedContainer?.portCallId ||
        pc.id === manifest?.portCallId ||
        (matchedPublic?.vesselName && pc.vesselName === matchedPublic.vesselName)
    );

  const voyage = ctx.voyages.find(
    (v) => v.id === portCall?.voyageId || v.id === manifest?.voyageId
  );

  const vessel = ctx.vessels.find(
    (v) =>
      v.id === portCall?.vesselId ||
      v.id === voyage?.vesselId ||
      v.id === manifest?.vesselId ||
      (matchedPublic?.vesselName && v.name === matchedPublic.vesselName)
  );

  const terminal = ctx.terminals.find(
    (t) =>
      t.id === portCall?.terminalId ||
      t.id === matchedContainer?.terminalId ||
      (matchedPublic?.terminalCode && t.code === matchedPublic.terminalCode)
  );

  const berth = ctx.berths.find((b) => b.id === portCall?.berthId);

  const clearance = matchedShipment
    ? ctx.clearanceWorkflows.find((c) => c.shipmentId === matchedShipment!.id)
    : undefined;

  const cargoItems = matchedShipment
    ? ctx.cargoItems.filter((ci) => ci.shipmentId === matchedShipment!.id)
    : [];

  const publicRecord =
    matchedPublic ??
    ctx.publicTracking.find((p) => {
      const code = p.trackingCode.trim().toUpperCase();
      return (
        code === q ||
        code === matchedShipment?.billOfLadingNumber.trim().toUpperCase() ||
        code === matchedContainer?.containerNumber.trim().toUpperCase() ||
        code === portCall?.callReference.trim().toUpperCase()
      );
    });

  const timeline = buildNineStepLifecycle({
    shipment: matchedShipment,
    container: matchedContainer,
    linkedContainers,
    manifest,
    portCall,
    voyage,
    terminal,
    clearance,
    publicRecord,
  });

  const trackingCode =
    matchedBy === 'container'
      ? matchedContainer?.containerNumber ?? matchedShipment?.billOfLadingNumber ?? q
      : matchedShipment?.billOfLadingNumber ??
        matchedContainer?.containerNumber ??
        matchedPortCall?.callReference ??
        matchedPublic?.trackingCode ??
        q;

  return {
    matchedBy,
    queryNormalized: q,
    trackingCode,
    shipment: matchedShipment,
    container: matchedContainer,
    linkedContainers,
    cargoItems,
    manifest,
    portCall,
    voyage,
    vessel,
    terminal,
    berth,
    clearance,
    publicRecord,
    timeline,
    isPublicSafe,
  };
}

/**
 * Strips all commercial, financial, and trader-identifiable information
 * when rendering in Public Portal / Public Visitor safe view mode.
 */
export function sanitizeTrackingResultForPublic(
  result: TrackingLookupResult
): PublicSafeTrackingSummary {
  const activeStep =
    result.timeline.find((s) => s.state === 'hold' || s.state === 'active') ??
    result.timeline[result.timeline.length - 1];

  const sanitizedTimeline: ShipmentTimelineStep[] = result.timeline.map((step) => ({
    stepNumber: step.stepNumber,
    key: step.key,
    titleEn: step.titleEn,
    titleAr: step.titleAr,
    state: step.state,
    timestamp: step.timestamp,
    locationEn: result.terminal
      ? step.stepNumber >= 4
        ? `Port of Aden · ${result.terminal.code}`
        : step.locationEn
      : step.locationEn,
    locationAr: result.terminal
      ? step.stepNumber >= 4
        ? `ميناء عدن · ${result.terminal.code}`
        : step.locationAr
      : step.locationAr,
    departmentEn: step.departmentEn,
    departmentAr: step.departmentAr,
    notesEn:
      step.stepNumber === 1
        ? 'Manifest schedule registered with port control.'
        : step.stepNumber === 7 && step.state === 'hold'
          ? 'Subject to standard port inspection check.'
          : step.stepNumber === 8
            ? 'Port clearance milestone tracking.'
            : step.notesEn,
    notesAr:
      step.stepNumber === 1
        ? 'تم تسجيل المنافيست في جدول الميناء.'
        : step.stepNumber === 7 && step.state === 'hold'
          ? 'خاضعة لإجراءات المعاينة القياسية بالميناء.'
          : step.stepNumber === 8
            ? 'متابعة حالة الإفراج المينائي.'
            : step.notesAr,
  }));

  const isoTypes = Array.from(
    new Set(result.linkedContainers.map((c) => c.isoType))
  );

  return {
    trackingCode: result.trackingCode,
    kind:
      result.matchedBy === 'container'
        ? 'container'
        : result.matchedBy === 'vessel_call'
          ? 'vessel_call'
          : result.publicRecord?.kind ?? 'bill_of_lading',
    vesselName:
      result.vessel?.name ??
      result.portCall?.vesselName ??
      result.publicRecord?.vesselName ??
      'Scheduled Carrier (Sim)',
    voyageNumber: result.voyage?.voyageNumber ?? result.portCall?.voyageNumber,
    terminalCode: result.terminal?.code ?? result.portCall?.terminalCode ?? result.publicRecord?.terminalCode,
    terminalNameEn: result.terminal?.nameEn,
    terminalNameAr: result.terminal?.nameAr,
    berthCode: result.berth?.code ?? result.portCall?.berthCode,
    originPortCode: result.voyage?.originPortCode ?? result.shipment?.originPortCode,
    destinationPortCode: result.voyage?.destinationPortCode ?? result.shipment?.destinationPortCode ?? 'YEADE',
    eta: result.portCall?.eta ?? result.publicRecord?.eta ?? result.voyage?.eta,
    etd: result.portCall?.etd ?? result.voyage?.etd,
    milestoneStatusEn:
      result.publicRecord?.milestoneStatusEn ?? activeStep.titleEn,
    milestoneStatusAr:
      result.publicRecord?.milestoneStatusAr ?? activeStep.titleAr,
    containerCount: result.linkedContainers.length || undefined,
    isoTypes: isoTypes.length > 0 ? isoTypes : undefined,
    timeline: sanitizedTimeline,
    vesselId: result.vessel?.id,
    voyageId: result.voyage?.id,
    isPublicSafe: true,
    isSimulated: true,
  };
}
