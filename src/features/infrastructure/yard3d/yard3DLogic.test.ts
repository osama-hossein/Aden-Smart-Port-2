import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAdenSeedDataset } from '../../../lib/seedData';
import {
  buildPortYard3DModel,
  CARGO_BUCKET_META,
  computeStorageDays,
  formatStorageDuration,
  getYardItemColorHex,
  YARD_CLEARANCE_META,
} from './yard3DLogic';

test('buildPortYard3DModel maps ACT Blocks A-F, Maalla warehouses/silos, Oil Harbor, and real DB land containers accurately', () => {
  const seed = buildAdenSeedDataset();
  const model = buildPortYard3DModel({
    terminals: seed.terminals,
    warehouses: seed.warehouses,
    containers: seed.containers,
    shipments: seed.shipments,
    cargoItems: seed.cargoItems,
    clearanceWorkflows: seed.clearanceWorkflows,
    organizations: seed.organizations,
    isPublicMasked: false,
  });

  // All 6 designated stacking blocks A–F must exist
  assert.deepEqual(
    model.blocks.map((b) => b.code),
    ['A', 'B', 'C', 'D', 'E', 'F']
  );

  // All three terminals must have stored cargo items
  assert.ok(model.stats.byTerminal.ACT >= 60, 'ACT Container Terminal should have stacked yard containers');
  assert.ok(model.stats.byTerminal.MW >= 15, 'Maalla Terminal should have Block F + Shed 3 + Silo lots');
  assert.ok(model.stats.byTerminal.OH >= 4, 'Oil Harbor should have liquid/hazmat tank lots');
  assert.ok(model.stats.containerCount > 80);
  assert.ok(model.stats.warehouseBulkCount >= 12);

  // Real land-side DB containers must be placed in their assigned blocks
  const mscu = model.items.find((i) => i.referenceCode === 'MSCU4829104');
  assert.ok(mscu, 'MSCU4829104 (in_yard) must appear in the 3D yard');
  assert.equal(mscu.blockCode, 'Block C');
  assert.equal(mscu.isTrackedDbRecord, true);
  assert.equal(mscu.isOwnerMasked, false);
  assert.equal(mscu.billOfLadingNumber, 'BL-MSK-ADN-260881');
  assert.equal(mscu.importerNameEn, 'Red Sea Trading & Imports Co.');
  assert.equal(mscu.cargoBucket, 'refrigerated_food');

  const cmau = model.items.find((i) => i.referenceCode === 'CMAU9102847');
  assert.ok(cmau, 'CMAU9102847 (cleared) must appear in Block C');
  assert.equal(cmau.clearanceBucket, 'cleared_ready');

  const maeu = model.items.find((i) => i.referenceCode === 'MAEU7710293');
  assert.ok(maeu, 'MAEU7710293 (customs_hold) must appear in Block A');
  assert.equal(maeu.blockCode, 'Block A');
  assert.equal(maeu.clearanceBucket, 'in_yard_inspection');

  // Container still on vessel (MSKU3349182) must NOT appear in the land yard
  assert.equal(
    model.items.some((i) => i.referenceCode === 'MSKU3349182'),
    false,
    'on_vessel container must not be placed in land yard'
  );

  // Bulk grain shipment in Ma'alla Grain Silo Complex
  const wheatLot = model.items.find((i) => i.id === 'crg-04');
  assert.ok(wheatLot, 'Real DB bulk wheat cargo item crg-04 must be mapped in MW-SILO-A');
  assert.equal(wheatLot.terminalCode, 'MW');
  assert.equal(wheatLot.warehouseCode, 'MW-SILO-A');

  // Verify every item has finite 3D coordinates and no overlapping identical positions
  const seenPos = new Set<string>();
  for (const item of model.items) {
    assert.ok(item.position.every((n) => Number.isFinite(n)), `finite coords for ${item.id}`);
    const key = item.position.join(',');
    assert.equal(seenPos.has(key), false, `duplicate 3D position ${key} for ${item.id}`);
    seenPos.add(key);
  }
});

test('Color-coding toggle resolves exact colors for all 4 Cargo Categories and both Customs Clearance Statuses', () => {
  const seed = buildAdenSeedDataset();
  const model = buildPortYard3DModel({
    terminals: seed.terminals,
    warehouses: seed.warehouses,
    containers: seed.containers,
    shipments: seed.shipments,
    cargoItems: seed.cargoItems,
    clearanceWorkflows: seed.clearanceWorkflows,
    organizations: seed.organizations,
  });

  const categoriesPresent = new Set(model.items.map((i) => i.cargoBucket));
  assert.ok(categoriesPresent.has('refrigerated_food'), 'Blue Food/Refrigerated present');
  assert.ok(categoriesPresent.has('hazardous_chemicals'), 'Red Hazardous/Chemicals present');
  assert.ok(categoriesPresent.has('electronics_machinery'), 'Emerald Electronics/Machinery present');
  assert.ok(categoriesPresent.has('general_construction'), 'Amber General/Construction present');

  const clearedItem = model.items.find((i) => i.clearanceBucket === 'cleared_ready');
  const inspectionItem = model.items.find((i) => i.clearanceBucket === 'in_yard_inspection');
  assert.ok(clearedItem && inspectionItem);

  assert.equal(
    getYardItemColorHex(clearedItem, 'clearance'),
    YARD_CLEARANCE_META.cleared_ready.colorHex
  );
  assert.equal(
    getYardItemColorHex(inspectionItem, 'clearance'),
    YARD_CLEARANCE_META.in_yard_inspection.colorHex
  );
  assert.equal(
    getYardItemColorHex(clearedItem, 'category'),
    CARGO_BUCKET_META[clearedItem.cargoBucket].colorHex
  );
});

test('RBAC masking enforces Public Portal redaction and Trader organization scoping', () => {
  const seed = buildAdenSeedDataset();

  // 1. Public Visitor / Public Safe mode: ALL owners & B/Ls must be masked
  const publicModel = buildPortYard3DModel({
    terminals: seed.terminals,
    warehouses: seed.warehouses,
    containers: seed.containers,
    shipments: seed.shipments,
    cargoItems: seed.cargoItems,
    clearanceWorkflows: seed.clearanceWorkflows,
    organizations: seed.organizations,
    isPublicMasked: true,
  });

  for (const item of publicModel.items) {
    assert.equal(item.isOwnerMasked, true);
    assert.equal(item.importerNameEn, undefined);
    assert.equal(item.importerNameAr, undefined);
    assert.equal(item.billOfLadingNumber, undefined);
    assert.equal(item.shipmentRef, undefined);
  }

  // 2. Trader Importer (Red Sea Trading): sees own containers, masks other orgs (e.g., Saba Pharma)
  const traderModel = buildPortYard3DModel({
    terminals: seed.terminals,
    warehouses: seed.warehouses,
    containers: seed.containers,
    shipments: seed.shipments,
    cargoItems: seed.cargoItems,
    clearanceWorkflows: seed.clearanceWorkflows,
    organizations: seed.organizations,
    isPublicMasked: false,
    viewerOrgId: 'org-redsea-trading',
  });

  const ownContainer = traderModel.items.find((i) => i.referenceCode === 'MSCU4829104');
  assert.ok(ownContainer);
  assert.equal(ownContainer.isOwnerMasked, false);
  assert.equal(ownContainer.importerNameEn, 'Red Sea Trading & Imports Co.');
  assert.equal(ownContainer.billOfLadingNumber, 'BL-MSK-ADN-260881');
  assert.equal(ownContainer.shipmentRef, 'SHP-ADN-2601');

  const otherOrgContainer = traderModel.items.find((i) => i.referenceCode === 'CMAU9102847');
  assert.ok(otherOrgContainer);
  assert.equal(otherOrgContainer.isOwnerMasked, true);
  assert.equal(otherOrgContainer.ownerMaskReason, 'other_organization');
  assert.equal(otherOrgContainer.importerNameEn, undefined);
  assert.equal(otherOrgContainer.billOfLadingNumber, undefined);
  assert.equal(otherOrgContainer.shipmentRef, undefined);
});

test('On-demand 3D interior cargo prop types & Shipment item counts bind accurately for filled and empty containers', () => {
  const seed = buildAdenSeedDataset();
  const model = buildPortYard3DModel({
    terminals: seed.terminals,
    warehouses: seed.warehouses,
    containers: seed.containers,
    shipments: seed.shipments,
    cargoItems: seed.cargoItems,
    clearanceWorkflows: seed.clearanceWorkflows,
    organizations: seed.organizations,
    isPublicMasked: false,
  });

  // All 5 procedural 3D interior cargo assemblies must be represented across the yard
  const propTypesPresent = new Set(model.items.map((i) => i.interiorPropType));
  assert.ok(propTypesPresent.has('vehicles'), 'Ro-Ro/Vehicles interior model present');
  assert.ok(propTypesPresent.has('pallets'), 'Food/Cold-Chain pallets interior model present');
  assert.ok(propTypesPresent.has('barrels'), 'Chemical/Hazmat drums interior model present');
  assert.ok(propTypesPresent.has('machinery_crates'), 'Electronics/Machinery skids interior model present');
  assert.ok(propTypesPresent.has('timber_crates'), 'General/Construction crates interior model present');

  // Active DB reefer container MSCU4829104 binds Shipment SHP-ADN-2601 & CargoItem quantity
  const mscu = model.items.find((i) => i.referenceCode === 'MSCU4829104');
  assert.ok(mscu);
  assert.equal(mscu.interiorPropType, 'pallets');
  assert.equal(mscu.itemCount, 1400);
  assert.equal(mscu.packageUnit, 'CARTONS');
  assert.equal(mscu.shipmentRef, 'SHP-ADN-2601');

  // Empty positioning container HLXU5582019 reports zero interior items
  const emptyUnit = model.items.find((i) => i.referenceCode === 'HLXU5582019');
  assert.ok(emptyUnit, 'Empty DB container HLXU5582019 should be present in yard');
  assert.equal(emptyUnit.itemCount, 0);
  assert.equal(emptyUnit.packageUnit, 'EMPTY');

  // Every non-empty yard item must have positive itemCount and non-empty packageUnit
  for (const item of model.items) {
    if (item.packageUnit !== 'EMPTY') {
      assert.ok(item.itemCount > 0, `${item.referenceCode} should have positive itemCount`);
    }
    assert.ok(item.packageUnit.length > 0, `${item.referenceCode} should have packageUnit`);
  }
});

test('Storage duration helpers and zone camera targets cover every terminal and warehouse', () => {
  const seed = buildAdenSeedDataset();
  const model = buildPortYard3DModel({
    terminals: seed.terminals,
    warehouses: seed.warehouses,
    containers: seed.containers,
    shipments: seed.shipments,
    cargoItems: seed.cargoItems,
    clearanceWorkflows: seed.clearanceWorkflows,
  });

  for (const key of ['all', 'ACT', 'MW', 'OH', 'wh-act-cy1', 'wh-act-rf1', 'wh-mw-shed1', 'wh-mw-silo']) {
    const focus = model.cameraTargets[key];
    assert.ok(focus, `Camera focus target must exist for ${key}`);
    assert.equal(focus.position.length, 3);
    assert.equal(focus.target.length, 3);
  }

  assert.equal(computeStorageDays('2026-12-09T09:00:00.000Z', 4), 4);
  assert.equal(computeStorageDays('2026-12-10T12:00:00.000Z', undefined, '2026-12-13T12:00:00.000Z'), 3);
  assert.equal(
    formatStorageDuration(4, (en) => en),
    '4 days (96 hrs)'
  );
  assert.equal(
    formatStorageDuration(4, (_en, ar) => ar),
    '4 أيام (96 ساعة)'
  );
});
