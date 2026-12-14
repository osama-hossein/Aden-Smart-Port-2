import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAdenSeedDataset } from '../../lib/seedData';
import { UserRole } from '../../types/database';
import {
  buildOperationalReport,
  serializeReportToCsv,
  serializeReportToJson,
} from './reportsLogic';

test('buildOperationalReport generates CSV and JSON with RBAC row scoping', () => {
  const seed = buildAdenSeedDataset();
  const adminSession = { role: UserRole.SUPER_ADMIN, userId: 'usr-super-01' };
  const traderSession = {
    role: UserRole.TRADER_IMPORTER,
    userId: 'usr-trader-08',
    organizationId: 'org-redsea-trading',
  };

  const adminShipments = buildOperationalReport('shipments_cargo', seed, adminSession, 'all');
  assert.equal(adminShipments.rows.length, 4);

  const traderShipments = buildOperationalReport('shipments_cargo', seed, traderSession, 'all');
  assert.equal(traderShipments.rows.length, 2);

  const csvEn = serializeReportToCsv(adminShipments, 'en');
  assert.ok(csvEn.startsWith('\uFEFFShipment Ref,B/L Number'));
  assert.ok(csvEn.includes('BL-MSK-ADN-260881'));

  const csvAr = serializeReportToCsv(adminShipments, 'ar');
  assert.ok(csvAr.includes('مرجع الشحنة,رقم البوليصة'));

  const json = JSON.parse(serializeReportToJson(adminShipments));
  assert.equal(json.dataset, 'shipments_cargo');
  assert.equal(json.rowCount, 4);
  assert.equal(json.isSimulated, true);
});

test('audit_governance report restricts audit logs strictly to Super Admin and Port Admin', () => {
  const seed = buildAdenSeedDataset();
  const adminAudit = buildOperationalReport(
    'audit_governance',
    seed,
    { role: UserRole.SUPER_ADMIN, userId: 'usr-super-01' },
    'all'
  );
  assert.equal(adminAudit.rows.length, 4);

  const cargoOpsAudit = buildOperationalReport(
    'audit_governance',
    seed,
    { role: UserRole.CARGO_OPS, userId: 'usr-cargo-04' },
    'all'
  );
  assert.equal(cargoOpsAudit.rows.length, 0);
});
