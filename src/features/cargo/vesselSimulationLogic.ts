import type {
  Berth,
  GeoPoint,
  PortCall,
  Terminal,
  Vessel,
  VesselOperationalStatus,
  Voyage,
} from '../../types/database';
import { PORT_COORDINATES } from './cargoLogic';

export type VesselVisualCategory =
  | 'berthed'
  | 'in_transit'
  | 'anchored'
  | 'departed'
  | 'detained';

export type VoyageLegStatus =
  | 'inbound_to_berth'
  | 'alongside_berth'
  | 'outbound_departing';

export type PlaybackSpeed = 1 | 2 | 5;

export interface VesselTrackModel {
  vesselId: string;
  vesselName: string;
  vesselNameAr?: string;
  imoNumber: string;
  vesselType: Vessel['type'];
  baseStatus: VesselOperationalStatus;
  voyageId?: string;
  voyageNumber?: string;
  portCallId?: string;
  callReference?: string;
  terminalId?: string;
  terminalCode?: string;
  berthCode?: string;
  originPortCode?: string;
  destinationPortCode: string;
  destinationLabelEn: string;
  destinationLabelAr: string;
  nextPortCode?: string;
  eta?: string;
  etd?: string;
  /** Regional sea-lane polyline [lat, lng] built from Voyage origin, intermediate ports & Aden */
  seaLaneCoordinates: [number, number][];
  /** Inbound deep-water channel waypoints from open sea / anchorage to berth */
  inboundWaypoints: GeoPoint[];
  /** Outbound deep-water channel waypoints reversing out from berth to sea */
  outboundWaypoints: GeoPoint[];
  /** Primary displayed local harbor trajectory */
  simulationWaypoints: GeoPoint[];
  berthPoint: GeoPoint;
  initialHeadingDegrees: number;
  berthHeadingDegrees: number;
  cruiseSpeedKnots: number;
  /** Round-trip timeline schedule windows in [0..1] */
  inboundStart: number;
  inboundEnd: number;
  dwellEnd: number;
  outboundEnd: number;
  motionProfile: 'round_trip_inbound_first' | 'anchorage_round_trip' | 'berth_then_outbound' | 'stationary';
  /** Commercial fields strictly omitted when isPublicSafe === true */
  agentNameEn?: string;
  agentNameAr?: string;
  cargoSummaryMt?: number;
  containersCount?: number;
  isPublicSafe: boolean;
}

export interface SimulatedVesselFrame {
  vesselId: string;
  vesselName: string;
  vesselNameAr?: string;
  imoNumber: string;
  vesselType: Vessel['type'];
  position: GeoPoint;
  headingDegrees: number;
  speedKnots: number;
  visualCategory: VesselVisualCategory;
  statusLabelEn: string;
  statusLabelAr: string;
  voyageLegStatus: VoyageLegStatus;
  voyageLegLabelEn: string;
  voyageLegLabelAr: string;
  colorHex: string;
  destinationLabelEn: string;
  destinationLabelAr: string;
  voyageNumber?: string;
  terminalCode?: string;
  berthCode?: string;
  originPortCode?: string;
  destinationPortCode: string;
  eta?: string;
  /** Included only for authorized internal/trader users, undefined in Public view */
  agentNameEn?: string;
  agentNameAr?: string;
  cargoSummaryMt?: number;
  containersCount?: number;
  isPublicSafe: boolean;
  progressAlongLeg: number;
}

// ============================================================================
// Verified Port of Aden & Gulf of Aden Deep-Water Waypoints (strictly lat, lng)
// ============================================================================

export const ADEN_TERMINAL_QUAY_COORDS = {
  ACT: { lat: 12.7848, lng: 44.9752 },
  MW: { lat: 12.7948, lng: 44.9935 },
  OH: { lat: 12.768, lng: 44.922 },
} as const;

export const ADEN_FAIRWAY_GATE: GeoPoint = { lat: 12.712, lng: 44.956 };
export const ADEN_OUTER_ANCHORAGE: GeoPoint = { lat: 12.748, lng: 44.956 };
export const ADEN_PILOT_BOARDING: GeoPoint = { lat: 12.768, lng: 44.956 };
export const ADEN_INNER_BAY_CENTER: GeoPoint = { lat: 12.782, lng: 44.962 };
export const ADEN_TURNING_BASIN: GeoPoint = { lat: 12.785, lng: 44.969 };
export const ADEN_MAALLA_CHANNEL: GeoPoint = { lat: 12.7905, lng: 44.9785 };
export const ADEN_OIL_HARBOR_CHANNEL: GeoPoint = { lat: 12.7685, lng: 44.938 };

export const BAB_EL_MANDAB_WAYPOINT: GeoPoint = { lat: 12.635, lng: 43.35 };
export const GULF_WEST_TRANSIT_POINT: GeoPoint = { lat: 12.56, lng: 43.85 };
export const OUTBOUND_RED_SEA_POINT: GeoPoint = { lat: 12.655, lng: 44.62 };
export const OUTBOUND_EAST_GULF_POINT: GeoPoint = { lat: 12.6815, lng: 45.092 };
export const GULF_EAST_DEEP_POINT: GeoPoint = { lat: 12.715, lng: 45.28 };

export const ADEN_HARBOR_FAIRWAY_POLYLINE: [number, number][] = [
  [OUTBOUND_EAST_GULF_POINT.lat, OUTBOUND_EAST_GULF_POINT.lng],
  [ADEN_FAIRWAY_GATE.lat, ADEN_FAIRWAY_GATE.lng],
  [ADEN_OUTER_ANCHORAGE.lat, ADEN_OUTER_ANCHORAGE.lng],
  [ADEN_PILOT_BOARDING.lat, ADEN_PILOT_BOARDING.lng],
  [ADEN_INNER_BAY_CENTER.lat, ADEN_INNER_BAY_CENTER.lng],
  [ADEN_TURNING_BASIN.lat, ADEN_TURNING_BASIN.lng],
  [ADEN_TERMINAL_QUAY_COORDS.ACT.lat, ADEN_TERMINAL_QUAY_COORDS.ACT.lng],
];

// Land exclusion polygons around Aden Harbor so simulated ships never cross headlands/peninsulas
const ADEN_LAND_EXCLUSION_POLYGONS: GeoPoint[][] = [
  // Little Aden / Al Buraika Peninsula (west of Oil Harbor jetty)
  [
    { lat: 12.735, lng: 44.865 },
    { lat: 12.764, lng: 44.872 },
    { lat: 12.764, lng: 44.916 },
    { lat: 12.742, lng: 44.912 },
  ],
  // Tawahi / Steamer Point & Crater Peninsula (south of Ma'alla inner basin)
  [
    { lat: 12.762, lng: 44.982 },
    { lat: 12.7875, lng: 44.981 },
    { lat: 12.7895, lng: 45.012 },
    { lat: 12.783, lng: 45.048 },
    { lat: 12.76, lng: 45.042 },
  ],
  // North Khormaksar / Caltex Causeway Mainland (strictly north of ACT/Ma'alla berths)
  [
    { lat: 12.7965, lng: 44.93 },
    { lat: 12.835, lng: 44.93 },
    { lat: 12.835, lng: 45.06 },
    { lat: 12.7975, lng: 45.055 },
  ],
];

// Verified deep-water Aden approach & harbor branch segments
const ADEN_SEA_CORRIDORS: GeoPoint[][] = [
  // Main Gulf & Harbor Spine (East Gulf -> Fairway -> Turning Basin -> ACT)
  [
    GULF_EAST_DEEP_POINT,
    OUTBOUND_EAST_GULF_POINT,
    ADEN_FAIRWAY_GATE,
    ADEN_OUTER_ANCHORAGE,
    ADEN_PILOT_BOARDING,
    ADEN_INNER_BAY_CENTER,
    ADEN_TURNING_BASIN,
    ADEN_TERMINAL_QUAY_COORDS.ACT,
  ],
  // West Gulf / Bab-el-Mandeb Spine
  [BAB_EL_MANDAB_WAYPOINT, GULF_WEST_TRANSIT_POINT, OUTBOUND_RED_SEA_POINT, ADEN_FAIRWAY_GATE],
  // Ma'alla Inner Harbor Channel
  [ADEN_TURNING_BASIN, ADEN_MAALLA_CHANNEL, ADEN_TERMINAL_QUAY_COORDS.MW],
  // Oil Harbor Western Channel
  [ADEN_PILOT_BOARDING, ADEN_OIL_HARBOR_CHANNEL, ADEN_TERMINAL_QUAY_COORDS.OH],
];

const ADEN_DESIGNATED_ANCHORAGE_AND_BERTHS: Array<{ center: GeoPoint; radiusNm: number }> = [
  { center: ADEN_OUTER_ANCHORAGE, radiusNm: 0.45 },
  { center: ADEN_TERMINAL_QUAY_COORDS.ACT, radiusNm: 0.2 },
  { center: ADEN_TERMINAL_QUAY_COORDS.MW, radiusNm: 0.2 },
  { center: ADEN_TERMINAL_QUAY_COORDS.OH, radiusNm: 0.2 },
];

const EARTH_RADIUS_NM = 3440.065;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * Normalizes a GeoPoint and converts it strictly to Leaflet's [latitude, longitude] tuple.
 * Guards against accidental [lng, lat] inversions in the Red Sea / Gulf of Aden corridor.
 */
export function normalizeGeoPoint(point: GeoPoint): GeoPoint {
  const lat = Number(point.lat);
  const lng = Number(point.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { ...ADEN_OUTER_ANCHORAGE };
  }
  // Detect swapped [lng, lat] for Aden/Gulf of Aden (real lat 10..26, real lng 40..65)
  if (lat >= 40 && lat <= 65 && lng >= 10 && lng <= 26) {
    return { lat: lng, lng: lat };
  }
  return {
    lat: Math.max(-85, Math.min(85, lat)),
    lng: Math.max(-180, Math.min(180, lng)),
  };
}

export function toLeafletLatLng(point: GeoPoint): [number, number] {
  const normalized = normalizeGeoPoint(point);
  return [normalized.lat, normalized.lng];
}

function isPointInsidePolygon(point: GeoPoint, polygon: GeoPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lng;
    const yi = polygon[i].lat;
    const xj = polygon[j].lng;
    const yj = polygon[j].lat;

    const intersects =
      yi > point.lat !== yj > point.lat &&
      point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function closestPointOnSegment(point: GeoPoint, a: GeoPoint, b: GeoPoint): GeoPoint {
  const cosLat = Math.cos(toRad((a.lat + b.lat) / 2));
  const dx = (b.lng - a.lng) * cosLat;
  const dy = b.lat - a.lat;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return a;

  const px = (point.lng - a.lng) * cosLat;
  const py = point.lat - a.lat;
  const t = Math.max(0, Math.min(1, (px * dx + py * dy) / lenSq));
  return {
    lat: a.lat + (b.lat - a.lat) * t,
    lng: a.lng + (b.lng - a.lng) * t,
  };
}

export function isPointInAdenLandZone(point: GeoPoint): boolean {
  return ADEN_LAND_EXCLUSION_POLYGONS.some((poly) => isPointInsidePolygon(point, poly));
}

/**
 * Validates any simulated coordinate and snaps/clamps it strictly onto
 * deep-water sea lanes or designated Aden anchorage/berth zones if it falls
 * on land or outside navigable channels.
 */
export function validateAndSnapSeaCoordinate(
  rawPoint: GeoPoint,
  allowedTargets: GeoPoint[] = []
): GeoPoint {
  const point = normalizeGeoPoint(rawPoint);

  const withinAdenBox =
    point.lat >= 12.6 && point.lat <= 12.86 && point.lng >= 44.84 && point.lng <= 45.32;

  // Outside the local Aden harbor & approach box (open sea routes), verify not inside Aden land
  if (!withinAdenBox) {
    return point;
  }

  const onLand = isPointInAdenLandZone(point);

  // Check if already close to a designated anchorage/berth point
  const allZones = [
    ...ADEN_DESIGNATED_ANCHORAGE_AND_BERTHS,
    ...allowedTargets.map((center) => ({ center: normalizeGeoPoint(center), radiusNm: 0.25 })),
  ];
  if (!onLand) {
    for (const zone of allZones) {
      if (haversineDistanceNm(point, zone.center) <= zone.radiusNm) {
        return point;
      }
    }
  }

  // Find closest navigable sea-lane point across all Aden corridors
  let bestPoint: GeoPoint = ADEN_OUTER_ANCHORAGE;
  let bestDistNm = Infinity;

  const corridors: GeoPoint[][] = [...ADEN_SEA_CORRIDORS];
  if (allowedTargets.length > 0) {
    for (const target of allowedTargets) {
      const normalizedTarget = normalizeGeoPoint(target);
      if (!isPointInAdenLandZone(normalizedTarget)) {
        corridors.push([ADEN_TURNING_BASIN, normalizedTarget]);
      }
    }
  }

  for (const corridor of corridors) {
    for (let i = 0; i < corridor.length - 1; i++) {
      const candidate = closestPointOnSegment(point, corridor[i], corridor[i + 1]);
      if (isPointInAdenLandZone(candidate)) continue;
      const dist = haversineDistanceNm(point, candidate);
      if (dist < bestDistNm) {
        bestDistNm = dist;
        bestPoint = candidate;
      }
    }
  }

  // Allow slight natural fairway width (0.32 nm) if not on land; otherwise snap directly to channel
  if (!onLand && bestDistNm <= 0.32) {
    return point;
  }

  return bestPoint;
}

export function haversineDistanceNm(from: GeoPoint, to: GeoPoint): number {
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_NM * c;
}

export function computeBearingDegrees(from: GeoPoint, to: GeoPoint): number {
  if (Math.abs(from.lat - to.lat) < 1e-7 && Math.abs(from.lng - to.lng) < 1e-7) {
    return 0;
  }
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const bearing = (toDeg(Math.atan2(y, x)) + 360) % 360;
  return Math.round(bearing);
}

export function interpolateTrackPosition(
  waypoints: GeoPoint[],
  rawProgress: number,
  fallbackHeading = 0
): { position: GeoPoint; headingDegrees: number; segmentIndex: number } {
  if (waypoints.length === 0) {
    return {
      position: PORT_COORDINATES.YEADE.coords,
      headingDegrees: fallbackHeading,
      segmentIndex: 0,
    };
  }
  if (waypoints.length === 1) {
    return {
      position: waypoints[0],
      headingDegrees: fallbackHeading,
      segmentIndex: 0,
    };
  }

  const progress = clampProgress(rawProgress);
  const segmentLengths: number[] = [];
  let totalLength = 0;

  for (let i = 0; i < waypoints.length - 1; i++) {
    const len = Math.max(0.0001, haversineDistanceNm(waypoints[i], waypoints[i + 1]));
    segmentLengths.push(len);
    totalLength += len;
  }

  if (totalLength <= 0.0001) {
    return {
      position: waypoints[0],
      headingDegrees: fallbackHeading,
      segmentIndex: 0,
    };
  }

  const targetDist = progress * totalLength;
  let traversed = 0;

  for (let i = 0; i < segmentLengths.length; i++) {
    const segLen = segmentLengths[i];
    if (traversed + segLen >= targetDist || i === segmentLengths.length - 1) {
      const localRatio = clampProgress((targetDist - traversed) / segLen);
      const start = waypoints[i];
      const end = waypoints[i + 1];
      const lat = start.lat + (end.lat - start.lat) * localRatio;
      const lng = start.lng + (end.lng - start.lng) * localRatio;
      const heading = computeBearingDegrees(start, end);
      return {
        position: { lat, lng },
        headingDegrees: heading,
        segmentIndex: i,
      };
    }
    traversed += segLen;
  }

  const last = waypoints[waypoints.length - 1];
  const prev = waypoints[waypoints.length - 2];
  return {
    position: last,
    headingDegrees: computeBearingDegrees(prev, last),
    segmentIndex: waypoints.length - 2,
  };
}

export function getVisualStatusMeta(category: VesselVisualCategory): {
  category: VesselVisualCategory;
  labelEn: string;
  labelAr: string;
  colorHex: string;
} {
  switch (category) {
    case 'berthed':
      return {
        category: 'berthed',
        labelEn: 'Berthed',
        labelAr: 'راسية بالرصيف',
        colorHex: '#10b981',
      };
    case 'in_transit':
      return {
        category: 'in_transit',
        labelEn: 'In Transit',
        labelAr: 'في المسار البحري',
        colorHex: '#3b82f6',
      };
    case 'anchored':
      return {
        category: 'anchored',
        labelEn: 'Anchored',
        labelAr: 'في المخطاف',
        colorHex: '#f59e0b',
      };
    case 'detained':
      return {
        category: 'detained',
        labelEn: 'Detained',
        labelAr: 'محتجزة',
        colorHex: '#ef4444',
      };
    case 'departed':
    default:
      return {
        category: 'departed',
        labelEn: 'Departed',
        labelAr: 'غادرت الميناء',
        colorHex: '#94a3b8',
      };
  }
}

export function getVoyageLegMeta(leg: VoyageLegStatus): {
  leg: VoyageLegStatus;
  labelEn: string;
  labelAr: string;
} {
  switch (leg) {
    case 'inbound_to_berth':
      return {
        leg: 'inbound_to_berth',
        labelEn: 'Inbound to Berth',
        labelAr: 'قادمة نحو الرصيف',
      };
    case 'alongside_berth':
      return {
        leg: 'alongside_berth',
        labelEn: 'Alongside Berth',
        labelAr: 'راسية بالرصيف',
      };
    case 'outbound_departing':
      return {
        leg: 'outbound_departing',
        labelEn: 'Outbound / Departing',
        labelAr: 'مغادرة عبر القناة',
      };
  }
}

export function mapOperationalStatusToCategory(
  status: VesselOperationalStatus
): VesselVisualCategory {
  switch (status) {
    case 'berthed':
    case 'cargo_ops':
      return 'berthed';
    case 'anchorage':
      return 'anchored';
    case 'en_route':
    case 'approaching':
    case 'departing':
      return 'in_transit';
    case 'detained':
      return 'detained';
    case 'departed':
    default:
      return 'departed';
  }
}

function buildTerminalChannelSegments(
  terminalCode: string | undefined,
  berthPoint: GeoPoint
): GeoPoint[] {
  if (terminalCode === 'OH') {
    return [ADEN_PILOT_BOARDING, ADEN_OIL_HARBOR_CHANNEL, berthPoint];
  }
  if (terminalCode === 'MW') {
    return [
      ADEN_PILOT_BOARDING,
      ADEN_INNER_BAY_CENTER,
      ADEN_TURNING_BASIN,
      ADEN_MAALLA_CHANNEL,
      berthPoint,
    ];
  }
  // ACT & default deep-water container terminal
  return [
    ADEN_PILOT_BOARDING,
    ADEN_INNER_BAY_CENTER,
    ADEN_TURNING_BASIN,
    berthPoint,
  ];
}

function resolveOutboundSeaPoint(nextPortCode?: string): GeoPoint {
  const upper = nextPortCode?.trim().toUpperCase();
  if (
    upper &&
    ['YEMUK', 'OMSLL', 'OMSOH', 'AEJEA', 'AEFJR', 'LKCMB', 'SGSIN'].includes(upper)
  ) {
    return OUTBOUND_EAST_GULF_POINT;
  }
  return OUTBOUND_RED_SEA_POINT;
}

function resolveInboundApproachPoint(voyage?: Voyage): GeoPoint {
  const lastOrigin =
    voyage?.previousPorts && voyage.previousPorts.length > 0
      ? voyage.previousPorts[voyage.previousPorts.length - 1].toUpperCase()
      : voyage?.originPortCode?.toUpperCase();

  if (lastOrigin && ['SAJED', 'EGPSD', 'ROCND', 'DJJIB'].includes(lastOrigin)) {
    return OUTBOUND_RED_SEA_POINT;
  }
  return OUTBOUND_EAST_GULF_POINT;
}

function buildSeaLaneCoordinates(
  voyage: Voyage | undefined,
  terminal: Terminal | undefined,
  berth: Berth | undefined
): [number, number][] {
  if (!voyage) return [];

  const codes = [
    voyage.originPortCode,
    ...voyage.previousPorts,
    voyage.destinationPortCode,
  ]
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);

  const uniqueCodes: string[] = [];
  for (const c of codes) {
    if (!uniqueCodes.includes(c)) uniqueCodes.push(c);
  }

  const coords: [number, number][] = [];
  for (let i = 0; i < uniqueCodes.length; i++) {
    const code = uniqueCodes[i];
    const prev = i > 0 ? uniqueCodes[i - 1] : null;
    const meta = PORT_COORDINATES[code];
    if (!meta) continue;

    if (prev === 'AEJEA' && code === 'OMSLL') {
      coords.push([26.45, 56.55], [22.55, 59.95]);
    } else if (
      prev &&
      ['AEJEA', 'AEFJR', 'OMSOH', 'OMSLL', 'YEMUK', 'LKCMB', 'SGSIN'].includes(prev) &&
      code === 'YEADE'
    ) {
      if (prev === 'AEJEA' || prev === 'AEFJR' || prev === 'OMSOH') {
        coords.push([26.45, 56.55], [22.55, 59.95], [16.5, 54.2]);
      }
      coords.push(
        [14.2, 49.4],
        [GULF_EAST_DEEP_POINT.lat, GULF_EAST_DEEP_POINT.lng],
        [OUTBOUND_EAST_GULF_POINT.lat, OUTBOUND_EAST_GULF_POINT.lng]
      );
    } else if (prev && ['OMSLL', 'YEMUK', 'AEFJR'].includes(prev) && code === 'DJJIB') {
      coords.push([14.2, 49.4], [12.25, 45.1], [11.95, 43.95]);
    } else if (
      prev &&
      ['SAJED', 'EGPSD', 'ROCND', 'DJJIB'].includes(prev) &&
      code === 'YEADE'
    ) {
      if (prev === 'ROCND') {
        coords.push([36.2, 26.8]);
      }
      if (prev === 'EGPSD' || prev === 'ROCND') {
        coords.push([27.5, 34.4]);
      }
      coords.push(
        toLeafletLatLng(BAB_EL_MANDAB_WAYPOINT),
        toLeafletLatLng(GULF_WEST_TRANSIT_POINT),
        toLeafletLatLng(OUTBOUND_RED_SEA_POINT)
      );
    }

    if (code === 'YEADE') {
      const target = validateAndSnapSeaCoordinate(
        berth?.coordinates ?? terminal?.coordinates ?? meta.coords
      );
      const inner = buildTerminalChannelSegments(terminal?.code, target);
      coords.push(
        toLeafletLatLng(ADEN_FAIRWAY_GATE),
        toLeafletLatLng(ADEN_OUTER_ANCHORAGE),
        ...inner.map(toLeafletLatLng)
      );
    } else {
      coords.push(toLeafletLatLng(meta.coords));
    }
  }

  return coords;
}

export function buildVesselSimulationTracks(input: {
  vessels: Vessel[];
  voyages: Voyage[];
  portCalls: PortCall[];
  terminals: Terminal[];
  berths: Berth[];
  isPublicSafe: boolean;
}): VesselTrackModel[] {
  const { vessels, voyages, portCalls, terminals, berths, isPublicSafe } = input;

  const visibleVessels = isPublicSafe
    ? vessels.filter((v) => v.isPublicSchedule !== false)
    : vessels;

  const visibleVoyages = isPublicSafe
    ? voyages.filter((v) => v.isPublicSchedule !== false)
    : voyages;

  const visiblePortCalls = isPublicSafe
    ? portCalls.filter((pc) => pc.isPublicSchedule !== false)
    : portCalls;

  return visibleVessels.map((vessel) => {
    const voyage =
      visibleVoyages.find((vy) => vy.vesselId === vessel.id && vy.status === 'active') ??
      visibleVoyages.find((vy) => vy.vesselId === vessel.id);

    const portCall =
      visiblePortCalls.find(
        (pc) =>
          (voyage && pc.voyageId === voyage.id && pc.status !== 'cancelled') ||
          (pc.vesselId === vessel.id && pc.status !== 'cancelled')
      ) ?? visiblePortCalls.find((pc) => pc.vesselId === vessel.id);

    const terminal = terminals.find(
      (t) => t.id === portCall?.terminalId || t.code === portCall?.terminalCode
    );
    const berth = berths.find(
      (b) => b.id === portCall?.berthId || b.code === portCall?.berthCode
    );

    const terminalCode = terminal?.code ?? portCall?.terminalCode;
    const rawBerthPoint: GeoPoint =
      berth?.coordinates ??
      terminal?.coordinates ??
      (terminalCode && terminalCode in ADEN_TERMINAL_QUAY_COORDS
        ? ADEN_TERMINAL_QUAY_COORDS[terminalCode as keyof typeof ADEN_TERMINAL_QUAY_COORDS]
        : PORT_COORDINATES.YEADE.coords);

    const berthPoint = validateAndSnapSeaCoordinate(rawBerthPoint, [rawBerthPoint]);

    const startPoint = validateAndSnapSeaCoordinate(
      vessel.lastKnownPosition ?? berthPoint,
      [berthPoint, ADEN_OUTER_ANCHORAGE]
    );

    const seaLaneCoordinates = buildSeaLaneCoordinates(voyage, terminal, berth);
    const channelSegmentsToBerth = buildTerminalChannelSegments(terminalCode, berthPoint);
    const outboundChannelFromBerth = [...channelSegmentsToBerth].reverse();
    const nextPortCode = voyage?.nextPorts?.[0];
    const outboundSeaExit = resolveOutboundSeaPoint(nextPortCode);
    const inboundSeaEntry = resolveInboundApproachPoint(voyage);

    let inboundWaypoints: GeoPoint[];
    if (vessel.status === 'en_route' || vessel.status === 'approaching') {
      inboundWaypoints = [
        startPoint,
        ADEN_FAIRWAY_GATE,
        ADEN_OUTER_ANCHORAGE,
        ...channelSegmentsToBerth,
      ];
    } else if (vessel.status === 'anchorage') {
      inboundWaypoints = [startPoint, ...channelSegmentsToBerth];
    } else {
      inboundWaypoints = [
        inboundSeaEntry,
        ADEN_FAIRWAY_GATE,
        ADEN_OUTER_ANCHORAGE,
        ...channelSegmentsToBerth,
      ];
    }

    const outboundWaypoints: GeoPoint[] = [
      ...outboundChannelFromBerth,
      ADEN_OUTER_ANCHORAGE,
      ADEN_FAIRWAY_GATE,
      outboundSeaExit,
    ];

    // Validate every waypoint through the sea-only corridor clamp helper
    inboundWaypoints = inboundWaypoints.map((pt) =>
      validateAndSnapSeaCoordinate(pt, [berthPoint, ADEN_OUTER_ANCHORAGE])
    );
    const validatedOutboundWaypoints = outboundWaypoints.map((pt) =>
      validateAndSnapSeaCoordinate(pt, [berthPoint, ADEN_OUTER_ANCHORAGE])
    );

    let motionProfile: VesselTrackModel['motionProfile'] = 'stationary';
    let inboundStart = 0;
    let inboundEnd = 0;
    let dwellEnd = 1;
    let outboundEnd = 1;
    let cruiseSpeedKnots = vessel.speedKnots ?? 0;

    if (vessel.status === 'en_route' || vessel.status === 'approaching') {
      motionProfile = 'round_trip_inbound_first';
      inboundStart = 0;
      inboundEnd = 0.45;
      dwellEnd = 0.62;
      outboundEnd = 1.0;
      cruiseSpeedKnots = vessel.speedKnots && vessel.speedKnots > 2 ? vessel.speedKnots : 15.8;
    } else if (vessel.status === 'anchorage') {
      motionProfile = 'anchorage_round_trip';
      inboundStart = 0.14;
      inboundEnd = 0.56;
      dwellEnd = 0.76;
      outboundEnd = 1.0;
      cruiseSpeedKnots = 9.5;
    } else if (vessel.status === 'berthed' || vessel.status === 'cargo_ops') {
      motionProfile = 'berth_then_outbound';
      inboundStart = 0;
      inboundEnd = 0;
      dwellEnd = 0.36;
      outboundEnd = 1.0;
      cruiseSpeedKnots = 13.8;
    } else if (vessel.status === 'departing') {
      motionProfile = 'berth_then_outbound';
      inboundStart = 0;
      inboundEnd = 0;
      dwellEnd = 0;
      outboundEnd = 1.0;
      cruiseSpeedKnots = vessel.speedKnots && vessel.speedKnots > 2 ? vessel.speedKnots : 13.2;
    }

    const simulationWaypoints =
      motionProfile === 'berth_then_outbound'
        ? validatedOutboundWaypoints
        : inboundWaypoints;

    const destCode = voyage?.destinationPortCode ?? 'YEADE';
    const terminalLabel = terminalCode ?? 'YEADE';
    const destinationLabelEn = terminalCode
      ? `Aden · ${terminalLabel}${berth?.code ? ` (${berth.code})` : ''}`
      : PORT_COORDINATES[destCode]?.nameEn ?? 'Port of Aden';
    const destinationLabelAr = terminalCode
      ? `عدن · ${terminalLabel}${berth?.code ? ` (${berth.code})` : ''}`
      : PORT_COORDINATES[destCode]?.nameAr ?? 'ميناء عدن';

    const cargoSummaryMt =
      !isPublicSafe && portCall
        ? (portCall.cargoToDischargeMt || 0) + (portCall.cargoToLoadMt || 0)
        : undefined;
    const containersCount =
      !isPublicSafe && portCall
        ? (portCall.containersToDischarge || 0) + (portCall.containersToLoad || 0)
        : undefined;

    return {
      vesselId: vessel.id,
      vesselName: vessel.name,
      vesselNameAr: vessel.nameAr,
      imoNumber: vessel.imoNumber,
      vesselType: vessel.type,
      baseStatus: vessel.status,
      voyageId: voyage?.id,
      voyageNumber: voyage?.voyageNumber ?? portCall?.voyageNumber,
      portCallId: portCall?.id,
      callReference: isPublicSafe ? undefined : portCall?.callReference,
      terminalId: terminal?.id ?? portCall?.terminalId,
      terminalCode,
      berthCode: isPublicSafe ? undefined : berth?.code ?? portCall?.berthCode,
      originPortCode: voyage?.originPortCode,
      destinationPortCode: destCode,
      destinationLabelEn,
      destinationLabelAr,
      nextPortCode,
      eta: portCall?.eta ?? voyage?.eta,
      etd: portCall?.etd ?? voyage?.etd,
      seaLaneCoordinates,
      inboundWaypoints,
      outboundWaypoints: validatedOutboundWaypoints,
      simulationWaypoints,
      berthPoint,
      initialHeadingDegrees: vessel.headingDegrees ?? 0,
      berthHeadingDegrees: vessel.headingDegrees ?? 80,
      cruiseSpeedKnots,
      inboundStart,
      inboundEnd,
      dwellEnd,
      outboundEnd,
      motionProfile,
      agentNameEn: isPublicSafe ? undefined : portCall?.agentNameEn,
      agentNameAr: isPublicSafe ? undefined : portCall?.agentNameAr,
      cargoSummaryMt,
      containersCount,
      isPublicSafe,
    };
  });
}

export function evaluateTrackAtTimeline(
  track: VesselTrackModel,
  rawTimelineProgress: number
): SimulatedVesselFrame {
  const t = clampProgress(rawTimelineProgress);

  let visualCategory = mapOperationalStatusToCategory(track.baseStatus);
  let voyageLegStatus: VoyageLegStatus = 'alongside_berth';
  let legProgress = 0;
  let speedKnots = 0;
  let destinationLabelEn = track.destinationLabelEn;
  let destinationLabelAr = track.destinationLabelAr;
  let destinationPortCode = track.destinationPortCode;
  let position: GeoPoint = track.berthPoint;
  let headingDegrees = track.initialHeadingDegrees;

  if (track.motionProfile === 'stationary') {
    voyageLegStatus =
      track.baseStatus === 'departed' ? 'outbound_departing' : 'alongside_berth';
    position =
      track.baseStatus === 'departed'
        ? track.outboundWaypoints[track.outboundWaypoints.length - 1] ?? track.berthPoint
        : track.berthPoint;
    speedKnots = track.baseStatus === 'departed' ? 14.5 : 0;
    headingDegrees = track.initialHeadingDegrees;
  } else if (track.motionProfile === 'round_trip_inbound_first') {
    if (t < track.inboundEnd) {
      voyageLegStatus = 'inbound_to_berth';
      visualCategory = 'in_transit';
      legProgress = clampProgress(
        (t - track.inboundStart) / Math.max(0.01, track.inboundEnd - track.inboundStart)
      );
      const res = interpolateTrackPosition(
        track.inboundWaypoints,
        legProgress,
        track.initialHeadingDegrees
      );
      position = res.position;
      headingDegrees = legProgress === 0 ? track.initialHeadingDegrees : res.headingDegrees;
      speedKnots =
        Math.round(track.cruiseSpeedKnots * (1 - legProgress * 0.62) * 10) / 10;
    } else if (t <= track.dwellEnd) {
      voyageLegStatus = 'alongside_berth';
      visualCategory = 'berthed';
      legProgress = 1;
      position = track.berthPoint;
      speedKnots = 0;
      const lastIn =
        track.inboundWaypoints.length >= 2
          ? computeBearingDegrees(
              track.inboundWaypoints[track.inboundWaypoints.length - 2],
              track.inboundWaypoints[track.inboundWaypoints.length - 1]
            )
          : track.berthHeadingDegrees;
      headingDegrees = lastIn;
    } else {
      voyageLegStatus = 'outbound_departing';
      legProgress = clampProgress(
        (t - track.dwellEnd) / Math.max(0.01, track.outboundEnd - track.dwellEnd)
      );
      const res = interpolateTrackPosition(
        track.outboundWaypoints,
        legProgress,
        (track.berthHeadingDegrees + 180) % 360
      );
      position = res.position;
      headingDegrees = res.headingDegrees;
      speedKnots = Math.round((5.4 + legProgress * 9.8) * 10) / 10;
      visualCategory = legProgress > 0.96 ? 'departed' : 'in_transit';

      if (track.nextPortCode) {
        const nextMeta = PORT_COORDINATES[track.nextPortCode];
        destinationPortCode = track.nextPortCode;
        destinationLabelEn = nextMeta
          ? `${nextMeta.nameEn} (${track.nextPortCode})`
          : track.nextPortCode;
        destinationLabelAr = nextMeta
          ? `${nextMeta.nameAr} (${track.nextPortCode})`
          : track.nextPortCode;
      }
    }
  } else if (track.motionProfile === 'anchorage_round_trip') {
    if (t < track.inboundStart) {
      voyageLegStatus = 'inbound_to_berth';
      visualCategory = 'anchored';
      legProgress = 0;
      position = track.inboundWaypoints[0] ?? ADEN_OUTER_ANCHORAGE;
      headingDegrees = track.initialHeadingDegrees;
      speedKnots = 0.4;
    } else if (t < track.inboundEnd) {
      voyageLegStatus = 'inbound_to_berth';
      visualCategory = 'in_transit';
      legProgress = clampProgress(
        (t - track.inboundStart) / Math.max(0.01, track.inboundEnd - track.inboundStart)
      );
      const res = interpolateTrackPosition(
        track.inboundWaypoints,
        legProgress,
        track.initialHeadingDegrees
      );
      position = res.position;
      headingDegrees = res.headingDegrees;
      speedKnots =
        Math.round((4.8 + Math.sin(legProgress * Math.PI) * 4.5) * 10) / 10;
    } else if (t <= track.dwellEnd) {
      voyageLegStatus = 'alongside_berth';
      visualCategory = 'berthed';
      legProgress = 1;
      position = track.berthPoint;
      speedKnots = 0;
      headingDegrees =
        track.inboundWaypoints.length >= 2
          ? computeBearingDegrees(
              track.inboundWaypoints[track.inboundWaypoints.length - 2],
              track.inboundWaypoints[track.inboundWaypoints.length - 1]
            )
          : track.berthHeadingDegrees;
    } else {
      voyageLegStatus = 'outbound_departing';
      legProgress = clampProgress(
        (t - track.dwellEnd) / Math.max(0.01, track.outboundEnd - track.dwellEnd)
      );
      const res = interpolateTrackPosition(
        track.outboundWaypoints,
        legProgress,
        (track.berthHeadingDegrees + 180) % 360
      );
      position = res.position;
      headingDegrees = res.headingDegrees;
      speedKnots = Math.round((5.8 + legProgress * 8.6) * 10) / 10;
      visualCategory = legProgress > 0.96 ? 'departed' : 'in_transit';

      if (track.nextPortCode) {
        const nextMeta = PORT_COORDINATES[track.nextPortCode];
        destinationPortCode = track.nextPortCode;
        destinationLabelEn = nextMeta
          ? `${nextMeta.nameEn} (${track.nextPortCode})`
          : track.nextPortCode;
        destinationLabelAr = nextMeta
          ? `${nextMeta.nameAr} (${track.nextPortCode})`
          : track.nextPortCode;
      }
    }
  } else if (track.motionProfile === 'berth_then_outbound') {
    if (t <= track.dwellEnd && track.dwellEnd > 0) {
      voyageLegStatus = 'alongside_berth';
      visualCategory = 'berthed';
      legProgress = 0;
      position = track.berthPoint;
      speedKnots = 0;
      headingDegrees = track.berthHeadingDegrees;
    } else {
      voyageLegStatus = 'outbound_departing';
      legProgress = clampProgress(
        (t - track.dwellEnd) / Math.max(0.01, track.outboundEnd - track.dwellEnd)
      );
      const res = interpolateTrackPosition(
        track.outboundWaypoints,
        legProgress,
        (track.berthHeadingDegrees + 180) % 360
      );
      position = res.position;
      headingDegrees = res.headingDegrees;
      speedKnots = Math.round((5.2 + legProgress * 9.6) * 10) / 10;
      visualCategory = legProgress > 0.96 ? 'departed' : 'in_transit';

      if (track.nextPortCode) {
        const nextMeta = PORT_COORDINATES[track.nextPortCode];
        destinationPortCode = track.nextPortCode;
        destinationLabelEn = nextMeta
          ? `${nextMeta.nameEn} (${track.nextPortCode})`
          : track.nextPortCode;
        destinationLabelAr = nextMeta
          ? `${nextMeta.nameAr} (${track.nextPortCode})`
          : track.nextPortCode;
      }
    }
  }

  // Final safety clamp ensuring zero emitted positions sit on land
  const safePosition = validateAndSnapSeaCoordinate(position, [
    track.berthPoint,
    ADEN_OUTER_ANCHORAGE,
  ]);

  const statusMeta = getVisualStatusMeta(visualCategory);
  const legMeta = getVoyageLegMeta(voyageLegStatus);

  return {
    vesselId: track.vesselId,
    vesselName: track.vesselName,
    vesselNameAr: track.vesselNameAr,
    imoNumber: track.imoNumber,
    vesselType: track.vesselType,
    position: safePosition,
    headingDegrees,
    speedKnots,
    visualCategory,
    statusLabelEn: statusMeta.labelEn,
    statusLabelAr: statusMeta.labelAr,
    voyageLegStatus,
    voyageLegLabelEn: legMeta.labelEn,
    voyageLegLabelAr: legMeta.labelAr,
    colorHex: statusMeta.colorHex,
    destinationLabelEn,
    destinationLabelAr,
    voyageNumber: track.voyageNumber,
    terminalCode: track.terminalCode,
    berthCode: track.isPublicSafe ? undefined : track.berthCode,
    originPortCode: track.originPortCode,
    destinationPortCode,
    eta: track.eta,
    agentNameEn: track.isPublicSafe ? undefined : track.agentNameEn,
    agentNameAr: track.isPublicSafe ? undefined : track.agentNameAr,
    cargoSummaryMt: track.isPublicSafe ? undefined : track.cargoSummaryMt,
    containersCount: track.isPublicSafe ? undefined : track.containersCount,
    isPublicSafe: track.isPublicSafe,
    progressAlongLeg: legProgress,
  };
}

export function formatSimulationClockOffset(timelineProgress: number): string {
  const clamped = clampProgress(timelineProgress);
  const totalMinutes = Math.round(clamped * 12 * 60); // 12-hour operational horizon
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `T+${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
}
