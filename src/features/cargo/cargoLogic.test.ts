import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAdenSeedDataset } from '../../lib/seedData';
import {
  buildNineStepLifecycle,
  buildVoyageRoutePolylines,
  recomputeManifestTotals,
  recomputeShipmentContainerCount,
  resolveTrackingLookup,
  sanitizeTrackingResultForPublic,
  validateContainerInput,
  validateManifestInput,
  validateShipmentInput,
} from './cargoLogic';

const seed = buildAdenSeedDataset();

test('validateManifestInput rejects duplicate manifest numbers and invalid UN/LOCODEs', () => {
  const dup = validateManifestInput(
    {
      manifestNumber: 'MNF-ADN-26041',
      portCallId: 'pc-2601',
      voyageId: 'voy-2601',
      vesselId: 'vsl-maersk-aden',
      portOfLoadingCode: 'AEJEA',
      portOfDischargeCode: 'YEADE',
    },
    seed.manifests
  );
  assert.equal(dup.valid, false);
  assert.ok(dup.errors.some((e) => e.en.includes('already exists')));

  const badLocode = validateManifestInput(
    {
      manifestNumber: 'MNF-ADN-29999',
      portCallId: 'pc-2601',
      voyageId: 'voy-2601',
      vesselId: 'vsl-maersk-aden',
      portOfLoadingCode: 'DXB',
      portOfDischargeCode: 'YEADE',
    },
    seed.manifests
  );
  assert.equal(badLocode.valid, false);

  const ok = validateManifestInput(
    {
      manifestNumber: 'MNF-ADN-29999',
      portCallId: 'pc-2601',
      voyageId: 'voy-2601',
      vesselId: 'vsl-maersk-aden',
      portOfLoadingCode: 'AEJEA',
      portOfDischargeCode: 'YEADE',
    },
    seed.manifests
  );
  assert.equal(ok.valid, true);
});

test('validateShipmentInput enforces unique B/L and separated 5 commercial/operational parties', () => {
  const missingParties = validateShipmentInput(
    {
      shipmentRef: 'SHP-ADN-2999',
      billOfLadingNumber: 'BL-NEW-99991',
      manifestId: 'mnf-26041',
      importerNameEn: 'Red Sea Trading',
      consigneeNameEn: 'Red Sea Division',
      notifyPartyName: '',
      shippingAgentNameEn: 'Aden Gulf Agencies',
      finalBuyerNameEn: '',
      totalPackages: 100,
      grossWeightMt: 12.5,
      declaredValueUsd: 50000,
    },
    seed.shipments
  );
  assert.equal(missingParties.valid, false);
  assert.equal(missingParties.errors.length, 2);

  const dupBl = validateShipmentInput(
    {
      shipmentRef: 'SHP-ADN-2999',
      billOfLadingNumber: 'BL-MSK-ADN-260881',
      manifestId: 'mnf-26041',
      importerNameEn: 'Red Sea Trading',
      consigneeNameEn: 'Red Sea Division',
      notifyPartyName: 'Al-Mansoora Desk',
      shippingAgentNameEn: 'Aden Gulf Agencies',
      finalBuyerNameEn: 'Crater Power Corp',
      totalPackages: 100,
      grossWeightMt: 12.5,
      declaredValueUsd: 50000,
    },
    seed.shipments
  );
  assert.equal(dupBl.valid, false);
  assert.ok(dupBl.errors.some((e) => e.en.includes('already registered')));

  const valid = validateShipmentInput(
    {
      shipmentRef: 'SHP-ADN-2999',
      billOfLadingNumber: 'BL-NEW-99991',
      manifestId: 'mnf-26041',
      importerNameEn: 'Red Sea Trading',
      consigneeNameEn: 'Red Sea Division',
      notifyPartyName: 'Al-Mansoora Desk',
      shippingAgentNameEn: 'Aden Gulf Agencies',
      finalBuyerNameEn: 'Crater Power Corp',
      totalPackages: 100,
      grossWeightMt: 12.5,
      declaredValueUsd: 50000,
    },
    seed.shipments
  );
  assert.equal(valid.valid, true);
});

test('validateContainerInput checks ISO 6346 format, uniqueness, and gross >= tare', () => {
  const badIso = validateContainerInput(
    {
      containerNumber: 'MSC1234',
      tareWeightKg: 3800,
      grossWeightKg: 21000,
      isReefer: false,
    },
    seed.containers
  );
  assert.equal(badIso.valid, false);

  const dupIso = validateContainerInput(
    {
      containerNumber: 'MSCU4829104',
      tareWeightKg: 4800,
      grossWeightKg: 31200,
      isReefer: true,
      setTemperatureC: -18,
    },
    seed.containers
  );
  assert.equal(dupIso.valid, false);

  const badWeight = validateContainerInput(
    {
      containerNumber: 'MSCU9998881',
      tareWeightKg: 4800,
      grossWeightKg: 3000,
      isReefer: false,
    },
    seed.containers
  );
  assert.equal(badWeight.valid, false);

  const validReefer = validateContainerInput(
    {
      containerNumber: 'MSCU9998881',
      tareWeightKg: 4800,
      grossWeightKg: 24500,
      isReefer: true,
      setTemperatureC: -20,
    },
    seed.containers
  );
  assert.equal(validReefer.valid, true);
});

test('recomputeManifestTotals and recomputeShipmentContainerCount preserve transactional integrity', () => {
  const mnf1 = seed.manifests[0];
  const totals = recomputeManifestTotals(mnf1, seed.shipments, seed.containers);
  assert.equal(totals.totalShipments, 2);
  assert.equal(totals.totalContainers, 3);
  assert.equal(totals.totalPackages, 3420);
  assert.equal(totals.totalGrossWeightMt, 108.4);

  assert.equal(recomputeShipmentContainerCount('shp-redsea-01', seed.containers), 2);
  assert.equal(recomputeShipmentContainerCount('shp-alrashed-01', seed.containers), 0);
});

test('buildVoyageRoutePolylines builds valid coordinate chains ending in Aden', () => {
  const routes = buildVoyageRoutePolylines(
    seed.voyages,
    seed.portCalls,
    seed.vessels,
    seed.terminals
  );
  assert.equal(routes.length, seed.voyages.length);
  const voy1 = routes.find((r) => r.voyageId === 'voy-2601');
  assert.ok(voy1);
  assert.ok(voy1.coordinates.length >= 3);
  const lastPoint = voy1.coordinates[voy1.coordinates.length - 1];
  assert.ok(Math.abs(lastPoint[0] - 12.79) < 0.05);
});

test('resolveTrackingLookup matches B/L, ShipmentRef, and Container ISO and produces 9-step timeline', () => {
  const ctx = {
    shipments: seed.shipments,
    containers: seed.containers,
    manifests: seed.manifests,
    cargoItems: seed.cargoItems,
    portCalls: seed.portCalls,
    voyages: seed.voyages,
    vessels: seed.vessels,
    terminals: seed.terminals,
    berths: seed.berths,
    clearanceWorkflows: seed.clearanceWorkflows,
    publicTracking: seed.publicTracking,
  };

  const byBl = resolveTrackingLookup('BL-MSK-ADN-260881', ctx);
  assert.ok(byBl);
  assert.equal(byBl.matchedBy, 'bill_of_lading');
  assert.equal(byBl.timeline.length, 9);
  assert.equal(byBl.timeline[6].state, 'hold');

  const byRef = resolveTrackingLookup('SHP-ADN-2603', ctx);
  assert.ok(byRef);
  assert.equal(byRef.matchedBy, 'shipment_ref');
  assert.equal(byRef.timeline[7].state, 'active');

  const byIso = resolveTrackingLookup('MSCU4829104', ctx);
  assert.ok(byIso);
  assert.equal(byIso.matchedBy, 'container');
  assert.equal(byIso.shipment?.billOfLadingNumber, 'BL-MSK-ADN-260881');

  const deliveredTimeline = buildNineStepLifecycle({
    shipment: { ...seed.shipments[0], status: 'delivered' },
  });
  assert.equal(deliveredTimeline.length, 9);
  assert.ok(deliveredTimeline.every((step) => step.state === 'completed'));
});

test('sanitizeTrackingResultForPublic strips sensitive trader/commercial fields', () => {
  const ctx = {
    shipments: seed.shipments,
    containers: seed.containers,
    manifests: seed.manifests,
    cargoItems: seed.cargoItems,
    portCalls: seed.portCalls,
    voyages: seed.voyages,
    vessels: seed.vessels,
    terminals: seed.terminals,
    berths: seed.berths,
    clearanceWorkflows: seed.clearanceWorkflows,
    publicTracking: seed.publicTracking,
  };

  const full = resolveTrackingLookup('BL-MSK-ADN-260881', ctx);
  assert.ok(full);
  const safe = sanitizeTrackingResultForPublic(full);
  const serialized = JSON.stringify(safe);

  assert.equal(safe.isPublicSafe, true);
  assert.equal(safe.timeline.length, 9);
  assert.ok(!serialized.includes('Red Sea Trading'));
  assert.ok(!serialized.includes('Al-Mansoora'));
  assert.ok(!serialized.includes('Aden Cold Distribution'));
  assert.ok(!serialized.includes('194000'));
  assert.ok(!serialized.includes('SL-992014'));
});
