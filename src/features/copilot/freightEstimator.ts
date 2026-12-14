import type { CargoCategory, ContainerIsoType } from '../../types/database';
import type {
  FreightCostBreakdown,
  FreightEstimatorInput,
  InlandDestinationId,
} from './copilotTypes';

interface CorridorSpec {
  id: InlandDestinationId;
  destinationEn: string;
  destinationAr: string;
  corridorEn: string;
  corridorAr: string;
  distanceKm: number;
  transitHoursRange: string;
  baseHaulage20Usd: number;
  baseHaulage40Usd: number;
  reeferSurchargeUsd: number;
  hazmatEscortUsd: number;
}

export const ADEN_INLAND_CORRIDORS: Record<InlandDestinationId, CorridorSpec> = {
  aden_local: {
    id: 'aden_local',
    destinationEn: 'Local Aden Zones',
    destinationAr: 'مناطق عدن المحلية',
    corridorEn: 'ACT / Maalla → Al-Mansoura, Crater & Sheikh Othman',
    corridorAr: 'عدن للحاويات / المعلا ← المنصورة وكريتر والشيخ عثمان',
    distanceKm: 18,
    transitHoursRange: '1–2 hrs',
    baseHaulage20Usd: 185,
    baseHaulage40Usd: 280,
    reeferSurchargeUsd: 240,
    hazmatEscortUsd: 210,
  },
  taiz: {
    id: 'taiz',
    destinationEn: 'Taiz',
    destinationAr: 'تعز',
    corridorEn: 'Port of Aden → Lahj → Al-Turbah / Taiz Industrial Hub',
    corridorAr: 'ميناء عدن ← لحج ← التربة / تعز الصناعية',
    distanceKm: 165,
    transitHoursRange: '5–7 hrs',
    baseHaulage20Usd: 720,
    baseHaulage40Usd: 1080,
    reeferSurchargeUsd: 420,
    hazmatEscortUsd: 390,
  },
  sanaa: {
    id: 'sanaa',
    destinationEn: "Sana'a",
    destinationAr: 'صنعاء',
    corridorEn: "Port of Aden → Al-Dalea → Dhamar → Sana'a Logistics Ring",
    corridorAr: 'ميناء عدن ← الضالع ← ذمار ← صنعاء',
    distanceKm: 365,
    transitHoursRange: '12–16 hrs',
    baseHaulage20Usd: 1380,
    baseHaulage40Usd: 2050,
    reeferSurchargeUsd: 640,
    hazmatEscortUsd: 580,
  },
  mukalla: {
    id: 'mukalla',
    destinationEn: 'Al-Mukalla',
    destinationAr: 'المكلا',
    corridorEn: 'Port of Aden → Abyan → Shabwah Coastal Highway → Mukalla',
    corridorAr: 'ميناء عدن ← أبين ← شبوة الساحلي ← المكلا',
    distanceKm: 615,
    transitHoursRange: '14–18 hrs',
    baseHaulage20Usd: 1620,
    baseHaulage40Usd: 2420,
    reeferSurchargeUsd: 720,
    hazmatEscortUsd: 650,
  },
};

export const ALL_INLAND_DESTINATIONS: InlandDestinationId[] = [
  'aden_local',
  'taiz',
  'sanaa',
  'mukalla',
];

const CATEGORY_CUSTOMS_BASE_20FT: Record<CargoCategory, number> = {
  humanitarian_aid: 180,
  foodstuffs: 340,
  pharmaceuticals: 360,
  construction_materials: 450,
  general_merchandise: 480,
  textiles: 460,
  machinery: 640,
  electronics: 680,
  vehicles: 710,
  chemicals: 760,
  fuel_products: 780,
};

export function inferContainerSizeFromIso(isoType?: ContainerIsoType): '20ft' | '40ft' {
  if (!isoType) return '40ft';
  return isoType.startsWith('20') ? '20ft' : '40ft';
}

export function estimateInlandFreightAndClearance(
  input: FreightEstimatorInput
): FreightCostBreakdown {
  const destId: InlandDestinationId = input.destinationId ?? 'sanaa';
  const corridor = ADEN_INLAND_CORRIDORS[destId];
  const is40 = input.containerSize === '40ft';
  const isoType: ContainerIsoType =
    input.isoType ??
    (input.isReefer ? (is40 ? '40RF' : '20RF') : is40 ? '40HC' : '20GP');

  const safeWeightMt = Math.max(1, Math.min(45, Number.isFinite(input.weightMt) ? input.weightMt : 18));
  const weightThreshold = is40 ? 24 : 18;
  const excessWeightMt = Math.max(0, safeWeightMt - weightThreshold);
  const heavyAxleSurchargeUsd = Math.round(excessWeightMt * 18);

  const inlandHaulageUsd = is40 ? corridor.baseHaulage40Usd : corridor.baseHaulage20Usd;
  const terminalHandlingUsd = is40 ? 430 : 290;

  const baseCustoms20 = CATEGORY_CUSTOMS_BASE_20FT[input.cargoCategory] ?? 480;
  const sizeMultiplier = is40 ? 1.45 : 1.0;
  const wharfageByWeight = Math.round(safeWeightMt * 8);
  const customsClearanceEstimateUsd = Math.round(baseCustoms20 * sizeMultiplier + wharfageByWeight);

  const isReeferActive =
    Boolean(input.isReefer) ||
    isoType === '20RF' ||
    isoType === '40RF' ||
    input.cargoCategory === 'pharmaceuticals';
  const reeferSurchargeUsd = isReeferActive ? corridor.reeferSurchargeUsd : 0;

  const isHazmatActive =
    Boolean(input.isHazmat) ||
    input.cargoCategory === 'chemicals' ||
    input.cargoCategory === 'fuel_products';
  const hazmatEscortUsd = isHazmatActive ? corridor.hazmatEscortUsd : 0;

  const totalEstimatedUsd =
    inlandHaulageUsd +
    terminalHandlingUsd +
    customsClearanceEstimateUsd +
    reeferSurchargeUsd +
    hazmatEscortUsd +
    heavyAxleSurchargeUsd;

  return {
    destinationId: corridor.id,
    destinationEn: corridor.destinationEn,
    destinationAr: corridor.destinationAr,
    corridorEn: corridor.corridorEn,
    corridorAr: corridor.corridorAr,
    distanceKm: corridor.distanceKm,
    transitHoursRange: corridor.transitHoursRange,
    originTerminalCode: input.originTerminalCode ?? 'ACT',
    containerSize: input.containerSize,
    isoType,
    weightMt: Math.round(safeWeightMt * 10) / 10,
    cargoCategory: input.cargoCategory,
    inlandHaulageUsd,
    terminalHandlingUsd,
    customsClearanceEstimateUsd,
    reeferSurchargeUsd,
    hazmatEscortUsd,
    heavyAxleSurchargeUsd,
    totalEstimatedUsd,
  };
}

export function estimateAllCorridors(
  baseInput: Omit<FreightEstimatorInput, 'destinationId'>,
  preferredDestination?: InlandDestinationId
): FreightCostBreakdown[] {
  const ordered = preferredDestination
    ? [
        preferredDestination,
        ...ALL_INLAND_DESTINATIONS.filter((d) => d !== preferredDestination),
      ]
    : ALL_INLAND_DESTINATIONS;

  return ordered.map((destinationId) =>
    estimateInlandFreightAndClearance({ ...baseInput, destinationId })
  );
}

export function detectDestinationFromQuery(query: string): InlandDestinationId | undefined {
  const q = query.toLowerCase();
  if (q.includes("sana'a") || q.includes('sanaa') || q.includes('صنعاء')) {
    return 'sanaa';
  }
  if (q.includes('taiz') || q.includes('تعز')) {
    return 'taiz';
  }
  if (q.includes('mukalla') || q.includes('hadramout') || q.includes('المكلا') || q.includes('حضرموت')) {
    return 'mukalla';
  }
  if (
    q.includes('local aden') ||
    q.includes('aden zone') ||
    q.includes('mansoura') ||
    q.includes('crater') ||
    q.includes('داخل عدن') ||
    q.includes('مناطق عدن') ||
    q.includes('المنصورة') ||
    q.includes('كريتر')
  ) {
    return 'aden_local';
  }
  return undefined;
}

export function detectContainerSizeFromQuery(query: string): '20ft' | '40ft' | undefined {
  const q = query.toLowerCase();
  if (
    /\b20\s?(ft|gp|rf|ot|tk|foot|feet)\b/.test(q) ||
    q.includes('20 قدم') ||
    q.includes('٢٠ قدم') ||
    q.includes('عشرين قدم')
  ) {
    return '20ft';
  }
  if (
    /\b40\s?(ft|gp|hc|rf|fr|foot|feet)\b/.test(q) ||
    q.includes('40 قدم') ||
    q.includes('٤٠ قدم') ||
    q.includes('أربعين قدم') ||
    q.includes('اربعين قدم')
  ) {
    return '40ft';
  }
  return undefined;
}

export function detectWeightMtFromQuery(query: string): number | undefined {
  const match = query.match(/(\d+(?:\.\d+)?)\s*(?:mt|tons?|tonnes?|طن|أطنان)/i);
  if (!match) return undefined;
  const val = Number(match[1]);
  return Number.isFinite(val) && val > 0 ? val : undefined;
}

export function detectCargoCategoryFromQuery(query: string): CargoCategory | undefined {
  const q = query.toLowerCase();
  if (q.includes('pharma') || q.includes('medical') || q.includes('medicine') || q.includes('أدوية') || q.includes('طبي') || q.includes('دوائي')) {
    return 'pharmaceuticals';
  }
  if (q.includes('food') || q.includes('grain') || q.includes('wheat') || q.includes('reefer') || q.includes('cold') || q.includes('أغذية') || q.includes('غذائ') || q.includes('مبرد') || q.includes('حبوب')) {
    return 'foodstuffs';
  }
  if (q.includes('hazmat') || q.includes('chemical') || q.includes('خطر') || q.includes('كيماو') || q.includes('كيميائ')) {
    return 'chemicals';
  }
  if (q.includes('fuel') || q.includes('diesel') || q.includes('oil') || q.includes('وقود') || q.includes('نفط') || q.includes('ديزل')) {
    return 'fuel_products';
  }
  if (q.includes('electronic') || q.includes('solar') || q.includes('إلكترون') || q.includes('الكترون') || q.includes('طاقة شمسية')) {
    return 'electronics';
  }
  if (q.includes('machinery') || q.includes('equipment') || q.includes('generator') || q.includes('معدات') || q.includes('آلات') || q.includes('مولدات')) {
    return 'machinery';
  }
  if (q.includes('construction') || q.includes('steel') || q.includes('cement') || q.includes('بناء') || q.includes('حديد') || q.includes('إسمنت')) {
    return 'construction_materials';
  }
  if (q.includes('vehicle') || q.includes('car') || q.includes('truck') || q.includes('مركبات') || q.includes('سيارات')) {
    return 'vehicles';
  }
  if (q.includes('humanitarian') || q.includes('relief') || q.includes('إغاث') || q.includes('إنساني')) {
    return 'humanitarian_aid';
  }
  if (q.includes('textile') || q.includes('garment') || q.includes('منسوجات') || q.includes('ملابس')) {
    return 'textiles';
  }
  return undefined;
}
