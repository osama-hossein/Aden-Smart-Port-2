import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildVessel3DModelData,
  CARGO_BUCKET_META,
  classifyCargoBucket,
  classifyClearanceBucket,
  CLEARANCE_BUCKET_META,
  getContainerColorHex,
  isContainerVisibleForTierSlice,
  resolveInteriorPropType,
} from './vessel3DLogic';
import type {
  CargoItem,
  ClearanceWorkflow,
  Container,
  Manifest,
  PortCall,
  Shipment,
  Vessel,
} from '../../../types/database';

const SAMPLE_VESSEL: Vessel = {
  id: 'vsl-test-01',
  imoNumber: '9821405',
  mmsi: '636019822',
  callSign: 'D5XY4',
  name: 'MV Aden Horizon (Sim)',
  nameAr: 'السفينة أفق عدن (محاكاة)',
  type: 'container',
  flagCountryCode: 'LR',
  flagCountryEn: 'Liberia',
  flagCountryAr: 'ليبيريا',
  carrierName: 'MSC Maritime Sim',
  grossTonnage: 48200,
  deadweightTonnage: 56400,
  teuCapacity: 4600,
  lengthOverallMeters: 262,
  beamMeters: 32.2,
  maxDraftMeters: 12.6,
  yearBuilt: 2019,
  status: 'cargo_ops',
  isPublicSchedule: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  isSimulated: true,
};

const SAMPLE_PORT_CALL: PortCall = {
  id: 'pc-test-01',
  callReference: 'ADN-PC-2601',
  voyageId: 'voy-test-01',
  voyageNumber: 'MSC-412E',
  vesselId: SAMPLE_VESSEL.id,
  vesselName: SAMPLE_VESSEL.name,
  vesselType: 'container',
  imoNumber: SAMPLE_VESSEL.imoNumber,
  terminalId: 'term-act',
  terminalCode: 'ACT',
  agentOrgId: 'org-agent-1',
  agentNameEn: 'Aden Maritime Agency',
  agentNameAr: 'وكالة عدن الملاحية',
  status: 'working_cargo',
  eta: '2026-06-01T06:00:00Z',
  etd: '2026-06-03T18:00:00Z',
  arrivalDraftMeters: 11.4,
  pilotRequired: true,
  tugsAssigned: 2,
  purpose: 'discharge_and_load',
  cargoToDischargeMt: 12000,
  cargoToLoadMt: 4000,
  containersToDischarge: 420,
  containersToLoad: 180,
  isPublicSchedule: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  isSimulated: true,
};

const SAMPLE_MANIFEST: Manifest = {
  id: 'mnf-test-01',
  manifestNumber: 'MNF-ADN-2601',
  portCallId: SAMPLE_PORT_CALL.id,
  voyageId: 'voy-test-01',
  vesselId: SAMPLE_VESSEL.id,
  vesselName: SAMPLE_VESSEL.name,
  agentOrgId: 'org-agent-1',
  direction: 'import',
  status: 'verified',
  totalShipments: 2,
  totalContainers: 2,
  totalPackages: 400,
  totalGrossWeightMt: 44,
  portOfLoadingCode: 'AEJEA',
  portOfDischargeCode: 'YEADE',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  isSimulated: true,
};

const SAMPLE_SHIPMENT: Shipment = {
  id: 'shp-test-01',
  shipmentRef: 'SHP-ADN-2601',
  billOfLadingNumber: 'BL-MSC-ADN-9910',
  manifestId: SAMPLE_MANIFEST.id,
  manifestNumber: SAMPLE_MANIFEST.manifestNumber,
  portCallId: SAMPLE_PORT_CALL.id,
  shipperName: 'Gulf Cold Logistics',
  importerOrgId: 'org-trader-a',
  importerNameEn: 'Red Sea Foods Co.',
  importerNameAr: 'شركة أغذية البحر الأحمر',
  consigneeOrgId: 'org-trader-a',
  consigneeNameEn: 'Red Sea Foods Co.',
  consigneeNameAr: 'شركة أغذية البحر الأحمر',
  direction: 'import',
  originPortCode: 'AEJEA',
  destinationPortCode: 'YEADE',
  totalPackages: 240,
  packageType: 'PALLETS',
  grossWeightMt: 24.5,
  declaredValueUsd: 185000,
  currency: 'USD',
  status: 'arrived',
  hasHazmat: false,
  hasReefer: true,
  containerCount: 1,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  isSimulated: true,
};

const SAMPLE_CONTAINER: Container = {
  id: 'cnt-test-01',
  containerNumber: 'MSCU4829104',
  isoType: '40RF',
  loadStatus: 'full',
  status: 'on_vessel',
  shipmentId: SAMPLE_SHIPMENT.id,
  manifestId: SAMPLE_MANIFEST.id,
  billOfLadingNumber: SAMPLE_SHIPMENT.billOfLadingNumber,
  portCallId: SAMPLE_PORT_CALL.id,
  vesselName: SAMPLE_VESSEL.name,
  tareWeightKg: 4800,
  grossWeightKg: 24500,
  isReefer: true,
  setTemperatureC: -18,
  currentTemperatureC: -17.9,
  isHazmat: false,
  consigneeOrgId: 'org-trader-a',
  dwellDays: 1,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  isSimulated: true,
};

const SAMPLE_CARGO: CargoItem = {
  id: 'crg-test-01',
  shipmentId: SAMPLE_SHIPMENT.id,
  billOfLadingNumber: SAMPLE_SHIPMENT.billOfLadingNumber,
  consigneeOrgId: 'org-trader-a',
  containerId: SAMPLE_CONTAINER.id,
  containerNumber: SAMPLE_CONTAINER.containerNumber,
  hsCode: '0207.14',
  descriptionEn: 'Frozen Poultry & Dairy Pallets',
  descriptionAr: 'دواجن وألبان مجمدة على طبليات',
  category: 'foodstuffs',
  quantity: 240,
  unit: 'PALLETS',
  grossWeightKg: 24500,
  netWeightKg: 19700,
  declaredValueUsd: 185000,
  isDangerousGoods: false,
  countryOfOriginCode: 'AE',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  isSimulated: true,
};

const SAMPLE_CLEARANCE: ClearanceWorkflow = {
  id: 'clr-test-01',
  referenceCode: 'CLR-2601',
  shipmentId: SAMPLE_SHIPMENT.id,
  billOfLadingNumber: SAMPLE_SHIPMENT.billOfLadingNumber,
  manifestId: SAMPLE_MANIFEST.id,
  consigneeOrgId: 'org-trader-a',
  consigneeNameEn: 'Red Sea Foods Co.',
  consigneeNameAr: 'شركة أغذية البحر الأحمر',
  status: 'on_hold',
  priority: 'perishable',
  currentStepKey: 'physical_inspection',
  steps: [],
  assessedDutiesUsd: 4200,
  portChargesUsd: 950,
  demurrageUsd: 0,
  totalPayableUsd: 5150,
  isPaid: false,
  holdReasonEn: 'Cold-chain veterinary certificate pending',
  holdReasonAr: 'بانتظار الشهادة البيطرية لسلسلة التبريد',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  isSimulated: true,
};

test('classifies cargo categories and clearance statuses into exact color buckets and interior props', () => {
  assert.equal(classifyCargoBucket('foodstuffs', true, false), 'refrigerated_food');
  assert.equal(classifyCargoBucket('chemicals', false, true), 'hazardous_chemicals');
  assert.equal(classifyCargoBucket('electronics', false, false), 'electronics_machinery');
  assert.equal(classifyCargoBucket('construction_materials', false, false), 'general_construction');

  assert.equal(resolveInteriorPropType('foodstuffs', 'refrigerated_food'), 'pallets');
  assert.equal(resolveInteriorPropType('chemicals', 'hazardous_chemicals'), 'barrels');
  assert.equal(resolveInteriorPropType('vehicles', 'electronics_machinery'), 'vehicles');
  assert.equal(resolveInteriorPropType('machinery', 'electronics_machinery'), 'machinery_crates');
  assert.equal(resolveInteriorPropType('construction_materials', 'general_construction'), 'timber_crates');

  assert.equal(classifyClearanceBucket('released'), 'cleared');
  assert.equal(classifyClearanceBucket('on_hold'), 'on_hold');
  assert.equal(classifyClearanceBucket('inspection_required'), 'inspection_payment');
  assert.equal(classifyClearanceBucket('document_review'), 'in_review');
});

test('maps vessel manifest into 3D Bay-Row-Tier slots and switches color modes accurately', () => {
  const model = buildVessel3DModelData({
    vessel: SAMPLE_VESSEL,
    voyages: [],
    portCalls: [SAMPLE_PORT_CALL],
    manifests: [SAMPLE_MANIFEST],
    shipments: [SAMPLE_SHIPMENT],
    containers: [SAMPLE_CONTAINER],
    cargoItems: [SAMPLE_CARGO],
    clearanceWorkflows: [SAMPLE_CLEARANCE],
    isPublicMasked: false,
  });

  assert.ok(model.containers.length > 20, 'Should generate dense Bay-Row-Tier container stacks');
  const tracked = model.containers.find((c) => c.containerNumber === 'MSCU4829104');
  assert.ok(tracked, 'Tracked DB container must appear in 3D model');
  assert.equal(tracked.cargoBucket, 'refrigerated_food');
  assert.equal(tracked.interiorPropType, 'pallets');
  assert.equal(tracked.importerNameEn, 'Red Sea Foods Co.');
  assert.equal(tracked.billOfLadingNumber, 'BL-MSC-ADN-9910');
  assert.equal(getContainerColorHex(tracked, 'category'), CARGO_BUCKET_META.refrigerated_food.colorHex);
  assert.equal(getContainerColorHex(tracked, 'clearance'), CLEARANCE_BUCKET_META.on_hold.colorHex);
});

test('enforces RBAC redaction for public visitors and non-owning traders', () => {
  const publicModel = buildVessel3DModelData({
    vessel: SAMPLE_VESSEL,
    voyages: [],
    portCalls: [SAMPLE_PORT_CALL],
    manifests: [SAMPLE_MANIFEST],
    shipments: [SAMPLE_SHIPMENT],
    containers: [SAMPLE_CONTAINER],
    cargoItems: [SAMPLE_CARGO],
    clearanceWorkflows: [SAMPLE_CLEARANCE],
    isPublicMasked: true,
  });

  const publicTracked = publicModel.containers.find((c) => c.containerNumber === 'MSCU4829104');
  assert.ok(publicTracked);
  assert.equal(publicTracked.isCommercialRedacted, true);
  assert.equal(publicTracked.importerNameEn, undefined);
  assert.equal(publicTracked.billOfLadingNumber, undefined);

  const otherTraderModel = buildVessel3DModelData({
    vessel: SAMPLE_VESSEL,
    voyages: [],
    portCalls: [SAMPLE_PORT_CALL],
    manifests: [SAMPLE_MANIFEST],
    shipments: [SAMPLE_SHIPMENT],
    containers: [SAMPLE_CONTAINER],
    cargoItems: [SAMPLE_CARGO],
    clearanceWorkflows: [SAMPLE_CLEARANCE],
    isPublicMasked: false,
    viewerOrgId: 'org-trader-b',
  });
  const otherTraderTracked = otherTraderModel.containers.find(
    (c) => c.containerNumber === 'MSCU4829104'
  );
  assert.ok(otherTraderTracked);
  assert.equal(otherTraderTracked.isCommercialRedacted, true);
  assert.equal(otherTraderTracked.importerNameEn, undefined);
});

test('tier slicer supports cumulative cutaway and single-tier isolation', () => {
  assert.equal(isContainerVisibleForTierSlice(0, 2, false), true);
  assert.equal(isContainerVisibleForTierSlice(2, 2, false), true);
  assert.equal(isContainerVisibleForTierSlice(3, 2, false), false);

  assert.equal(isContainerVisibleForTierSlice(1, 2, true), false);
  assert.equal(isContainerVisibleForTierSlice(2, 2, true), true);
  assert.equal(isContainerVisibleForTierSlice(3, 2, true), false);
});
