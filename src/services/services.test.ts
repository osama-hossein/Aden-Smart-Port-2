import test from 'node:test';
import assert from 'node:assert/strict';
import { UserRole, type Vessel } from '../types/database';
import {
  auditService,
  containersService,
  documentsService,
  organizationsService,
  PortServiceError,
  publicTrackingService,
  seedLocalSimulationStore,
  shipmentsService,
  vesselsService,
} from './index';

const SUPER_ADMIN_CTX = {
  role: UserRole.SUPER_ADMIN,
  userId: 'usr-super-01',
};

const TRADER_CTX = {
  role: UserRole.TRADER_IMPORTER,
  userId: 'usr-trader-08',
  organizationId: 'org-redsea-trading',
};

const PUBLIC_CTX = {
  role: UserRole.PUBLIC_VISITOR,
  userId: 'usr-public-09',
};

test('seedLocalSimulationStore populates all collections and returns counts', () => {
  const result = seedLocalSimulationStore(SUPER_ADMIN_CTX);
  assert.equal(result.target, 'simulation');
  assert.ok(result.totalRecords >= 40);
  assert.equal(result.counts.vessels, 5);
  assert.equal(result.counts.terminals, 3);
  assert.equal(result.counts.berths, 5);
  assert.equal(result.counts.shipments, 4);
});

test('vesselsService supports pagination, search, and CRUD', async () => {
  seedLocalSimulationStore(SUPER_ADMIN_CTX);

  const page1 = await vesselsService.list({
    session: SUPER_ADMIN_CTX,
    page: 1,
    pageSize: 2,
    sortBy: 'name',
    preferLocal: true,
  });
  assert.equal(page1.items.length, 2);
  assert.equal(page1.total, 5);
  assert.equal(page1.totalPages, 3);
  assert.equal(page1.hasNextPage, true);
  assert.equal(page1.hasPrevPage, false);

  const filtered = await vesselsService.list({
    session: SUPER_ADMIN_CTX,
    search: 'Maersk',
    preferLocal: true,
  });
  assert.equal(filtered.total, 1);
  assert.equal(filtered.items[0].imoNumber, '9481204');

  const newVessel: Vessel = {
    id: 'vsl-test-99',
    imoNumber: '9881234',
    mmsi: '473001122',
    callSign: '7OAD',
    name: 'MV Aden Star (Sim)',
    nameAr: 'سفينة نجمة عدن (محاكاة)',
    type: 'general_cargo',
    flagCountryCode: 'YE',
    flagCountryEn: 'Yemen',
    flagCountryAr: 'اليمن',
    carrierName: 'Aden Coastal Line (Sim)',
    grossTonnage: 12400,
    deadweightTonnage: 16200,
    lengthOverallMeters: 142,
    beamMeters: 22.5,
    maxDraftMeters: 8.4,
    yearBuilt: 2022,
    status: 'en_route',
    isPublicSchedule: true,
    createdAt: '2026-12-12T08:00:00.000Z',
    updatedAt: '2026-12-12T08:00:00.000Z',
    isSimulated: true,
  };

  await vesselsService.create(newVessel, SUPER_ADMIN_CTX, true);
  const fetched = await vesselsService.getById('vsl-test-99', SUPER_ADMIN_CTX, true);
  assert.equal(fetched.name, 'MV Aden Star (Sim)');

  const updated = await vesselsService.update(
    'vsl-test-99',
    { status: 'anchorage' },
    SUPER_ADMIN_CTX,
    true
  );
  assert.equal(updated.status, 'anchorage');

  await vesselsService.remove('vsl-test-99', SUPER_ADMIN_CTX, true);
  await assert.rejects(
    () => vesselsService.getById('vsl-test-99', SUPER_ADMIN_CTX, true),
    (err: unknown) => err instanceof PortServiceError && err.code === 'NOT_FOUND'
  );
});

test('shipmentsService & documentsService enforce Trader row-level isolation', async () => {
  seedLocalSimulationStore(SUPER_ADMIN_CTX);

  const traderShipments = await shipmentsService.list({
    session: TRADER_CTX,
    preferLocal: true,
  });
  assert.equal(traderShipments.total, 2);
  assert.ok(
    traderShipments.items.every((s) => s.consigneeOrgId === 'org-redsea-trading')
  );

  await assert.rejects(
    () => shipmentsService.getById('shp-alrashed-01', TRADER_CTX, true),
    (err: unknown) => err instanceof PortServiceError && err.code === 'PERMISSION_DENIED'
  );

  const traderDocs = await documentsService.list({
    session: TRADER_CTX,
    preferLocal: true,
  });
  assert.equal(traderDocs.total, 2);
  assert.ok(traderDocs.items.every((d) => d.organizationId === 'org-redsea-trading'));

  const traderOrgs = await organizationsService.list({
    session: TRADER_CTX,
    preferLocal: true,
  });
  assert.equal(traderOrgs.total, 1);
  assert.equal(traderOrgs.items[0].id, 'org-redsea-trading');
});

test('Public Visitor only sees approved publicTracking & public schedule records', async () => {
  seedLocalSimulationStore(SUPER_ADMIN_CTX);

  const tracking = await publicTrackingService.list({
    session: PUBLIC_CTX,
    preferLocal: true,
  });
  assert.equal(tracking.total, 4);
  assert.ok(tracking.items.every((item) => item.publicTrackingApproved === true));

  const publicVessels = await vesselsService.list({
    session: PUBLIC_CTX,
    preferLocal: true,
  });
  assert.equal(publicVessels.total, 4); // excludes MT Aden Meridian (isPublicSchedule: false)

  const publicShipments = await shipmentsService.list({
    session: PUBLIC_CTX,
    preferLocal: true,
  });
  assert.equal(publicShipments.total, 0);

  const publicContainers = await containersService.list({
    session: PUBLIC_CTX,
    preferLocal: true,
  });
  assert.equal(publicContainers.total, 0);
});

test('auditService appends activity logs cleanly', async () => {
  seedLocalSimulationStore(SUPER_ADMIN_CTX);

  const created = await auditService.logActivity(
    {
      actorName: 'Tariq Al-Muqbel',
      action: 'export_data',
      entityType: 'manifest',
      entityId: 'mnf-26041',
      entityReference: 'MNF-ADN-26041',
      summaryEn: 'Exported manifest summary for shift handover.',
      summaryAr: 'تصدير ملخص المنافيست لتسليم المناوبة.',
    },
    SUPER_ADMIN_CTX,
    true
  );

  const logs = await auditService.list({
    session: SUPER_ADMIN_CTX,
    sortBy: 'timestamp',
    sortOrder: 'desc',
    preferLocal: true,
  });
  assert.ok(logs.total >= 5);
  assert.ok(logs.items.some((entry) => entry.id === created.id));
});
