/**
 * ADEN PORT INTELLIGENCE — Core Domain & Database Schema Types
 *
 * Target backend model: Firebase Cloud Firestore (top-level collections).
 * Note: All runtime records in this platform are fictional simulation data;
 * this schema never claims a live Port of Aden AIS or authority connection.
 */

// ============================================================================
// 1. Common Primitives & Bilingual Helpers
// ============================================================================

export type Locale = 'en' | 'ar';
export type Direction = 'ltr' | 'rtl';
export type ISODateString = string;

export interface BilingualText {
  en: string;
  ar: string;
}

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface BaseEntity {
  id: string;
  createdAt: ISODateString;
  updatedAt: ISODateString;
  createdBy?: string;
  updatedBy?: string;
  /** Always true for fictional demonstration records. */
  isSimulated: boolean;
}

export type CurrencyCode = 'USD' | 'YER';

export type PortEntityType =
  | 'vessel'
  | 'voyage'
  | 'port_call'
  | 'terminal'
  | 'berth'
  | 'warehouse'
  | 'manifest'
  | 'shipment'
  | 'cargo_item'
  | 'container'
  | 'organization'
  | 'document'
  | 'clearance_workflow'
  | 'user';

// ============================================================================
// 2. RBAC — 9 Roles, Modules & User Profiles
// ============================================================================

export enum UserRole {
  SUPER_ADMIN = 'super_admin',
  PORT_ADMIN = 'port_admin',
  VESSEL_OPS = 'vessel_ops',
  CARGO_OPS = 'cargo_ops',
  DOCUMENTATION_OFFICER = 'documentation_officer',
  CLEARANCE_OFFICER = 'clearance_officer',
  FINANCE_OFFICER = 'finance_officer',
  TRADER_IMPORTER = 'trader_importer',
  PUBLIC_VISITOR = 'public_visitor',
}

export type ModuleKey =
  | 'vessels'
  | 'cargo'
  | 'traders'
  | 'infrastructure'
  | 'tracking'
  | 'documents'
  | 'clearance'
  | 'finance'
  | 'admin'
  | 'public_portal';

export type PermissionAction =
  | 'read'
  | 'read_own'
  | 'read_public'
  | 'create'
  | 'update'
  | 'delete'
  | 'verify'
  | 'approve'
  | 'export';

export interface RoleDefinition {
  role: UserRole;
  labelEn: string;
  labelAr: string;
  descriptionEn: string;
  descriptionAr: string;
  scopeSummaryEn: string;
  scopeSummaryAr: string;
  isInternalStaff: boolean;
  permissions: Partial<Record<ModuleKey, PermissionAction[]>>;
}

export interface UserProfile extends BaseEntity {
  uid: string;
  email: string;
  fullNameEn: string;
  fullNameAr: string;
  role: UserRole;
  organizationId?: string;
  departmentEn?: string;
  departmentAr?: string;
  phone?: string;
  preferredLocale: Locale;
  isActive: boolean;
  lastLoginAt?: ISODateString;
}

// ============================================================================
// 3. Organizations / Traders
// ============================================================================

export type OrganizationType =
  | 'importer'
  | 'exporter'
  | 'shipping_agent'
  | 'carrier'
  | 'customs_broker'
  | 'freight_forwarder'
  | 'terminal_operator'
  | 'government_agency';

export type OrganizationStatus = 'active' | 'pending_verification' | 'suspended';

export interface Organization extends BaseEntity {
  registrationNumber: string;
  taxId?: string;
  nameEn: string;
  nameAr: string;
  type: OrganizationType;
  status: OrganizationStatus;
  countryCode: string;
  cityEn: string;
  cityAr: string;
  addressEn: string;
  addressAr: string;
  primaryContactName: string;
  primaryContactEmail: string;
  primaryContactPhone: string;
  creditLimitUsd?: number;
  outstandingBalanceUsd?: number;
  licenseExpiryDate?: ISODateString;
  activeShipmentsCount: number;
}

// ============================================================================
// 4. Infrastructure (Terminals, Berths, Warehouses)
// ============================================================================

export type TerminalType =
  | 'container'
  | 'general_cargo'
  | 'bulk'
  | 'oil_tanker'
  | 'roro'
  | 'multipurpose';

export type OperationalStatus = 'operational' | 'congested' | 'maintenance' | 'offline';

export interface Terminal extends BaseEntity {
  code: string;
  nameEn: string;
  nameAr: string;
  type: TerminalType;
  status: OperationalStatus;
  operatorOrgId?: string;
  totalBerths: number;
  quayLengthMeters: number;
  maxDraftMeters: number;
  annualCapacityTeu?: number;
  annualCapacityMt?: number;
  currentUtilizationPercent: number;
  coordinates: GeoPoint;
  descriptionEn: string;
  descriptionAr: string;
  isPublicSchedule?: boolean;
}

export type BerthStatus = 'available' | 'occupied' | 'reserved' | 'maintenance';

export interface Berth extends BaseEntity {
  terminalId: string;
  terminalCode: string;
  code: string;
  nameEn: string;
  nameAr: string;
  status: BerthStatus;
  lengthMeters: number;
  maxDraftMeters: number;
  maxLoaMeters: number;
  gantryCranesCount: number;
  reeferPlugsCount: number;
  allowedVesselTypes: VesselType[];
  currentPortCallId?: string;
  currentVesselName?: string;
  coordinates: GeoPoint;
  nextAvailableAt?: ISODateString;
  isPublicSchedule?: boolean;
}

export type WarehouseType =
  | 'covered_shed'
  | 'open_yard'
  | 'container_yard'
  | 'cold_storage'
  | 'bonded_warehouse'
  | 'hazmat_zone'
  | 'grain_silo';

export interface Warehouse extends BaseEntity {
  terminalId: string;
  terminalCode: string;
  code: string;
  nameEn: string;
  nameAr: string;
  type: WarehouseType;
  status: OperationalStatus;
  areaSqm: number;
  totalCapacity: number;
  usedCapacity: number;
  capacityUnit: 'TEU' | 'MT' | 'PALLETS' | 'SQM';
  temperatureRangeC?: {
    min: number;
    max: number;
  };
  isCustomsBonded: boolean;
  coordinates?: GeoPoint;
}

export interface WarehouseMovement {
  id: string;
  warehouseId: string;
  warehouseCode: string;
  direction: 'inbound' | 'outbound' | 'transfer';
  quantity: number;
  unit: Warehouse['capacityUnit'];
  referenceNumber: string;
  cargoSummaryEn: string;
  cargoSummaryAr: string;
  operatorName: string;
  timestamp: ISODateString;
}

// ============================================================================
// 5. Vessels, Voyages & Port Calls
// ============================================================================

export type VesselType =
  | 'container'
  | 'bulk_carrier'
  | 'general_cargo'
  | 'oil_tanker'
  | 'roro'
  | 'lpg_carrier'
  | 'passenger_ferry'
  | 'tug_pilot';

export type VesselOperationalStatus =
  | 'en_route'
  | 'anchorage'
  | 'approaching'
  | 'berthed'
  | 'cargo_ops'
  | 'departing'
  | 'departed'
  | 'detained';

export interface Vessel extends BaseEntity {
  imoNumber: string;
  mmsi: string;
  callSign: string;
  name: string;
  nameAr?: string;
  type: VesselType;
  flagCountryCode: string;
  flagCountryEn: string;
  flagCountryAr: string;
  operatorOrgId?: string;
  carrierName: string;
  grossTonnage: number;
  deadweightTonnage: number;
  teuCapacity?: number;
  lengthOverallMeters: number;
  beamMeters: number;
  maxDraftMeters: number;
  yearBuilt: number;
  status: VesselOperationalStatus;
  lastKnownPosition?: GeoPoint;
  headingDegrees?: number;
  speedKnots?: number;
  isPublicSchedule?: boolean;
}

export type VoyageStatus = 'planned' | 'active' | 'completed' | 'cancelled';

export interface Voyage extends BaseEntity {
  voyageNumber: string;
  vesselId: string;
  vesselName: string;
  imoNumber: string;
  serviceLine: string;
  originPortCode: string;
  originPortNameEn: string;
  originPortNameAr: string;
  destinationPortCode: string;
  destinationPortNameEn: string;
  destinationPortNameAr: string;
  previousPorts: string[];
  nextPorts: string[];
  departureDate?: ISODateString;
  scheduledArrivalDate: ISODateString;
  eta?: ISODateString;
  etd?: ISODateString;
  ata?: ISODateString;
  atd?: ISODateString;
  status: VoyageStatus;
  isPublicSchedule?: boolean;
}

export type PortCallStatus =
  | 'scheduled'
  | 'confirmed'
  | 'approaching'
  | 'arrived'
  | 'anchored'
  | 'piloting_in'
  | 'berthed'
  | 'working_cargo'
  | 'completed'
  | 'ready_to_sail'
  | 'departed'
  | 'cancelled';

export interface PilotageLogEntry {
  id: string;
  timestamp: ISODateString;
  eventType:
    | 'pilot_ordered'
    | 'pilot_boarded'
    | 'tugs_fast'
    | 'first_line'
    | 'all_fast'
    | 'ops_started'
    | 'ops_completed'
    | 'pilot_off'
    | 'sailed';
  pilotName: string;
  tugBoats: string;
  draftObservedMeters?: number;
  windKnots?: number;
  notesEn: string;
  notesAr: string;
}

export interface PortCall extends BaseEntity {
  callReference: string;
  voyageId: string;
  voyageNumber: string;
  vesselId: string;
  vesselName: string;
  vesselType: VesselType;
  imoNumber: string;
  terminalId: string;
  terminalCode: string;
  berthId?: string;
  berthCode?: string;
  agentOrgId: string;
  agentNameEn: string;
  agentNameAr: string;
  status: PortCallStatus;
  eta: ISODateString;
  etd: ISODateString;
  ata?: ISODateString;
  atb?: ISODateString;
  atd?: ISODateString;
  arrivalDraftMeters: number;
  departureDraftMeters?: number;
  pilotRequired: boolean;
  tugsAssigned: number;
  purpose: 'discharge' | 'load' | 'discharge_and_load' | 'bunkering' | 'repair' | 'transit';
  cargoToDischargeMt: number;
  cargoToLoadMt: number;
  containersToDischarge: number;
  containersToLoad: number;
  notes?: string;
  pilotageLogs?: PilotageLogEntry[];
  isPublicSchedule?: boolean;
}

// ============================================================================
// 6. Cargo Domain (Manifests, Shipments, CargoItems, Containers)
// ============================================================================

export type ManifestDirection = 'import' | 'export' | 'transshipment';

export type ManifestStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'verified'
  | 'discrepancy'
  | 'cleared'
  | 'archived';

export interface Manifest extends BaseEntity {
  manifestNumber: string;
  portCallId: string;
  voyageId: string;
  vesselId: string;
  vesselName: string;
  agentOrgId: string;
  direction: ManifestDirection;
  status: ManifestStatus;
  submittedAt?: ISODateString;
  verifiedAt?: ISODateString;
  verifiedByUserId?: string;
  totalShipments: number;
  totalContainers: number;
  totalPackages: number;
  totalGrossWeightMt: number;
  portOfLoadingCode: string;
  portOfDischargeCode: string;
  discrepancyNotes?: string;
}

export type ShipmentStatus =
  | 'expected'
  | 'in_transit'
  | 'manifested'
  | 'arrived'
  | 'discharged'
  | 'in_yard'
  | 'in_storage'
  | 'under_inspection'
  | 'pending_clearance'
  | 'on_hold'
  | 'customs_hold'
  | 'cleared'
  | 'released'
  | 'delivered';

export interface ShipmentTimelineStep {
  stepNumber: number;
  key: string;
  titleEn: string;
  titleAr: string;
  state: 'completed' | 'active' | 'hold' | 'pending';
  timestamp?: ISODateString;
  locationEn: string;
  locationAr: string;
  departmentEn: string;
  departmentAr: string;
  notesEn: string;
  notesAr: string;
}

export interface Shipment extends BaseEntity {
  shipmentRef?: string;
  billOfLadingNumber: string;
  manifestId: string;
  manifestNumber: string;
  portCallId: string;
  shipperOrgId?: string;
  shipperName: string;
  importerOrgId?: string;
  importerNameEn?: string;
  importerNameAr?: string;
  consigneeOrgId: string;
  consigneeNameEn: string;
  consigneeNameAr: string;
  notifyPartyName?: string;
  notifyPartyNameAr?: string;
  shippingAgentOrgId?: string;
  shippingAgentNameEn?: string;
  shippingAgentNameAr?: string;
  finalBuyerNameEn?: string;
  finalBuyerNameAr?: string;
  direction: ManifestDirection;
  incoterms?: 'FOB' | 'CIF' | 'CFR' | 'EXW' | 'DDP' | 'DAP';
  originPortCode: string;
  destinationPortCode: string;
  totalPackages: number;
  packageType: string;
  grossWeightMt: number;
  volumeCbm?: number;
  declaredValueUsd: number;
  currency: CurrencyCode;
  status: ShipmentStatus;
  hasHazmat: boolean;
  hasReefer: boolean;
  containerCount: number;
  clearanceWorkflowId?: string;
  estimatedDemurrageUsd?: number;
  trackingTimeline?: ShipmentTimelineStep[];
}

export type CargoCategory =
  | 'foodstuffs'
  | 'construction_materials'
  | 'machinery'
  | 'electronics'
  | 'pharmaceuticals'
  | 'vehicles'
  | 'textiles'
  | 'chemicals'
  | 'fuel_products'
  | 'general_merchandise'
  | 'humanitarian_aid';

export interface CargoItem extends BaseEntity {
  shipmentId: string;
  billOfLadingNumber: string;
  consigneeOrgId: string;
  containerId?: string;
  containerNumber?: string;
  warehouseId?: string;
  hsCode: string;
  descriptionEn: string;
  descriptionAr: string;
  category: CargoCategory;
  quantity: number;
  unit: 'CARTONS' | 'PALLETS' | 'BAGS' | 'DRUMS' | 'CRATES' | 'UNITS' | 'MT' | 'BARRELS';
  grossWeightKg: number;
  netWeightKg: number;
  volumeCbm?: number;
  declaredValueUsd: number;
  isDangerousGoods: boolean;
  dgUnNumber?: string;
  dgClass?: string;
  countryOfOriginCode: string;
}

export type ContainerIsoType = '20GP' | '40GP' | '40HC' | '20RF' | '40RF' | '20OT' | '40FR' | '20TK';

export type ContainerLoadStatus = 'full' | 'empty';

export type ContainerStatus =
  | 'in_transit'
  | 'on_vessel'
  | 'discharged'
  | 'in_yard'
  | 'inspection'
  | 'customs_hold'
  | 'cleared'
  | 'gate_out'
  | 'loaded_for_export'
  | 'returned_empty';

export interface Container extends BaseEntity {
  /** ISO 6346 format, e.g., MSCU4829104 */
  containerNumber: string;
  isoType: ContainerIsoType;
  loadStatus: ContainerLoadStatus;
  status: ContainerStatus;
  shipmentId?: string;
  manifestId?: string;
  billOfLadingNumber?: string;
  portCallId?: string;
  vesselName?: string;
  terminalId?: string;
  warehouseId?: string;
  yardLocation?: {
    block: string;
    bay: string;
    row: string;
    tier: number;
  };
  sealNumber?: string;
  tareWeightKg: number;
  grossWeightKg: number;
  vgmKg?: number;
  isReefer: boolean;
  setTemperatureC?: number;
  currentTemperatureC?: number;
  isHazmat: boolean;
  consigneeOrgId?: string;
  dischargedAt?: ISODateString;
  freeTimeExpiresAt?: ISODateString;
  releasedAt?: ISODateString;
  dwellDays: number;
}

// ============================================================================
// 7. Documents & Clearance Workflows
// ============================================================================

export type DocumentType =
  | 'bill_of_lading'
  | 'manifest_summary'
  | 'commercial_invoice'
  | 'packing_list'
  | 'certificate_of_origin'
  | 'customs_declaration'
  | 'health_certificate'
  | 'inspection_report'
  | 'dangerous_goods_declaration'
  | 'delivery_order'
  | 'payment_receipt'
  | 'port_clearance_certificate';

export type DocumentVerificationStatus =
  | 'draft'
  | 'uploaded'
  | 'under_review'
  | 'verified'
  | 'rejected'
  | 'expired';

export interface DocumentRecord extends BaseEntity {
  documentNumber: string;
  titleEn: string;
  titleAr: string;
  type: DocumentType;
  status: DocumentVerificationStatus;
  entityType: PortEntityType;
  entityId: string;
  entityReference: string;
  organizationId?: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storagePath?: string;
  version: number;
  uploadedByUserId: string;
  uploadedByName: string;
  reviewedByUserId?: string;
  reviewedAt?: ISODateString;
  expiryDate?: ISODateString;
  rejectionReason?: string;
  checksumSha256?: string;
}

export type ClearanceStepKey =
  | 'manifest_verified'
  | 'documents_complete'
  | 'risk_screening'
  | 'physical_inspection'
  | 'duty_assessment'
  | 'payment_confirmed'
  | 'customs_release'
  | 'gate_out_pass';

export type ClearanceStepStatus = 'pending' | 'in_progress' | 'approved' | 'rejected' | 'waived';

export interface ClearanceStep {
  key: ClearanceStepKey;
  labelEn: string;
  labelAr: string;
  status: ClearanceStepStatus;
  assignedRole: UserRole;
  actorUserId?: string;
  actorName?: string;
  completedAt?: ISODateString;
  notes?: string;
}

export type ClearanceWorkflowStatus =
  | 'initiated'
  | 'document_review'
  | 'inspection_required'
  | 'on_hold'
  | 'awaiting_payment'
  | 'approved'
  | 'released'
  | 'rejected';

export interface ClearanceWorkflow extends BaseEntity {
  referenceCode: string;
  shipmentId: string;
  billOfLadingNumber: string;
  manifestId: string;
  consigneeOrgId: string;
  consigneeNameEn: string;
  consigneeNameAr: string;
  assignedOfficerUserId?: string;
  status: ClearanceWorkflowStatus;
  priority: 'standard' | 'urgent' | 'humanitarian' | 'perishable';
  currentStepKey: ClearanceStepKey;
  steps: ClearanceStep[];
  assessedDutiesUsd: number;
  portChargesUsd: number;
  demurrageUsd: number;
  totalPayableUsd: number;
  isPaid: boolean;
  paidAt?: ISODateString;
  holdReasonEn?: string;
  holdReasonAr?: string;
  releasedAt?: ISODateString;
}

// ============================================================================
// 8. Audit Logs (Append-Only Governance Trail)
// ============================================================================

export type AuditAction =
  | 'create'
  | 'update'
  | 'delete'
  | 'status_change'
  | 'assign_berth'
  | 'verify_document'
  | 'reject_document'
  | 'approve_clearance'
  | 'place_hold'
  | 'release_hold'
  | 'confirm_payment'
  | 'role_change'
  | 'export_data'
  | 'login'
  | 'logout';

export type AuditSeverity = 'info' | 'warning' | 'critical';

export interface AuditLog {
  id: string;
  timestamp: ISODateString;
  actorUserId: string;
  actorName: string;
  actorRole: UserRole;
  action: AuditAction;
  severity: AuditSeverity;
  entityType: PortEntityType;
  entityId: string;
  entityReference: string;
  summaryEn: string;
  summaryAr: string;
  changes?: Record<string, { before: unknown; after: unknown }>;
  ipAddress?: string;
  isSimulated: boolean;
}

// ============================================================================
// 9. Firestore Collection Name Registry
// ============================================================================

export interface PublicTrackingRecord {
  id: string;
  trackingCode: string;
  kind: 'container' | 'bill_of_lading' | 'vessel_call';
  vesselName?: string;
  terminalCode?: string;
  milestoneStatusEn: string;
  milestoneStatusAr: string;
  eta?: ISODateString;
  publicTrackingApproved: boolean;
  updatedAt: ISODateString;
  isSimulated: boolean;
}

export interface SystemMeta {
  id: string;
  seededAt: ISODateString;
  seededBy: string;
  seedVersion: string;
  totalRecords: number;
}

export const FIRESTORE_COLLECTIONS = {
  users: 'users',
  organizations: 'organizations',
  terminals: 'terminals',
  berths: 'berths',
  warehouses: 'warehouses',
  vessels: 'vessels',
  voyages: 'voyages',
  portCalls: 'portCalls',
  manifests: 'manifests',
  shipments: 'shipments',
  cargoItems: 'cargoItems',
  containers: 'containers',
  documents: 'documents',
  clearanceWorkflows: 'clearanceWorkflows',
  publicTracking: 'publicTracking',
  auditLogs: 'auditLogs',
  systemMeta: 'systemMeta',
} as const;

export type FirestoreCollectionName =
  (typeof FIRESTORE_COLLECTIONS)[keyof typeof FIRESTORE_COLLECTIONS];

// ============================================================================
// 10. Canonical 9-Role Catalog Metadata
// ============================================================================

export const RBAC_ROLES: RoleDefinition[] = [
  {
    role: UserRole.SUPER_ADMIN,
    labelEn: 'Super Admin',
    labelAr: 'مدير النظام الأعلى',
    descriptionEn: 'Unrestricted governance over platform configuration, roles, and audit trails.',
    descriptionAr: 'صلاحيات كاملة لإدارة إعدادات المنصة والأدوار وسجلات التدقيق.',
    scopeSummaryEn: 'Full platform access',
    scopeSummaryAr: 'وصول كامل للمنصة',
    isInternalStaff: true,
    permissions: {
      vessels: ['read', 'create', 'update', 'delete', 'export'],
      cargo: ['read', 'create', 'update', 'delete', 'export'],
      traders: ['read', 'create', 'update', 'delete', 'export'],
      infrastructure: ['read', 'create', 'update', 'delete'],
      tracking: ['read'],
      documents: ['read', 'create', 'update', 'delete', 'verify', 'export'],
      clearance: ['read', 'create', 'update', 'approve', 'export'],
      finance: ['read', 'create', 'update', 'approve', 'export'],
      admin: ['read', 'create', 'update', 'delete', 'export'],
      public_portal: ['read_public'],
    },
  },
  {
    role: UserRole.PORT_ADMIN,
    labelEn: 'Port Admin',
    labelAr: 'مدير الميناء',
    descriptionEn: 'Executive supervision across terminals, vessel scheduling, cargo, and compliance.',
    descriptionAr: 'إشراف تنفيذي على المحطات وجدولة السفن والبضائع والامتثال.',
    scopeSummaryEn: 'Operations & oversight',
    scopeSummaryAr: 'العمليات والإشراف',
    isInternalStaff: true,
    permissions: {
      vessels: ['read', 'create', 'update', 'approve', 'export'],
      cargo: ['read', 'create', 'update', 'export'],
      traders: ['read', 'create', 'update', 'export'],
      infrastructure: ['read', 'create', 'update'],
      tracking: ['read'],
      documents: ['read', 'verify', 'export'],
      clearance: ['read', 'approve', 'export'],
      finance: ['read', 'export'],
      admin: ['read'],
      public_portal: ['read_public'],
    },
  },
  {
    role: UserRole.VESSEL_OPS,
    labelEn: 'Vessel Ops',
    labelAr: 'عمليات السفن',
    descriptionEn: 'Manages vessel calls, ETA/ETD windows, pilotage, berth allocation, and harbor traffic.',
    descriptionAr: 'إدارة رحلات السفن ومواعيد الوصول والمغادرة وتخصيص الأرصفة وحركة المرفأ.',
    scopeSummaryEn: 'Vessels, berths & tracking',
    scopeSummaryAr: 'السفن والأرصفة والتتبع',
    isInternalStaff: true,
    permissions: {
      vessels: ['read', 'create', 'update', 'export'],
      traders: ['read'],
      infrastructure: ['read', 'update'],
      tracking: ['read'],
      public_portal: ['read_public'],
    },
  },
  {
    role: UserRole.CARGO_OPS,
    labelEn: 'Cargo Ops',
    labelAr: 'عمليات البضائع',
    descriptionEn: 'Handles container yard stacking, discharge logs, and covered warehouse capacity.',
    descriptionAr: 'إدارة ساحات الحاويات وتفريغ البضائع وطاقة المستودعات دون صلاحية الفوترة أو التفتيش الجمركي.',
    scopeSummaryEn: 'Containers, yards & warehouses',
    scopeSummaryAr: 'الحاويات والساحات والمستودعات',
    isInternalStaff: true,
    permissions: {
      cargo: ['read', 'create', 'update', 'export'],
      infrastructure: ['read', 'update'],
      tracking: ['read'],
      public_portal: ['read_public'],
    },
  },
  {
    role: UserRole.DOCUMENTATION_OFFICER,
    labelEn: 'Documentation Officer',
    labelAr: 'مسؤول التوثيق',
    descriptionEn: 'Reviews and verifies Bills of Lading, certificates, packing lists, and manifests.',
    descriptionAr: 'مراجعة والتحقق من بوالص الشحن والشهادات وقوائم التعبئة والمنافيست.',
    scopeSummaryEn: 'Manifests & document verification',
    scopeSummaryAr: 'المنافيست والتحقق من الوثائق',
    isInternalStaff: true,
    permissions: {
      cargo: ['read', 'create', 'update', 'verify', 'export'],
      traders: ['read', 'create', 'update'],
      documents: ['read', 'create', 'update', 'verify', 'export'],
      tracking: ['read'],
      public_portal: ['read_public'],
    },
  },
  {
    role: UserRole.CLEARANCE_OFFICER,
    labelEn: 'Clearance Officer',
    labelAr: 'مسؤول التخليص الجمركي',
    descriptionEn: 'Executes customs holds, 3D/physical cargo inspections, duty reviews, and final gate-out release approvals.',
    descriptionAr: 'إدارة القيود الجمركية والتفتيش الداخلي للبضائع ومراجعة الرسوم والموافقة على الإفراج النهائي.',
    scopeSummaryEn: 'Customs inspection & clearance',
    scopeSummaryAr: 'التفتيش والتخليص الجمركي',
    isInternalStaff: true,
    permissions: {
      cargo: ['read'],
      traders: ['read'],
      documents: ['read', 'verify'],
      clearance: ['read', 'update', 'verify', 'approve', 'export'],
      finance: ['read'],
      tracking: ['read'],
      public_portal: ['read_public'],
    },
  },
  {
    role: UserRole.FINANCE_OFFICER,
    labelEn: 'Finance Officer',
    labelAr: 'المسؤول المالي',
    descriptionEn: 'Assesses port dues, storage, demurrage, and confirms payment settlement prior to release.',
    descriptionAr: 'احتساب رسوم الميناء والتخزين والأرضيات وتأكيد السداد المالي قبل الإفراج.',
    scopeSummaryEn: 'Dues, demurrage & billing',
    scopeSummaryAr: 'الرسوم والأرضيات والفوترة',
    isInternalStaff: true,
    permissions: {
      cargo: ['read'],
      traders: ['read', 'update'],
      clearance: ['read'],
      finance: ['read', 'create', 'update', 'approve', 'export'],
      public_portal: ['read_public'],
    },
  },
  {
    role: UserRole.TRADER_IMPORTER,
    labelEn: 'Trader / Importer',
    labelAr: 'تاجر / مستورد',
    descriptionEn: 'Self-service portal scoped strictly to their organization shipments, containers, and documents.',
    descriptionAr: 'بوابة خدمة ذاتية معزولة تقتصر حصراً على شحنات وحاويات ومستندات المؤسسة الخاصة بالمستخدم.',
    scopeSummaryEn: 'Own shipments & docs only',
    scopeSummaryAr: 'شحنات ووثائق المؤسسة فقط',
    isInternalStaff: false,
    permissions: {
      cargo: ['read_own'],
      traders: ['read_own'],
      documents: ['read_own', 'create'],
      clearance: ['read_own'],
      finance: ['read_own'],
      tracking: ['read_own'],
      public_portal: ['read_public'],
    },
  },
  {
    role: UserRole.PUBLIC_VISITOR,
    labelEn: 'Public Visitor',
    labelAr: 'زائر عام',
    descriptionEn: 'Strictly public read-only access to published vessel schedules, port KPIs, and sealed 3D overview.',
    descriptionAr: 'عرض عام مقيد للقراءة فقط لجداول السفن المعلنة والمؤشرات العامة والمجسم الخارجي.',
    scopeSummaryEn: 'Public read-only view',
    scopeSummaryAr: 'عرض عام للقراءة فقط',
    isInternalStaff: false,
    permissions: {
      vessels: ['read_public'],
      tracking: ['read_public'],
      public_portal: ['read_public'],
    },
  },
];
