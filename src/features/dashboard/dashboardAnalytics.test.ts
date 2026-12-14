import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAdenSeedDataset } from '../../lib/seedData';
import { UserRole } from '../../types/database';
import {
  computeDashboardMetrics,
  formatAdenAstTime,
  type DashboardRawData,
} from './dashboardAnalytics';

function makeRaw(): DashboardRawData {
  const ds = buildAdenSeedDataset();
  return {
    vessels: ds.vessels,
    voyages: ds.voyages,
    portCalls: ds.portCalls,
    terminals: ds.terminals,
    berths: ds.berths,
    shipments: ds.shipments,
    cargoItems: ds.cargoItems,
    containers: ds.containers,
    organizations: ds.organizations,
    documents: ds.documents,
    clearanceWorkflows: ds.clearanceWorkflows,
    publicTracking: ds.publicTracking,
    auditLogs: ds.auditLogs,
  };
}

test('computeDashboardMetrics calculates all 10 KPIs and 5 datasets for Super Admin', () => {
  const raw = makeRaw();
  const snap = computeDashboardMetrics(
    raw,
    { role: UserRole.SUPER_ADMIN, userId: 'usr-super-01' },
    '7d'
  );

  assert.equal(snap.scopeMode, 'staff');
  assert.equal(snap.kpis.length, 10);

  const byId = new Map(snap.kpis.map((k) => [k.id, k.value]));
  assert.equal(byId.get('total_active_vessels'), 5);
  assert.equal(byId.get('expected_arrivals'), 2); // pc-2602 anchored, pc-2605 confirmed
  assert.equal(byId.get('vessels_alongside'), 3); // pc-2601, pc-2603, pc-2604
  assert.equal(byId.get('active_shipments'), 4);
  assert.equal(byId.get('total_containers'), 5);
  assert.equal(byId.get('cargo_volume_mt'), 18652.6);
  assert.equal(byId.get('pending_clearance'), 3); // clr-2601, clr-2602, clr-2604
  assert.equal(byId.get('active_traders'), 3); // redsea, alrashed, saba
  assert.equal(byId.get('available_berths'), 1); // MW-B2

  assert.equal(snap.arrivalsVsDepartures.length, 7);
  assert.equal(snap.cargoVolumeTrends.length, 7);
  assert.equal(snap.berthUtilization.length, 5);
  assert.ok(snap.cargoCategories.length >= 3);
  assert.ok(snap.importsByOrigin.length >= 3);
  assert.ok(snap.topShippingLines.length >= 3);
  assert.equal(snap.activityFeed.length, 4);
});

test('computeDashboardMetrics enforces strict Trader/Importer row isolation across KPIs and charts', () => {
  const raw = makeRaw();
  const snap = computeDashboardMetrics(
    raw,
    {
      role: UserRole.TRADER_IMPORTER,
      userId: 'usr-trader-08',
      organizationId: 'org-redsea-trading',
    },
    '7d'
  );

  assert.equal(snap.scopeMode, 'trader');
  const byId = new Map(snap.kpis.map((k) => [k.id, k.value]));

  // Red Sea Trading owns 2 shipments (62.4 + 44.2 = 106.6 MT), 3 containers, 2 pending clearances, 1 org
  assert.equal(byId.get('active_shipments'), 2);
  assert.equal(byId.get('total_containers'), 3);
  assert.equal(byId.get('cargo_volume_mt'), 106.6);
  assert.equal(byId.get('pending_clearance'), 2);
  assert.equal(byId.get('active_traders'), 1);

  // Trader must NOT see Al-Rashed bulk wheat (Romania) or Saba Medical (Switzerland)
  const originCodes = snap.importsByOrigin.map((o) => o.countryCode);
  assert.equal(originCodes.includes('RO'), false);
  assert.equal(originCodes.includes('CH'), false);

  // Pending clearances tab only shows Red Sea Trading clearances
  assert.equal(snap.pendingClearances.length, 2);
  assert.ok(
    snap.pendingClearances.every((c) => c.consigneeNameEn === 'Red Sea Trading & Imports Co.')
  );
});

test('computeDashboardMetrics filters Public Visitor to approved public schedules only', () => {
  const raw = makeRaw();
  const snap = computeDashboardMetrics(
    raw,
    { role: UserRole.PUBLIC_VISITOR, userId: 'usr-public-09' },
    '30d'
  );

  assert.equal(snap.scopeMode, 'public');
  const byId = new Map(snap.kpis.map((k) => [k.id, k.value]));

  // MT Aden Meridian has isPublicSchedule: false -> only 4 vessels visible
  assert.equal(byId.get('total_active_vessels'), 4);
  assert.equal(byId.get('active_shipments'), 0);
  assert.equal(byId.get('pending_clearance'), 0);
  assert.equal(snap.recentVessels.some((v) => v.imoNumber === '9522047'), false);
  assert.equal(snap.activityFeed.length, 4); // Only 4 publicTrackingApproved === true
});

test('dateRange filter adjusts time-series granularity and window metrics deterministically', () => {
  const raw = makeRaw();
  const session = { role: UserRole.PORT_ADMIN, userId: 'usr-port-02' };

  const d7 = computeDashboardMetrics(raw, session, '7d');
  const d30 = computeDashboardMetrics(raw, session, '30d');
  const d90 = computeDashboardMetrics(raw, session, '90d');
  const dall = computeDashboardMetrics(raw, session, 'all');

  assert.equal(d7.arrivalsVsDepartures.length, 7);
  assert.equal(d30.arrivalsVsDepartures.length, 4);
  assert.equal(d90.arrivalsVsDepartures.length, 3);
  assert.equal(dall.arrivalsVsDepartures.length, 6);

  const cargo7 = d7.kpis.find((k) => k.id === 'cargo_volume_mt')!.value;
  const cargo90 = d90.kpis.find((k) => k.id === 'cargo_volume_mt')!.value;
  assert.ok(cargo90 > cargo7);
});

test('formatAdenAstTime returns formatted AST clock and localized date', () => {
  const sample = new Date('2026-12-12T09:15:30.000Z'); // 12:15:30 AST (UTC+3)
  const en = formatAdenAstTime(sample, 'en');
  const ar = formatAdenAstTime(sample, 'ar');

  assert.equal(en.timeText, '12:15:30');
  assert.equal(ar.timeText, '12:15:30');
  assert.ok(en.dateText.includes('2026'));
  assert.ok(ar.dateText.includes('2026'));
});
