import test from 'node:test';
import assert from 'node:assert/strict';
import { UserRole } from '../../types/database';
import { canReadRecord, canWriteCollection } from './rls';

const TRADER_RED_SEA = {
  role: UserRole.TRADER_IMPORTER,
  userId: 'usr-trader-08',
  organizationId: 'org-redsea-trading',
};

const PUBLIC_GUEST = {
  role: UserRole.PUBLIC_VISITOR,
  userId: 'usr-public-09',
};

const CLEARANCE_OFF = {
  role: UserRole.CLEARANCE_OFFICER,
  userId: 'usr-clear-06',
};

test('Traders only see their own shipments, containers, and documents', () => {
  const ownShipment = { id: 'shp-1', consigneeOrgId: 'org-redsea-trading' };
  const otherShipment = { id: 'shp-2', consigneeOrgId: 'org-alrashed-foods' };
  const ownDoc = { id: 'doc-1', organizationId: 'org-redsea-trading' };
  const otherDoc = { id: 'doc-2', organizationId: 'org-alrashed-foods' };

  assert.equal(canReadRecord('shipments', ownShipment, TRADER_RED_SEA), true);
  assert.equal(canReadRecord('shipments', otherShipment, TRADER_RED_SEA), false);
  assert.equal(canReadRecord('documents', ownDoc, TRADER_RED_SEA), true);
  assert.equal(canReadRecord('documents', otherDoc, TRADER_RED_SEA), false);
  assert.equal(
    canReadRecord('organizations', { id: 'org-redsea-trading' }, TRADER_RED_SEA),
    true
  );
  assert.equal(
    canReadRecord('organizations', { id: 'org-alrashed-foods' }, TRADER_RED_SEA),
    false
  );
});

test('Public Visitors only see approved publicTracking and public schedules', () => {
  assert.equal(
    canReadRecord('publicTracking', { publicTrackingApproved: true }, PUBLIC_GUEST),
    true
  );
  assert.equal(
    canReadRecord('publicTracking', { publicTrackingApproved: false }, PUBLIC_GUEST),
    false
  );
  assert.equal(
    canReadRecord('vessels', { isPublicSchedule: true }, PUBLIC_GUEST),
    true
  );
  assert.equal(
    canReadRecord('vessels', { isPublicSchedule: false }, PUBLIC_GUEST),
    false
  );
  assert.equal(
    canReadRecord('shipments', { consigneeOrgId: 'org-redsea-trading' }, PUBLIC_GUEST),
    false
  );
  assert.equal(
    canReadRecord('documents', { organizationId: 'org-redsea-trading' }, PUBLIC_GUEST),
    false
  );
  assert.equal(canReadRecord('auditLogs', { id: 'log-1' }, PUBLIC_GUEST), false);
});

test('Audit logs are strictly append-only across all roles including Super Admin', () => {
  const superCtx = { role: UserRole.SUPER_ADMIN, userId: 'usr-super-01' };
  assert.equal(canWriteCollection('auditLogs', 'create', superCtx), true);
  assert.equal(canWriteCollection('auditLogs', 'update', superCtx), false);
  assert.equal(canWriteCollection('auditLogs', 'delete', superCtx), false);
  assert.equal(canWriteCollection('auditLogs', 'create', PUBLIC_GUEST), false);
});

test('Clearance Officer can update clearanceWorkflows but cannot delete or edit vessels', () => {
  assert.equal(canWriteCollection('clearanceWorkflows', 'update', CLEARANCE_OFF), true);
  assert.equal(canWriteCollection('clearanceWorkflows', 'delete', CLEARANCE_OFF), false);
  assert.equal(canWriteCollection('vessels', 'update', CLEARANCE_OFF), false);
});
