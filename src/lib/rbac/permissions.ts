import {
  hasCapability,
  ZERO_TRUST_MODULE_PERMISSIONS,
  type RoleCapability,
} from '../../security/permissions';
import {
  RBAC_ROLES,
  UserRole,
  type ModuleKey,
  type PermissionAction,
  type RoleDefinition,
} from '../../types/database';

export function getRoleDefinition(role: UserRole): RoleDefinition {
  const found = RBAC_ROLES.find((r) => r.role === role);
  if (!found) {
    return RBAC_ROLES[RBAC_ROLES.length - 1];
  }
  return found;
}

export interface RouteAccessRequirement {
  /** If omitted, all authenticated/active simulation roles can access (e.g., /dashboard). */
  module?: ModuleKey;
  /** At least one of these actions must be permitted on the module. Defaults to any read action. */
  anyAction?: PermissionAction[];
  /** Restricts route exclusively to internal port staff roles. */
  internalStaffOnly?: boolean;
  /** Optional granular capability gate enforced from src/security/permissions.ts. */
  capability?: RoleCapability;
}

const DEFAULT_READ_ACTIONS: PermissionAction[] = [
  'read',
  'read_own',
  'read_public',
  'verify',
  'approve',
  'create',
  'update',
];

export function canPerformAction(
  role: UserRole,
  module: ModuleKey,
  action: PermissionAction
): boolean {
  const actions = ZERO_TRUST_MODULE_PERMISSIONS[role]?.[module];
  if (!actions) return false;
  return actions.includes(action);
}

export function canAccessRoute(
  role: UserRole,
  requirement?: RouteAccessRequirement
): boolean {
  if (!requirement) return true;

  const def = getRoleDefinition(role);
  if (requirement.internalStaffOnly && !def.isInternalStaff) {
    return false;
  }

  if (requirement.capability && !hasCapability(role, requirement.capability)) {
    return false;
  }

  if (!requirement.module) return true;

  const granted = ZERO_TRUST_MODULE_PERMISSIONS[role]?.[requirement.module];
  if (!granted || granted.length === 0) return false;

  const requiredActions =
    requirement.anyAction && requirement.anyAction.length > 0
      ? requirement.anyAction
      : DEFAULT_READ_ACTIONS;

  return requiredActions.some((action) => granted.includes(action));
}

export function getPermissionsSummaryForModule(
  role: UserRole,
  module?: ModuleKey
): PermissionAction[] {
  if (!module) return ['read'];
  return ZERO_TRUST_MODULE_PERMISSIONS[role]?.[module] ?? [];
}
