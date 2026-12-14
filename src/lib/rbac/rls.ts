import { hasCapability } from '../../security/permissions';
import {
  UserRole,
  type FirestoreCollectionName,
} from '../../types/database';
import { getRoleDefinition } from './permissions';

export interface RlsSessionContext {
  role: UserRole;
  userId: string;
  organizationId?: string;
}

/**
 * Evaluates zero-trust row-level read visibility identically to firestore.rules
 * and src/security/permissions.ts across all 9 roles.
 *
 * Notice: No blanket `isInternalStaff` bypass — every internal role can ONLY read
 * collections genuinely required for its operational scope.
 */
export function canReadRecord(
  collectionName: FirestoreCollectionName,
  record: Record<string, unknown>,
  ctx: RlsSessionContext
): boolean {
  const { role } = ctx;
  const orgId = ctx.organizationId ?? '';

  if (role === UserRole.SUPER_ADMIN) {
    return true;
  }

  if (role === UserRole.PORT_ADMIN) {
    // Port Director has read oversight across operational & audit records (no user secrets mutation)
    return true;
  }

  switch (collectionName) {
    case 'users':
      return record.uid === ctx.userId || record.id === ctx.userId;

    case 'auditLogs':
      return hasCapability(role, 'canViewAuditLogs');

    case 'systemMeta':
      return hasCapability(role, 'canModifySystemSettings');

    case 'warehouses':
      return hasCapability(role, 'canViewWarehouses');

    case 'manifests':
      return hasCapability(role, 'canViewManifests');

    case 'organizations': {
      if (hasCapability(role, 'canViewTradersDirectory')) {
        if (role === UserRole.TRADER_IMPORTER) {
          return Boolean(orgId) && record.id === orgId;
        }
        return true;
      }
      if (hasCapability(role, 'canViewCarriersAndAgents')) {
        const orgType = String(record.type ?? '');
        return (
          orgType === 'carrier' ||
          orgType === 'shipping_agent' ||
          orgType === 'customs_broker' ||
          orgType === 'freight_forwarder' ||
          orgType === 'terminal_operator'
        );
      }
      return false;
    }

    case 'terminals':
      if (hasCapability(role, 'canViewTerminals') || hasCapability(role, 'canViewTrackingMap')) {
        if (getRoleDefinition(role).isInternalStaff) return true;
        return record.isPublicSchedule === true;
      }
      return record.isPublicSchedule === true && hasCapability(role, 'canViewPublicPortal');

    case 'berths':
      if (hasCapability(role, 'canViewBerths')) return true;
      // Public/Map operational context only when explicitly public-scheduled
      if (hasCapability(role, 'canViewTrackingMap')) {
        return record.isPublicSchedule === true;
      }
      return false;

    case 'vessels':
    case 'voyages':
    case 'portCalls':
      if (
        hasCapability(role, 'canViewVessels') ||
        hasCapability(role, 'canViewVoyagesAndPortCalls')
      ) {
        if (getRoleDefinition(role).isInternalStaff) return true;
        return record.isPublicSchedule === true;
      }
      // Internal non-vessel staff (Cargo Ops, Customs, Docs, Finance) & Traders only see
      // public vessel schedule metadata needed for tracking/manifest display
      return record.isPublicSchedule === true;

    case 'publicTracking':
      if (getRoleDefinition(role).isInternalStaff) return true;
      return record.publicTrackingApproved === true;

    case 'shipments':
      if (!hasCapability(role, 'canViewShipments')) {
        return false;
      }
      if (role === UserRole.TRADER_IMPORTER) {
        return (
          Boolean(orgId) &&
          (record.consigneeOrgId === orgId || record.shipperOrgId === orgId)
        );
      }
      return true;

    case 'cargoItems':
      if (!hasCapability(role, 'canViewCargoItems')) {
        return false;
      }
      if (role === UserRole.TRADER_IMPORTER) {
        return Boolean(orgId) && record.consigneeOrgId === orgId;
      }
      return true;

    case 'containers':
      if (!hasCapability(role, 'canViewContainers')) {
        return false;
      }
      if (role === UserRole.TRADER_IMPORTER) {
        return Boolean(orgId) && record.consigneeOrgId === orgId;
      }
      return true;

    case 'clearanceWorkflows':
      if (!hasCapability(role, 'canViewClearance')) {
        return false;
      }
      if (role === UserRole.TRADER_IMPORTER) {
        return Boolean(orgId) && record.consigneeOrgId === orgId;
      }
      return true;

    case 'documents':
      if (!hasCapability(role, 'canViewDocuments')) {
        return false;
      }
      if (role === UserRole.TRADER_IMPORTER) {
        return Boolean(orgId) && record.organizationId === orgId;
      }
      return true;

    default:
      return false;
  }
}

export function canWriteCollection(
  collectionName: FirestoreCollectionName,
  operation: 'create' | 'update' | 'delete',
  ctx: RlsSessionContext,
  record?: Record<string, unknown>
): boolean {
  if (collectionName === 'auditLogs') {
    if (operation !== 'create') return false; // Strictly append-only
    return getRoleDefinition(ctx.role).isInternalStaff;
  }

  // Hard deletion is strictly restricted to Super Admin only
  if (operation === 'delete') {
    return ctx.role === UserRole.SUPER_ADMIN && hasCapability(ctx.role, 'canHardDelete');
  }

  if (ctx.role === UserRole.SUPER_ADMIN) return true;

  // Port Admin cannot mutate users or systemMeta (settings/seed)
  if (
    ctx.role === UserRole.PORT_ADMIN &&
    collectionName !== 'systemMeta' &&
    collectionName !== 'users'
  ) {
    return true;
  }

  switch (collectionName) {
    case 'users':
    case 'systemMeta':
      return false; // Strictly Super Admin only (handled above)

    case 'vessels':
    case 'voyages':
    case 'portCalls':
      return hasCapability(ctx.role, 'canManageVessels') ||
        hasCapability(ctx.role, 'canManageVoyagesAndPortCalls');

    case 'terminals':
      return (
        hasCapability(ctx.role, 'canManageBerths') ||
        hasCapability(ctx.role, 'canManageYardAndWarehouses')
      );

    case 'berths':
      return hasCapability(ctx.role, 'canManageBerths');

    case 'warehouses':
      return hasCapability(ctx.role, 'canManageYardAndWarehouses');

    case 'cargoItems':
      return hasCapability(ctx.role, 'canManageCargoItems');

    case 'containers':
      return hasCapability(ctx.role, 'canManageContainers');

    case 'manifests':
      return (
        hasCapability(ctx.role, 'canManageManifests') ||
        hasCapability(ctx.role, 'canVerifyManifests')
      );

    case 'shipments':
      return (
        hasCapability(ctx.role, 'canManageShipments') ||
        (operation === 'update' && hasCapability(ctx.role, 'canManageClearance'))
      );

    case 'organizations':
      return (
        hasCapability(ctx.role, 'canManageTradersDirectory') ||
        (operation === 'update' && hasCapability(ctx.role, 'canConfirmPayments'))
      );

    case 'documents':
      if (
        hasCapability(ctx.role, 'canVerifyDocuments') ||
        (hasCapability(ctx.role, 'canUploadDocuments') &&
          getRoleDefinition(ctx.role).isInternalStaff)
      ) {
        return true;
      }
      if (ctx.role === UserRole.TRADER_IMPORTER && operation === 'create') {
        return (
          Boolean(ctx.organizationId) &&
          record?.organizationId === ctx.organizationId
        );
      }
      return false;

    case 'clearanceWorkflows':
      return (
        hasCapability(ctx.role, 'canManageClearance') ||
        (operation === 'update' && hasCapability(ctx.role, 'canConfirmPayments')) ||
        (operation === 'create' && hasCapability(ctx.role, 'canManageShipments'))
      );

    case 'publicTracking':
      return (
        hasCapability(ctx.role, 'canManageVessels') ||
        hasCapability(ctx.role, 'canManageContainers')
      );

    default:
      return false;
  }
}
