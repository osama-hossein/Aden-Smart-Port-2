import {
  UserRole,
  type FirestoreCollectionName,
  type ModuleKey,
  type PermissionAction,
} from '../types/database';

/**
 * Granular zero-trust capabilities enforced across routes, UI buttons,
 * data-service field redaction, 3D Digital Twin visualizers, and AI Copilot.
 *
 * Only `UserRole.SUPER_ADMIN` holds unrestricted global capabilities.
 */
export type RoleCapability =
  // Dashboards, Analytics & Exports
  | 'canViewExecutiveAnalytics'
  | 'canViewOperationalReports'
  | 'canExportSensitiveData'
  | 'canExportOperationalData'
  // Maritime Operations (Harbor Master / Vessel Ops)
  | 'canViewVessels'
  | 'canManageVessels'
  | 'canViewVoyagesAndPortCalls'
  | 'canManageVoyagesAndPortCalls'
  | 'canViewBerths'
  | 'canManageBerths'
  | 'canViewTerminals'
  // Yard & Warehouse Operations (Cargo Ops)
  | 'canViewWarehouses'
  | 'canManageYardAndWarehouses'
  | 'canViewContainers'
  | 'canManageContainers'
  | 'canViewCargoItems'
  | 'canManageCargoItems'
  // Manifests, Shipments & Documents
  | 'canViewShipments'
  | 'canManageShipments'
  | 'canViewManifests'
  | 'canManageManifests'
  | 'canVerifyManifests'
  | 'canViewDocuments'
  | 'canUploadDocuments'
  | 'canVerifyDocuments'
  // Trade Directory
  | 'canViewTradersDirectory'
  | 'canManageTradersDirectory'
  | 'canViewCarriersAndAgents'
  // Customs Clearance & Delivery Orders
  | 'canViewClearance'
  | 'canManageClearance'
  | 'canApproveClearance'
  | 'canViewDeliveryOrders'
  | 'canIssueDeliveryOrders'
  | 'canViewCustomsNotes'
  // Financial & Billing
  | 'canViewFinancialData'
  | 'canConfirmPayments'
  // 3D Digital Twin & Sensitive Cargo Inspection
  | 'canView3DExterior'
  | 'canInspectCargoInterior'
  | 'canViewSensitiveManifest'
  // Tracking & Public Portal
  | 'canViewTrackingMap'
  | 'canViewPublicPortal'
  // Governance, Users, Settings & Hard Deletion
  | 'canViewAuditLogs'
  | 'canViewRolesMatrix'
  | 'canManageUsers'
  | 'canModifySystemSettings'
  | 'canHardDelete';

export interface CapabilityMetadata {
  key: RoleCapability;
  labelEn: string;
  labelAr: string;
  category: 'operations' | 'cargo_3d' | 'customs_finance' | 'governance';
}

export const KEY_GOVERNANCE_CAPABILITIES: CapabilityMetadata[] = [
  {
    key: 'canInspectCargoInterior',
    labelEn: '3D Cargo Interior',
    labelAr: 'فحص داخل الحاوية 3D',
    category: 'cargo_3d',
  },
  {
    key: 'canViewSensitiveManifest',
    labelEn: 'Sensitive B/L & Cargo',
    labelAr: 'بيانات البوالص والمحتوى',
    category: 'cargo_3d',
  },
  {
    key: 'canViewFinancialData',
    labelEn: 'Financials & Duties',
    labelAr: 'الرسوم والقيم المالية',
    category: 'customs_finance',
  },
  {
    key: 'canViewCustomsNotes',
    labelEn: 'Customs Hold Notes',
    labelAr: 'ملاحظات القيود الجمركية',
    category: 'customs_finance',
  },
  {
    key: 'canManageBerths',
    labelEn: 'Berth & Vessel Control',
    labelAr: 'إدارة السفن والأرصفة',
    category: 'operations',
  },
  {
    key: 'canManageYardAndWarehouses',
    labelEn: 'Yard & Warehouse Ops',
    labelAr: 'عمليات الساحات والمستودعات',
    category: 'operations',
  },
  {
    key: 'canApproveClearance',
    labelEn: 'Customs Hold / Release',
    labelAr: 'القيود والإفراج الجمركي',
    category: 'customs_finance',
  },
  {
    key: 'canConfirmPayments',
    labelEn: 'Payment Settlement',
    labelAr: 'تأكيد السداد المالي',
    category: 'customs_finance',
  },
  {
    key: 'canExportSensitiveData',
    labelEn: 'Export Sensitive Data',
    labelAr: 'تصدير البيانات الحساسة',
    category: 'governance',
  },
  {
    key: 'canViewAuditLogs',
    labelEn: 'Audit Logs (Read)',
    labelAr: 'سجلات التدقيق',
    category: 'governance',
  },
  {
    key: 'canModifySystemSettings',
    labelEn: 'System Settings & Users',
    labelAr: 'إعدادات النظام والمستخدمين',
    category: 'governance',
  },
  {
    key: 'canHardDelete',
    labelEn: 'Hard Delete Records',
    labelAr: 'حذف السجلات نهائياً',
    category: 'governance',
  },
];

const ALL_CAPABILITIES: RoleCapability[] = [
  'canViewExecutiveAnalytics',
  'canViewOperationalReports',
  'canExportSensitiveData',
  'canExportOperationalData',
  'canViewVessels',
  'canManageVessels',
  'canViewVoyagesAndPortCalls',
  'canManageVoyagesAndPortCalls',
  'canViewBerths',
  'canManageBerths',
  'canViewTerminals',
  'canViewWarehouses',
  'canManageYardAndWarehouses',
  'canViewContainers',
  'canManageContainers',
  'canViewCargoItems',
  'canManageCargoItems',
  'canViewShipments',
  'canManageShipments',
  'canViewManifests',
  'canManageManifests',
  'canVerifyManifests',
  'canViewDocuments',
  'canUploadDocuments',
  'canVerifyDocuments',
  'canViewTradersDirectory',
  'canManageTradersDirectory',
  'canViewCarriersAndAgents',
  'canViewClearance',
  'canManageClearance',
  'canApproveClearance',
  'canViewDeliveryOrders',
  'canIssueDeliveryOrders',
  'canViewCustomsNotes',
  'canViewFinancialData',
  'canConfirmPayments',
  'canView3DExterior',
  'canInspectCargoInterior',
  'canViewSensitiveManifest',
  'canViewTrackingMap',
  'canViewPublicPortal',
  'canViewAuditLogs',
  'canViewRolesMatrix',
  'canManageUsers',
  'canModifySystemSettings',
  'canHardDelete',
];

/**
 * Single Source of Truth — Zero-Trust Role Capability Matrix across all 9 roles.
 * Every capability not explicitly listed for a role is denied by default.
 */
export const ROLE_CAPABILITIES: Record<UserRole, ReadonlySet<RoleCapability>> = {
  // 1. Super Admin — Unrestricted global platform governance & hard deletion
  [UserRole.SUPER_ADMIN]: new Set<RoleCapability>(ALL_CAPABILITIES),

  // 2. Port Director / Manager — Executive oversight, analytics, operational approvals,
  //    read-only audit logs. STRICTLY NO system settings mutation, user management, or hard delete.
  [UserRole.PORT_ADMIN]: new Set<RoleCapability>([
    'canViewExecutiveAnalytics',
    'canViewOperationalReports',
    'canExportSensitiveData',
    'canExportOperationalData',
    'canViewVessels',
    'canManageVessels',
    'canViewVoyagesAndPortCalls',
    'canManageVoyagesAndPortCalls',
    'canViewBerths',
    'canManageBerths',
    'canViewTerminals',
    'canViewWarehouses',
    'canManageYardAndWarehouses',
    'canViewContainers',
    'canManageContainers',
    'canViewCargoItems',
    'canManageCargoItems',
    'canViewShipments',
    'canManageShipments',
    'canViewManifests',
    'canManageManifests',
    'canVerifyManifests',
    'canViewDocuments',
    'canVerifyDocuments',
    'canViewTradersDirectory',
    'canManageTradersDirectory',
    'canViewCarriersAndAgents',
    'canViewClearance',
    'canApproveClearance',
    'canViewDeliveryOrders',
    'canIssueDeliveryOrders',
    'canViewCustomsNotes',
    'canViewFinancialData',
    'canView3DExterior',
    'canInspectCargoInterior',
    'canViewSensitiveManifest',
    'canViewTrackingMap',
    'canViewPublicPortal',
    'canViewAuditLogs',
    'canViewRolesMatrix',
  ]),

  // 3. Harbor Master / Maritime Operations — Vessel arrivals/departures, anchorage, map routes,
  //    pilotage/tugs, berth scheduling. STRICTLY NO customs valuations, merchant financials,
  //    customs approvals, sensitive manifests, or 3D cargo interiors.
  [UserRole.VESSEL_OPS]: new Set<RoleCapability>([
    'canViewOperationalReports',
    'canExportOperationalData',
    'canViewVessels',
    'canManageVessels',
    'canViewVoyagesAndPortCalls',
    'canManageVoyagesAndPortCalls',
    'canViewBerths',
    'canManageBerths',
    'canViewTerminals',
    'canViewCarriersAndAgents',
    'canView3DExterior',
    'canViewTrackingMap',
    'canViewPublicPortal',
  ]),

  // 4. Yard / Terminal Operations — Container stacking, yard slots, physical cargo movement,
  //    covered warehouses. STRICTLY NO financial invoices, customs duties/notes, user management,
  //    vessel/berth scheduling, or 3D interior cargo inspection (containers stay sealed).
  [UserRole.CARGO_OPS]: new Set<RoleCapability>([
    'canViewOperationalReports',
    'canExportOperationalData',
    'canViewTerminals',
    'canViewWarehouses',
    'canManageYardAndWarehouses',
    'canViewContainers',
    'canManageContainers',
    'canViewCargoItems',
    'canManageCargoItems',
    'canView3DExterior',
    'canViewTrackingMap',
    'canViewPublicPortal',
  ]),

  // 5. Documentation Officer — Manifests, Bills of Lading, trade directory, document verification.
  //    NO 3D physical cargo interior inspection, NO customs holds/releases, NO financial payment
  //    approvals, NO berth/yard controls, NO system admin.
  [UserRole.DOCUMENTATION_OFFICER]: new Set<RoleCapability>([
    'canViewOperationalReports',
    'canExportOperationalData',
    'canViewShipments',
    'canManageShipments',
    'canViewManifests',
    'canManageManifests',
    'canVerifyManifests',
    'canViewCargoItems',
    'canViewDocuments',
    'canUploadDocuments',
    'canVerifyDocuments',
    'canViewTradersDirectory',
    'canManageTradersDirectory',
    'canViewCarriersAndAgents',
    'canView3DExterior',
    'canViewSensitiveManifest',
    'canViewTrackingMap',
    'canViewPublicPortal',
  ]),

  // 6. Customs Officer / Inspector — Manifests, B/Ls, 3D interior cargo inspection (physical/virtual),
  //    customs hold/release workflows, duty assessments, delivery order release.
  //    STRICTLY NO berth planning, vessel navigation controls, warehouse ops, or system settings.
  [UserRole.CLEARANCE_OFFICER]: new Set<RoleCapability>([
    'canViewOperationalReports',
    'canExportSensitiveData',
    'canExportOperationalData',
    'canViewShipments',
    'canViewManifests',
    'canViewCargoItems',
    'canViewContainers',
    'canViewDocuments',
    'canVerifyDocuments',
    'canViewTradersDirectory',
    'canViewClearance',
    'canManageClearance',
    'canApproveClearance',
    'canViewDeliveryOrders',
    'canIssueDeliveryOrders',
    'canViewCustomsNotes',
    'canViewFinancialData',
    'canView3DExterior',
    'canInspectCargoInterior',
    'canViewSensitiveManifest',
    'canViewTrackingMap',
    'canViewPublicPortal',
  ]),

  // 7. Finance / Billing Officer — Port tariffs, storage/demurrage fees, customs duty invoices,
  //    payment confirmations, financial analytics & ledger exports.
  //    STRICTLY NO operational berth/vessel/yard/warehouse controls, NO 3D cargo interiors,
  //    NO customs hold/release overrides, NO system security settings.
  [UserRole.FINANCE_OFFICER]: new Set<RoleCapability>([
    'canViewExecutiveAnalytics',
    'canViewOperationalReports',
    'canExportSensitiveData',
    'canViewShipments',
    'canViewTradersDirectory',
    'canViewClearance',
    'canViewDeliveryOrders',
    'canViewFinancialData',
    'canConfirmPayments',
    'canViewPublicPortal',
  ]),

  // 8. Merchant / Importer — Strictly isolated to OWN organization's shipments, containers,
  //    documents, clearance progress, fees, and delivery orders.
  //    Can inspect 3D interior ONLY of their own organization's containers (enforced per-item).
  //    STRICTLY NO access to other merchants, yard operations, vessel/berth controls, or internal logs.
  [UserRole.TRADER_IMPORTER]: new Set<RoleCapability>([
    'canViewShipments',
    'canViewCargoItems',
    'canViewContainers',
    'canViewDocuments',
    'canUploadDocuments',
    'canViewTradersDirectory',
    'canViewClearance',
    'canViewDeliveryOrders',
    'canViewFinancialData',
    'canView3DExterior',
    'canInspectCargoInterior',
    'canViewSensitiveManifest',
    'canViewTrackingMap',
    'canViewPublicPortal',
  ]),

  // 9. Public / Guest — Strictly public overview ONLY (public KPIs, public vessel schedule,
  //    public tracking milestones, external sealed 3D view).
  //    BLOCKS ALL interior 3D inspection, B/Ls, manifests, merchant names, financials,
  //    internal logs, and ALL write/edit/delete/export actions.
  [UserRole.PUBLIC_VISITOR]: new Set<RoleCapability>([
    'canViewVessels',
    'canView3DExterior',
    'canViewTrackingMap',
    'canViewPublicPortal',
  ]),
};

/**
 * Checks if a role holds a specific granular capability (zero-trust default deny).
 */
export function hasCapability(role: UserRole, capability: RoleCapability): boolean {
  const caps = ROLE_CAPABILITIES[role];
  if (!caps) return false;
  return caps.has(capability);
}

/**
 * Checks if a role holds ANY of the provided capabilities.
 */
export function hasAnyCapability(
  role: UserRole,
  capabilities: readonly RoleCapability[]
): boolean {
  return capabilities.some((cap) => hasCapability(role, cap));
}

export interface InteriorInspectionCheckContext {
  /** Force public-safe masking (e.g., launched from /portal or Public Preview mode). */
  isPublicSafe?: boolean;
  /** True when the container/item's commercial owner is masked for the current viewer (e.g., cross-org Trader). */
  isOwnerMasked?: boolean;
  /** Optional explicit organization check for Trader / Importer role. */
  viewerOrgId?: string;
  itemConsigneeOrgId?: string;
}

/**
 * Zero-trust gate for 3D Digital Twin interior cargo inspection (opening containers & mounting
 * internal 3D cargo meshes).
 *
 * Allowed ONLY for:
 * - Super Admin
 * - Port Admin (Executive oversight)
 * - Customs Officer / Inspector (Physical/Virtual inspection authority)
 * - Merchant / Importer ONLY for containers proven to belong to their own organization
 *
 * Explicitly DENIED (container remains sealed) for:
 * - Public / Guest
 * - Harbor Master / Maritime Ops (Vessel Ops)
 * - Yard / Terminal Ops (Cargo Ops) without inspection clearance
 * - Documentation Officer
 * - Finance / Billing Officer
 * - Merchant / Importer clicking another merchant's or unowned container
 */
export function canInspectCargoInterior(
  role: UserRole,
  ctx: InteriorInspectionCheckContext = {}
): boolean {
  if (ctx.isPublicSafe) return false;
  if (!hasCapability(role, 'canInspectCargoInterior')) return false;

  if (role === UserRole.TRADER_IMPORTER) {
    if (ctx.isOwnerMasked) return false;
    if (ctx.viewerOrgId && ctx.itemConsigneeOrgId) {
      return ctx.viewerOrgId === ctx.itemConsigneeOrgId;
    }
    // Zero-trust default deny for Traders when ownership cannot be confirmed
    return Boolean(ctx.viewerOrgId) && !ctx.isOwnerMasked && Boolean(ctx.itemConsigneeOrgId);
  }

  return true;
}

/**
 * Zero-trust gate for viewing sensitive manifest data (Bills of Lading, importer/consignee
 * identities, detailed cargo contents & HS codes).
 */
export function canViewSensitiveManifest(
  role: UserRole,
  ctx: InteriorInspectionCheckContext = {}
): boolean {
  if (ctx.isPublicSafe) return false;
  if (!hasCapability(role, 'canViewSensitiveManifest')) return false;

  if (role === UserRole.TRADER_IMPORTER) {
    if (ctx.isOwnerMasked) return false;
    if (ctx.viewerOrgId && ctx.itemConsigneeOrgId) {
      return ctx.viewerOrgId === ctx.itemConsigneeOrgId;
    }
    return !ctx.isOwnerMasked;
  }

  return true;
}

/**
 * Canonical module × action permissions derived consistently with the zero-trust capability matrix.
 */
export const ZERO_TRUST_MODULE_PERMISSIONS: Record<
  UserRole,
  Partial<Record<ModuleKey, PermissionAction[]>>
> = {
  [UserRole.SUPER_ADMIN]: {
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
  [UserRole.PORT_ADMIN]: {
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
  [UserRole.VESSEL_OPS]: {
    vessels: ['read', 'create', 'update', 'export'],
    infrastructure: ['read', 'update'],
    traders: ['read'],
    tracking: ['read'],
    public_portal: ['read_public'],
  },
  [UserRole.CARGO_OPS]: {
    cargo: ['read', 'create', 'update', 'export'],
    infrastructure: ['read', 'update'],
    tracking: ['read'],
    public_portal: ['read_public'],
  },
  [UserRole.DOCUMENTATION_OFFICER]: {
    cargo: ['read', 'create', 'update', 'verify', 'export'],
    traders: ['read', 'create', 'update'],
    documents: ['read', 'create', 'update', 'verify', 'export'],
    tracking: ['read'],
    public_portal: ['read_public'],
  },
  [UserRole.CLEARANCE_OFFICER]: {
    cargo: ['read'],
    traders: ['read'],
    documents: ['read', 'verify'],
    clearance: ['read', 'update', 'verify', 'approve', 'export'],
    finance: ['read'],
    tracking: ['read'],
    public_portal: ['read_public'],
  },
  [UserRole.FINANCE_OFFICER]: {
    cargo: ['read'],
    traders: ['read', 'update'],
    clearance: ['read'],
    finance: ['read', 'create', 'update', 'approve', 'export'],
    public_portal: ['read_public'],
  },
  [UserRole.TRADER_IMPORTER]: {
    cargo: ['read_own'],
    traders: ['read_own'],
    documents: ['read_own', 'create'],
    clearance: ['read_own'],
    finance: ['read_own'],
    tracking: ['read_own'],
    public_portal: ['read_public'],
  },
  [UserRole.PUBLIC_VISITOR]: {
    vessels: ['read_public'],
    tracking: ['read_public'],
    public_portal: ['read_public'],
  },
};

export interface RedactionContext {
  role: UserRole;
  organizationId?: string;
}

const RESTRICTED_LABEL_EN = 'Restricted (RBAC)';
const RESTRICTED_LABEL_AR = 'محجوب (الصلاحيات)';

/**
 * Field-level zero-trust record redaction applied inside the data-service layer
 * BEFORE records reach any UI component, chart, table, 3D scene, or AI Copilot.
 *
 * Strips or masks sensitive commercial, financial, and internal customs fields
 * whenever the caller's role lacks the corresponding capability.
 */
export function redactRecordForRole<T extends Record<string, unknown>>(
  collectionName: FirestoreCollectionName,
  record: T,
  ctx: RedactionContext
): T {
  const { role } = ctx;

  // Super Admin and Port Admin retain full visibility over authorized records
  if (role === UserRole.SUPER_ADMIN || role === UserRole.PORT_ADMIN) {
    return record;
  }

  const allowFinancials = hasCapability(role, 'canViewFinancialData');
  const allowCustomsNotes = hasCapability(role, 'canViewCustomsNotes');
  const allowSensitiveManifest = hasCapability(role, 'canViewSensitiveManifest');

  // Clone shallowly only when redaction is needed
  const out: Record<string, unknown> = { ...record };

  switch (collectionName) {
    case 'shipments': {
      if (!allowFinancials) {
        out.declaredValueUsd = 0;
        out.estimatedDemurrageUsd = undefined;
      }
      if (!allowSensitiveManifest) {
        out.billOfLadingNumber = RESTRICTED_LABEL_EN;
        out.manifestNumber = RESTRICTED_LABEL_EN;
        out.consigneeNameEn = RESTRICTED_LABEL_EN;
        out.consigneeNameAr = RESTRICTED_LABEL_AR;
        out.shipperNameEn = RESTRICTED_LABEL_EN;
        out.shipperNameAr = RESTRICTED_LABEL_AR;
        out.notifyPartyNameEn = undefined;
        out.notifyPartyNameAr = undefined;
        out.finalBuyerNameEn = undefined;
        out.finalBuyerNameAr = undefined;
      }
      if (!allowCustomsNotes) {
        out.notesEn = undefined;
        out.notesAr = undefined;
      }
      return out as T;
    }

    case 'cargoItems': {
      if (!allowFinancials) {
        out.declaredValueUsd = undefined;
      }
      if (!allowSensitiveManifest) {
        out.billOfLadingNumber = RESTRICTED_LABEL_EN;
        out.hsCode = 'RESTRICTED';
        out.descriptionEn = 'Sealed Cargo Unit (Commercial Contents Restricted)';
        out.descriptionAr = 'بضاعة مختومة (تفاصيل المحتوى التجاري محجوبة)';
        out.marksAndNumbers = undefined;
      }
      return out as T;
    }

    case 'containers': {
      if (!allowSensitiveManifest) {
        out.billOfLadingNumber = undefined;
        out.sealNumber = undefined;
        out.consigneeOrgId = undefined;
      }
      return out as T;
    }

    case 'clearanceWorkflows': {
      if (!allowFinancials) {
        out.assessedDutiesUsd = 0;
        out.portChargesUsd = 0;
        out.demurrageUsd = 0;
        out.totalPayableUsd = 0;
      }
      if (!allowCustomsNotes) {
        out.holdReasonEn = undefined;
        out.holdReasonAr = undefined;
        if (Array.isArray(out.steps)) {
          out.steps = out.steps.map((step) => {
            if (!step || typeof step !== 'object') return step;
            const s = step as Record<string, unknown>;
            return {
              ...s,
              notesEn: undefined,
              notesAr: undefined,
            };
          });
        }
      }
      if (!allowSensitiveManifest) {
        out.billOfLadingNumber = RESTRICTED_LABEL_EN;
        out.consigneeNameEn = RESTRICTED_LABEL_EN;
        out.consigneeNameAr = RESTRICTED_LABEL_AR;
      }
      return out as T;
    }

    case 'organizations': {
      if (!allowFinancials) {
        out.creditLimitUsd = undefined;
        out.outstandingBalanceUsd = undefined;
        out.taxId = undefined;
      }
      return out as T;
    }

    case 'manifests': {
      if (!allowSensitiveManifest) {
        out.manifestNumber = RESTRICTED_LABEL_EN;
        out.notesEn = undefined;
        out.notesAr = undefined;
      }
      return out as T;
    }

    case 'documents': {
      if (!allowCustomsNotes) {
        out.rejectionReason = undefined;
      }
      if (!allowSensitiveManifest) {
        out.referenceNumber = RESTRICTED_LABEL_EN;
        out.fileName = 'restricted-document.pdf';
      }
      return out as T;
    }

    default:
      return record;
  }
}
