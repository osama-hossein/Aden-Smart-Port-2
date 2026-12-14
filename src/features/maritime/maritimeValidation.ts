import type {
  Berth,
  PilotageLogEntry,
  PortCall,
  PortCallStatus,
  Vessel,
  VesselType,
  Warehouse,
  WarehouseMovement,
} from '../../types/database';

export interface BilingualValidationMessage {
  code: string;
  en: string;
  ar: string;
}

export interface VesselFormInput {
  name: string;
  nameAr?: string;
  imoNumber: string;
  mmsi: string;
  callSign: string;
  type: VesselType;
  flagCountryCode: string;
  flagCountryEn: string;
  flagCountryAr: string;
  carrierName: string;
  grossTonnage: number;
  deadweightTonnage: number;
  teuCapacity?: number;
  lengthOverallMeters: number;
  beamMeters: number;
  maxDraftMeters: number;
  yearBuilt: number;
}

export function validateVesselInput(
  input: VesselFormInput,
  existingVessels: Vessel[],
  editingVesselId?: string
): BilingualValidationMessage[] {
  const errors: BilingualValidationMessage[] = [];

  if (!input.name.trim()) {
    errors.push({
      code: 'NAME_REQUIRED',
      en: 'Vessel name (English) is required.',
      ar: 'اسم السفينة (بالإنجليزية) مطلوب.',
    });
  }

  const cleanImo = input.imoNumber.trim();
  if (!/^\d{7}$/.test(cleanImo)) {
    errors.push({
      code: 'IMO_FORMAT',
      en: 'IMO number must be exactly 7 digits (e.g., 9481204).',
      ar: 'يجب أن يتكون رقم IMO من 7 أرقام بالضبط (مثال: 9481204).',
    });
  } else {
    const duplicate = existingVessels.find(
      (v) => v.imoNumber.trim() === cleanImo && v.id !== editingVesselId
    );
    if (duplicate) {
      errors.push({
        code: 'IMO_DUPLICATE',
        en: `IMO ${cleanImo} is already registered to ${duplicate.name}.`,
        ar: `رقم IMO (${cleanImo}) مسجل بالفعل للسفينة ${duplicate.nameAr ?? duplicate.name}.`,
      });
    }
  }

  const cleanMmsi = input.mmsi.trim();
  if (!/^\d{9}$/.test(cleanMmsi)) {
    errors.push({
      code: 'MMSI_FORMAT',
      en: 'MMSI must be exactly 9 digits.',
      ar: 'يجب أن يتكون رقم MMSI من 9 أرقام بالضبط.',
    });
  }

  if (!input.callSign.trim()) {
    errors.push({
      code: 'CALLSIGN_REQUIRED',
      en: 'Call sign is required.',
      ar: 'إشارة النداء مطلوبة.',
    });
  }

  if (!input.carrierName.trim()) {
    errors.push({
      code: 'CARRIER_REQUIRED',
      en: 'Shipping line / carrier name is required.',
      ar: 'اسم الخط الملاحي أو الشركة المشغلة مطلوب.',
    });
  }

  if (!Number.isFinite(input.lengthOverallMeters) || input.lengthOverallMeters <= 0) {
    errors.push({
      code: 'LOA_INVALID',
      en: 'Length Overall (LOA) must be greater than 0 meters.',
      ar: 'يجب أن يكون الطول الكلي (LOA) أكبر من 0 متر.',
    });
  }

  if (!Number.isFinite(input.beamMeters) || input.beamMeters <= 0) {
    errors.push({
      code: 'BEAM_INVALID',
      en: 'Beam width must be greater than 0 meters.',
      ar: 'يجب أن يكون عرض السفينة أكبر من 0 متر.',
    });
  }

  if (!Number.isFinite(input.maxDraftMeters) || input.maxDraftMeters <= 0) {
    errors.push({
      code: 'DRAFT_INVALID',
      en: 'Maximum draft must be greater than 0 meters.',
      ar: 'يجب أن يكون أقصى غاطس أكبر من 0 متر.',
    });
  }

  if (!Number.isFinite(input.grossTonnage) || input.grossTonnage <= 0) {
    errors.push({
      code: 'GT_INVALID',
      en: 'Gross tonnage must be greater than 0.',
      ar: 'يجب أن تكون الحمولة الإجمالية أكبر من 0.',
    });
  }

  if (!Number.isFinite(input.deadweightTonnage) || input.deadweightTonnage <= 0) {
    errors.push({
      code: 'DWT_INVALID',
      en: 'Deadweight tonnage must be greater than 0.',
      ar: 'يجب أن تكون الحمولة الساكنة أكبر من 0.',
    });
  }

  return errors;
}

export interface BerthAssignmentCheckInput {
  berth: Berth;
  vessel: Pick<Vessel, 'id' | 'name' | 'nameAr' | 'type' | 'lengthOverallMeters' | 'maxDraftMeters'>;
  arrivalDraftMeters?: number;
  windowStartIso: string;
  windowEndIso: string;
  existingPortCalls: PortCall[];
  ignorePortCallId?: string;
}

export interface BerthAssignmentValidationResult {
  valid: boolean;
  errors: BilingualValidationMessage[];
}

const INACTIVE_CALL_STATUSES: PortCallStatus[] = ['departed', 'cancelled'];

export function validateBerthAssignment(
  input: BerthAssignmentCheckInput
): BerthAssignmentValidationResult {
  const errors: BilingualValidationMessage[] = [];
  const { berth, vessel, windowStartIso, windowEndIso, existingPortCalls, ignorePortCallId } = input;

  if (berth.status === 'maintenance') {
    errors.push({
      code: 'BERTH_MAINTENANCE',
      en: `Berth ${berth.code} is currently closed for maintenance.`,
      ar: `الرصيف ${berth.code} مغلق حالياً لأعمال الصيانة.`,
    });
  }

  if (
    berth.allowedVesselTypes.length > 0 &&
    !berth.allowedVesselTypes.includes(vessel.type)
  ) {
    errors.push({
      code: 'VESSEL_TYPE_INCOMPATIBLE',
      en: `Berth ${berth.code} does not support ${vessel.type.replace('_', ' ')} vessels.`,
      ar: `الرصيف ${berth.code} غير مخصص لاستقبال سفن من نوع (${vessel.type}).`,
    });
  }

  if (vessel.lengthOverallMeters > berth.maxLoaMeters) {
    errors.push({
      code: 'LOA_EXCEEDS_LIMIT',
      en: `Vessel LOA (${vessel.lengthOverallMeters.toFixed(1)} m) exceeds ${berth.code} max LOA (${berth.maxLoaMeters.toFixed(1)} m).`,
      ar: `طول السفينة (${vessel.lengthOverallMeters.toFixed(1)} م) يتجاوز الحد الأقصى للرصيف ${berth.code} (${berth.maxLoaMeters.toFixed(1)} م).`,
    });
  }

  const effectiveDraft =
    input.arrivalDraftMeters !== undefined && Number.isFinite(input.arrivalDraftMeters)
      ? input.arrivalDraftMeters
      : vessel.maxDraftMeters;

  if (effectiveDraft > berth.maxDraftMeters) {
    errors.push({
      code: 'DRAFT_EXCEEDS_LIMIT',
      en: `Vessel draft (${effectiveDraft.toFixed(1)} m) exceeds ${berth.code} max draft (${berth.maxDraftMeters.toFixed(1)} m).`,
      ar: `غاطس السفينة (${effectiveDraft.toFixed(1)} م) يتجاوز أقصى غاطس للرصيف ${berth.code} (${berth.maxDraftMeters.toFixed(1)} م).`,
    });
  }

  const startMs = new Date(windowStartIso).getTime();
  const endMs = new Date(windowEndIso).getTime();

  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    errors.push({
      code: 'WINDOW_INVALID',
      en: 'Departure window (ETD) must be later than arrival window (ETA).',
      ar: 'يجب أن يكون موعد المغادرة المتوقع (ETD) بعد موعد الوصول (ETA).',
    });
  } else {
    const overlapping = existingPortCalls.filter((pc) => {
      if (pc.id === ignorePortCallId) return false;
      if (pc.berthId !== berth.id) return false;
      if (INACTIVE_CALL_STATUSES.includes(pc.status)) return false;

      const pcStart = new Date(pc.atb ?? pc.eta).getTime();
      const pcEnd = new Date(pc.atd ?? pc.etd).getTime();
      if (Number.isNaN(pcStart) || Number.isNaN(pcEnd)) return false;

      return startMs < pcEnd && endMs > pcStart;
    });

    for (const conflict of overlapping) {
      errors.push({
        code: 'TIME_SLOT_OVERLAP',
        en: `Time slot overlaps with ${conflict.callReference} (${conflict.vesselName}) scheduled on ${berth.code}.`,
        ar: `يتعارض النطاق الزمني مع طلب الرسو ${conflict.callReference} (${conflict.vesselName}) على الرصيف ${berth.code}.`,
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export interface WarehouseMovementInput {
  warehouse: Warehouse;
  direction: WarehouseMovement['direction'];
  quantity: number;
  referenceNumber: string;
  cargoSummaryEn: string;
  cargoSummaryAr: string;
  operatorName: string;
}

export interface WarehouseMovementResult {
  valid: boolean;
  errors: BilingualValidationMessage[];
  nextUsedCapacity: number;
  nextStatus: Warehouse['status'];
  movement?: WarehouseMovement;
}

export function validateAndApplyWarehouseMovement(
  input: WarehouseMovementInput
): WarehouseMovementResult {
  const errors: BilingualValidationMessage[] = [];
  const { warehouse, direction, quantity, referenceNumber, cargoSummaryEn, cargoSummaryAr, operatorName } = input;

  if (!Number.isFinite(quantity) || quantity <= 0) {
    errors.push({
      code: 'QTY_INVALID',
      en: 'Movement quantity must be greater than 0.',
      ar: 'يجب أن تكون كمية الحركة أكبر من 0.',
    });
  }

  if (!referenceNumber.trim()) {
    errors.push({
      code: 'REF_REQUIRED',
      en: 'Reference / Gate Pass number is required.',
      ar: 'رقم المرجع أو تصريح البوابة مطلوب.',
    });
  }

  if (!cargoSummaryEn.trim()) {
    errors.push({
      code: 'SUMMARY_REQUIRED',
      en: 'Cargo movement description is required.',
      ar: 'وصف حركة البضاعة مطلوب.',
    });
  }

  let nextUsed = warehouse.usedCapacity;
  if (direction === 'inbound') {
    nextUsed = warehouse.usedCapacity + quantity;
    if (nextUsed > warehouse.totalCapacity) {
      errors.push({
        code: 'CAPACITY_EXCEEDED',
        en: `Inbound quantity (${quantity} ${warehouse.capacityUnit}) exceeds available space (${warehouse.totalCapacity - warehouse.usedCapacity} ${warehouse.capacityUnit}).`,
        ar: `الكمية الواردة (${quantity} ${warehouse.capacityUnit}) تتجاوز السعة المتاحة (${warehouse.totalCapacity - warehouse.usedCapacity} ${warehouse.capacityUnit}).`,
      });
    }
  } else {
    nextUsed = warehouse.usedCapacity - quantity;
    if (nextUsed < 0) {
      errors.push({
        code: 'INSUFFICIENT_STOCK',
        en: `Cannot dispatch ${quantity} ${warehouse.capacityUnit}; current occupancy is ${warehouse.usedCapacity} ${warehouse.capacityUnit}.`,
        ar: `لا يمكن إخراج ${quantity} ${warehouse.capacityUnit} لأن الرصيد الحالي هو ${warehouse.usedCapacity} ${warehouse.capacityUnit}.`,
      });
    }
  }

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
      nextUsedCapacity: warehouse.usedCapacity,
      nextStatus: warehouse.status,
    };
  }

  const ratio = warehouse.totalCapacity > 0 ? nextUsed / warehouse.totalCapacity : 0;
  const nextStatus: Warehouse['status'] =
    warehouse.status === 'maintenance' || warehouse.status === 'offline'
      ? warehouse.status
      : ratio >= 0.9
        ? 'congested'
        : 'operational';

  const timestamp = new Date().toISOString();
  const movement: WarehouseMovement = {
    id: `whm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    warehouseId: warehouse.id,
    warehouseCode: warehouse.code,
    direction,
    quantity,
    unit: warehouse.capacityUnit,
    referenceNumber: referenceNumber.trim(),
    cargoSummaryEn: cargoSummaryEn.trim(),
    cargoSummaryAr: cargoSummaryAr.trim() || cargoSummaryEn.trim(),
    operatorName,
    timestamp,
  };

  return {
    valid: true,
    errors: [],
    nextUsedCapacity: nextUsed,
    nextStatus,
    movement,
  };
}

export function getSeedPilotageLogsForPortCall(pc: PortCall): PilotageLogEntry[] {
  if (pc.pilotageLogs && pc.pilotageLogs.length > 0) {
    return pc.pilotageLogs;
  }

  const logs: PilotageLogEntry[] = [
    {
      id: `pil-${pc.id}-1`,
      timestamp: pc.eta,
      eventType: 'pilot_ordered',
      pilotName: 'Capt. Faisal Al-Khatib',
      tugBoats: `${pc.tugsAssigned} Harbor Tugs`,
      draftObservedMeters: pc.arrivalDraftMeters,
      windKnots: 11,
      notesEn: `Pilotage notice issued for ${pc.vesselName} at Aden Fairway Buoy.`,
      notesAr: `إصدار إشعار الإرشاد للسفينة ${pc.vesselName} عند عوامة المدخل.`,
    },
  ];

  if (pc.ata) {
    logs.push({
      id: `pil-${pc.id}-2`,
      timestamp: pc.ata,
      eventType: 'pilot_boarded',
      pilotName: 'Capt. Salem Ba-Haroon',
      tugBoats: pc.tugsAssigned >= 2 ? 'Tug Aden 1 · Tug Crater 2' : 'Tug Aden 1',
      draftObservedMeters: pc.arrivalDraftMeters,
      windKnots: 12,
      notesEn: 'Marine pilot boarded on port side; approach channel clearance confirmed.',
      notesAr: 'صعود المرشد البحري على متن السفينة وتأكيد خلو قناة الاقتراب.',
    });
  }

  if (pc.atb) {
    logs.push({
      id: `pil-${pc.id}-3`,
      timestamp: pc.atb,
      eventType: 'all_fast',
      pilotName: 'Capt. Salem Ba-Haroon',
      tugBoats: pc.tugsAssigned >= 2 ? 'Tug Aden 1 · Tug Crater 2' : 'Tug Aden 1',
      draftObservedMeters: pc.arrivalDraftMeters,
      windKnots: 9,
      notesEn: `All fast alongside ${pc.berthCode ?? pc.terminalCode}; gangway & customs clearance ready.`,
      notesAr: `إتمام الربط على الرصيف ${pc.berthCode ?? pc.terminalCode} وجاهزية السلم البحري.`,
    });
  }

  if (pc.status === 'working_cargo') {
    logs.push({
      id: `pil-${pc.id}-4`,
      timestamp: pc.updatedAt,
      eventType: 'ops_started',
      pilotName: 'Port Control Desk',
      tugBoats: 'Tugs released',
      draftObservedMeters: pc.arrivalDraftMeters,
      windKnots: 8,
      notesEn: 'Shore gantry & manifold cargo handling operations commenced.',
      notesAr: 'بدء عمليات مناولة البضائع والرافعات الجسرية على الرصيف.',
    });
  }

  return logs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}
