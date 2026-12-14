import test from 'node:test';
import assert from 'node:assert/strict';
import { UserRole } from '../../types/database';
import {
  canAccessRoute,
  canPerformAction,
  getRoleDefinition,
} from './permissions';

test('getRoleDefinition returns matching definition for all 9 roles', () => {
  const roles = Object.values(UserRole);
  assert.equal(roles.length, 9);
  for (const role of roles) {
    const def = getRoleDefinition(role);
    assert.equal(def.role, role);
    assert.ok(def.labelEn.length > 0);
    assert.ok(def.labelAr.length > 0);
  }
});

test('Super Admin and Port Admin can access admin module while Public Visitor cannot', () => {
  assert.equal(
    canAccessRoute(UserRole.SUPER_ADMIN, { module: 'admin', anyAction: ['read'] }),
    true
  );
  assert.equal(
    canAccessRoute(UserRole.PORT_ADMIN, { module: 'admin', anyAction: ['read'] }),
    true
  );
  assert.equal(
    canAccessRoute(UserRole.PUBLIC_VISITOR, { module: 'admin', anyAction: ['read'] }),
    false
  );
  assert.equal(
    canAccessRoute(UserRole.VESSEL_OPS, { module: 'admin', anyAction: ['read'] }),
    false
  );
});

test('Internal staff guard blocks Trader/Importer and Public Visitor from Analytics & Reports', () => {
  assert.equal(
    canAccessRoute(UserRole.TRADER_IMPORTER, { internalStaffOnly: true }),
    false
  );
  assert.equal(
    canAccessRoute(UserRole.PUBLIC_VISITOR, { internalStaffOnly: true }),
    false
  );
  assert.equal(
    canAccessRoute(UserRole.FINANCE_OFFICER, { internalStaffOnly: true }),
    true
  );
});

test('Trader/Importer has own-scoped shipment and document permissions', () => {
  assert.equal(
    canPerformAction(UserRole.TRADER_IMPORTER, 'cargo', 'read_own'),
    true
  );
  assert.equal(
    canPerformAction(UserRole.TRADER_IMPORTER, 'cargo', 'delete'),
    false
  );
  assert.equal(
    canAccessRoute(UserRole.TRADER_IMPORTER, {
      module: 'documents',
      anyAction: ['read', 'read_own'],
    }),
    true
  );
});

test('Public Visitor can access public portal and vessels public schedule only', () => {
  assert.equal(
    canAccessRoute(UserRole.PUBLIC_VISITOR, {
      module: 'public_portal',
      anyAction: ['read_public'],
    }),
    true
  );
  assert.equal(
    canAccessRoute(UserRole.PUBLIC_VISITOR, {
      module: 'vessels',
      anyAction: ['read', 'read_public'],
    }),
    true
  );
  assert.equal(
    canAccessRoute(UserRole.PUBLIC_VISITOR, {
      module: 'clearance',
      anyAction: ['read', 'read_own'],
    }),
    false
  );
});
