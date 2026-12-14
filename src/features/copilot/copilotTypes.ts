import type {
  CargoCategory,
  ContainerIsoType,
  VesselOperationalStatus,
  VesselType,
} from '../../types/database';

export type CopilotIntent =
  | 'fleet_status'
  | 'berth_availability'
  | 'vessel_lookup'
  | 'cargo_tracking'
  | 'container_cargo_lookup'
  | 'cargo_category_lookup'
  | 'freight_estimate'
  | 'clearance_status'
  | 'traders_directory'
  | 'analytics_reports'
  | 'admin_audit'
  | 'help_overview'
  | 'permission_denied'
  | 'general';

export type InlandDestinationId = 'aden_local' | 'taiz' | 'sanaa' | 'mukalla';

export interface FreightEstimatorInput {
  containerSize: '20ft' | '40ft';
  isoType?: ContainerIsoType;
  weightMt: number;
  cargoCategory: CargoCategory;
  isReefer?: boolean;
  isHazmat?: boolean;
  destinationId?: InlandDestinationId;
  originTerminalCode?: string;
}

export interface FreightCostBreakdown {
  destinationId: InlandDestinationId;
  destinationEn: string;
  destinationAr: string;
  corridorEn: string;
  corridorAr: string;
  distanceKm: number;
  transitHoursRange: string;
  originTerminalCode: string;
  containerSize: '20ft' | '40ft';
  isoType: ContainerIsoType;
  weightMt: number;
  cargoCategory: CargoCategory;
  inlandHaulageUsd: number;
  terminalHandlingUsd: number;
  customsClearanceEstimateUsd: number;
  reeferSurchargeUsd: number;
  hazmatEscortUsd: number;
  heavyAxleSurchargeUsd: number;
  totalEstimatedUsd: number;
}

export interface VesselQuickSummary {
  id: string;
  name: string;
  nameAr?: string;
  imoNumber: string;
  type: VesselType;
  typeLabelEn: string;
  typeLabelAr: string;
  flagCountryCode: string;
  flagCountryEn: string;
  flagCountryAr: string;
  status: VesselOperationalStatus;
  statusLabelEn: string;
  statusLabelAr: string;
  originPortCode?: string;
  originPortEn?: string;
  originPortAr?: string;
  terminalCode?: string;
  berthCode?: string;
  eta?: string;
  etd?: string;
  lengthOverallMeters: number;
  maxDraftMeters: number;
  containersToDischarge: number;
  cargoToDischargeMt: number;
  needsBerthAssignment: boolean;
}

export interface VesselBreakdownSummary {
  totalInPort: number;
  totalTracked: number;
  byType: Array<{
    type: VesselType;
    labelEn: string;
    labelAr: string;
    count: number;
  }>;
  originPorts: Array<{
    code: string;
    nameEn: string;
    nameAr: string;
    count: number;
  }>;
  flagStates: Array<{
    code: string;
    nameEn: string;
    nameAr: string;
    count: number;
  }>;
  statusBreakdown: {
    berthed: number;
    cargoOps: number;
    anchorage: number;
    approaching: number;
    enRoute: number;
    departing: number;
  };
  availableBerths: Array<{
    id: string;
    code: string;
    terminalCode: string;
    maxLoaMeters: number;
    maxDraftMeters: number;
    allowedVesselTypes: VesselType[];
  }>;
  vessels: VesselQuickSummary[];
}

export interface ContainerCargoSummary {
  id: string;
  containerNumber?: string;
  isoType?: ContainerIsoType;
  billOfLadingNumber: string;
  shipmentId?: string;
  shipmentRef?: string;
  vesselId?: string;
  vesselName?: string;
  terminalCode?: string;
  berthCode?: string;
  locationLabelEn: string;
  locationLabelAr: string;
  stowageOrYardCoords?: string;
  grossWeightMt: number;
  containerSize: '20ft' | '40ft';
  isReefer: boolean;
  isHazmat: boolean;
  cargoCategory: CargoCategory;
  cargoDescriptionEn: string;
  cargoDescriptionAr: string;
  clearanceStageEn: string;
  clearanceStageAr: string;
  clearanceStatusKey: string;
  traderNameEn: string;
  traderNameAr: string;
  isTraderMasked: boolean;
  dwellDays?: number;
  /** Strictly omitted when RBAC / Public Portal masks financial totals. */
  financialSummary?: {
    declaredValueUsd: number;
    assessedDutiesUsd?: number;
    portChargesUsd?: number;
    demurrageUsd?: number;
    totalPayableUsd?: number;
    isPaid?: boolean;
  };
  /** Strictly omitted when RBAC / Public Portal masks internal notes. */
  internalHoldReasonEn?: string;
  internalHoldReasonAr?: string;
  proactiveGuidanceEn: string;
  proactiveGuidanceAr: string;
}

export type CopilotActionKind =
  | 'assign_berth'
  | 'locate_map'
  | 'open_3d_visualizer'
  | 'request_transport_quote'
  | 'proceed_clearance'
  | 'issue_delivery_order'
  | 'open_vessel_profile'
  | 'open_voyages'
  | 'open_terminals'
  | 'open_warehouses'
  | 'open_shipments'
  | 'open_manifests'
  | 'open_containers'
  | 'open_traders'
  | 'open_shipping_companies'
  | 'open_agents'
  | 'open_analytics'
  | 'open_reports'
  | 'open_admin_audit'
  | 'navigate'
  | 'run_prompt';

export interface CopilotActionTrigger {
  id: string;
  kind: CopilotActionKind;
  labelEn: string;
  labelAr: string;
  descriptionEn: string;
  descriptionAr: string;
  emphasis: 'primary' | 'secondary';
  route?: string;
  vesselId?: string;
  containerNumber?: string;
  billOfLadingNumber?: string;
  shipmentId?: string;
  promptText?: string;
  freightDefaults?: {
    referenceCode: string;
    containerSize: '20ft' | '40ft';
    isoType: ContainerIsoType;
    weightMt: number;
    cargoCategory: CargoCategory;
    isReefer: boolean;
    isHazmat: boolean;
    originTerminalCode: string;
    destinationId?: InlandDestinationId;
  };
}

export interface CopilotRecommendedAction {
  id: string;
  label: string;
  kind: CopilotActionKind;
  emphasis?: 'primary' | 'secondary';
  route?: string;
  vesselId?: string;
  promptText?: string;
  freightDefaults?: CopilotActionTrigger['freightDefaults'];
}

export interface CopilotStructuredBrief {
  sectionTitles?: {
    primaryHeading: string;
    insightHeading: string;
    actionsHeading?: string;
  };
  dataBrief: string;
  operationalAndCostInsight: string;
  recommendedNextActions: CopilotRecommendedAction[];
}

export interface CopilotConversationContext {
  lastVesselId?: string;
  lastContainerNumber?: string;
  lastBillOfLading?: string;
  lastCargoCategory?: CargoCategory;
  lastContainerSize?: '20ft' | '40ft';
  lastWeightMt?: number;
  lastIsReefer?: boolean;
  lastIsHazmat?: boolean;
  lastOriginTerminalCode?: string;
}

export interface CopilotGroundedResult {
  intent: CopilotIntent;
  isPublicSafe: boolean;
  roleLabelEn: string;
  roleLabelAr: string;
  /** Built-in bilingual 3-part narrative generated locally with zero external API key required. */
  structured: CopilotStructuredBrief;
  /** Context extracted from this turn to resolve follow-up questions cleanly. */
  nextContext: CopilotConversationContext;
  fleetSummary?: VesselBreakdownSummary;
  cargoMatches: ContainerCargoSummary[];
  freightEstimates: FreightCostBreakdown[];
  actions: CopilotActionTrigger[];
  /** Strictly RBAC-redacted JSON payload representing the verified query results. */
  aiContextPayload: Record<string, unknown>;
  /** Populated when intent === 'permission_denied' with a bilingual RBAC refusal explanation. */
  permissionDeniedReason?: {
    en: string;
    ar: string;
  };
}

export interface CopilotChatMessage {
  id: string;
  role: 'user' | 'assistant';
  timestamp: string;
  text: string;
  intent?: CopilotIntent;
  isPublicSafe?: boolean;
  structured?: CopilotStructuredBrief;
  aiError?: string;
  fleetSummary?: VesselBreakdownSummary;
  cargoMatches?: ContainerCargoSummary[];
  freightEstimates?: FreightCostBreakdown[];
  actions?: CopilotActionTrigger[];
}
