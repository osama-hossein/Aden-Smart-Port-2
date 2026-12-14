import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAdenSeedDataset } from '../../lib/seedData';
import {
  buildTradeRelationshipTree,
  computeTraderPortalSummary,
  validateOrganizationInput,
} from './directoryLogic';

test('validateOrganizationInput rejects duplicate registration numbers and invalid emails', () => {
  const seed = buildAdenSeedDataset();

  const dupResult = validateOrganizationInput(
    {
      registrationNumber: 'ADN-CR-10482',
      nameEn: 'Duplicate Trading Co.',
      nameAr: 'شركة مكررة',
      countryCode: 'YE',
      primaryContactName: 'Ali',
      primaryContactEmail: 'ali@test.sim',
      creditLimitUsd: 10000,
    },
    seed.organizations
  );
  assert.equal(dupResult.valid, false);
  assert.ok(dupResult.errors.some((e) => e.en.includes('already exists')));

  const badEmailResult = validateOrganizationInput(
    {
      registrationNumber: 'ADN-CR-99999',
      nameEn: 'Aden Logistics Hub',
      nameAr: 'مركز عدن للخدمات اللوجستية',
      countryCode: 'YE',
      primaryContactName: 'Saleh',
      primaryContactEmail: 'not-an-email',
      creditLimitUsd: 50000,
    },
    seed.organizations
  );
  assert.equal(badEmailResult.valid, false);
  assert.ok(badEmailResult.errors.some((e) => e.en.includes('email')));
});

test('buildTradeRelationshipTree produces Vessel -> Voyage -> Manifest -> Shipment -> Importer -> Cargo tree', () => {
  const seed = buildAdenSeedDataset();
  const fullTree = buildTradeRelationshipTree(seed);

  assert.ok(fullTree.length >= 2);
  const firstVessel = fullTree[0];
  assert.ok(firstVessel.voyages.length >= 1);
  const firstVoyage = firstVessel.voyages[0];
  assert.ok(firstVoyage.manifests.length >= 1);
  const firstManifest = firstVoyage.manifests[0];
  assert.ok(firstManifest.shipments.length >= 1);
  assert.ok(firstManifest.shipments[0].importerNameEn.length > 0);
  assert.ok(firstManifest.shipments[0].cargoBranch.cargoItems.length >= 1);

  // Scoped tree for Saba Medical must contain only Saba's shipment
  const sabaTree = buildTradeRelationshipTree(seed, { organizationId: 'org-saba-pharma' });
  const sabaShipments = sabaTree.flatMap((v) =>
    v.voyages.flatMap((voy) => voy.manifests.flatMap((m) => m.shipments))
  );
  assert.equal(sabaShipments.length, 1);
  assert.equal(sabaShipments[0].shipment.consigneeOrgId, 'org-saba-pharma');
});

test('computeTraderPortalSummary isolates trader shipments, documents, and payables strictly', () => {
  const seed = buildAdenSeedDataset();
  const summary = computeTraderPortalSummary('org-redsea-trading', seed);

  assert.equal(summary.organization?.id, 'org-redsea-trading');
  assert.equal(summary.shipments.length, 2);
  assert.ok(summary.shipments.every((s) => s.consigneeOrgId === 'org-redsea-trading'));
  assert.ok(summary.documents.every((d) => d.organizationId === 'org-redsea-trading'));
  assert.ok(summary.clearanceWorkflows.every((c) => c.consigneeOrgId === 'org-redsea-trading'));
  assert.equal(summary.totalPayableUsd, 18445);
  assert.ok(summary.notifications.length >= 2);
});
