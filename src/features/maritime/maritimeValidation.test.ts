import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAdenSeedDataset } from '../../lib/seedData';
import {
  getSeedPilotageLogsForPortCall,
  validateAndApplyWarehouseMovement,
  validateBerthAssignment,
  validateVesselInput,
} from './maritimeValidation';

const dataset = buildAdenSeedDataset();

test('validateVesselInput enforces 7-digit IMO format and uniqueness across fleet', () => {
  // Duplicate IMO of MV Maersk Aden (9481204)
  const dupErrors = validateVesselInput(
    {
      name: 'MV Duplicate Aden',
      imoNumber: '9481204',
      mmsi: '219018499',
      callSign: 'TEST1',
      type: 'container',
      flagCountryCode: 'DK',
      flagCountryEn: 'Denmark',
      flagCountryAr: 'الدنمارك',
      carrierName: 'Test Line',
      grossTonnage: 30000,
      deadweightTonnage: 40000,
      lengthOverallMeters: 210,
      beamMeters: 30,
      maxDraftMeters: 11,
      yearBuilt: 2022,
    },
    dataset.vessels
  );
  assert.ok(dupErrors.some((e) => e.code === 'IMO_DUPLICATE'));

  // Editing same vessel keeps its own IMO valid
  const editErrors = validateVesselInput(
    {
      name: 'MV Maersk Aden (Sim)',
      imoNumber: '9481204',
      mmsi: '219018442',
      callSign: 'OWKA2',
      type: 'container',
      flagCountryCode: 'DK',
      flagCountryEn: 'Denmark',
      flagCountryAr: 'الدنمارك',
      carrierName: 'Maersk Red Sea Corridor (Sim)',
      grossTonnage: 54200,
      deadweightTonnage: 62800,
      lengthOverallMeters: 266,
      beamMeters: 37.3,
      maxDraftMeters: 13.4,
      yearBuilt: 2019,
    },
    dataset.vessels,
    'vsl-maersk-aden'
  );
  assert.equal(editErrors.length, 0);

  // Invalid IMO length fails
  const fmtErrors = validateVesselInput(
    {
      name: 'MV Short IMO',
      imoNumber: '12345',
      mmsi: '219018499',
      callSign: 'TEST2',
      type: 'container',
      flagCountryCode: 'DK',
      flagCountryEn: 'Denmark',
      flagCountryAr: 'الدنمارك',
      carrierName: 'Test Line',
      grossTonnage: 30000,
      deadweightTonnage: 40000,
      lengthOverallMeters: 210,
      beamMeters: 30,
      maxDraftMeters: 11,
      yearBuilt: 2022,
    },
    dataset.vessels
  );
  assert.ok(fmtErrors.some((e) => e.code === 'IMO_FORMAT'));
});

test('validateBerthAssignment blocks LOA, draft, vessel type, and overlapping time slots', () => {
  const mscVessel = dataset.vessels.find((v) => v.id === 'vsl-msc-mandab')!; // 294m LOA, 14.2m draft, container
  const mwBerth2 = dataset.berths.find((b) => b.id === 'berth-mw-2')!; // 205m max LOA, 10.8m max draft, general_cargo/roro
  const actBerth1 = dataset.berths.find((b) => b.id === 'berth-act-1')!; // Occupied by pc-2601 (04:00 Dec 12 -> 04:00 Dec 13)
  const actBerth2 = dataset.berths.find((b) => b.id === 'berth-act-2')!; // Reserved by pc-2602 (15:30 Dec 12 -> 20:00 Dec 13)

  // 1. LOA, Draft, and Type violations on MW-B2
  const physFail = validateBerthAssignment({
    berth: mwBerth2,
    vessel: mscVessel,
    windowStartIso: '2026-12-14T08:00:00.000Z',
    windowEndIso: '2026-12-15T08:00:00.000Z',
    existingPortCalls: dataset.portCalls,
  });
  assert.equal(physFail.valid, false);
  assert.ok(physFail.errors.some((e) => e.code === 'LOA_EXCEEDS_LIMIT'));
  assert.ok(physFail.errors.some((e) => e.code === 'DRAFT_EXCEEDS_LIMIT'));
  assert.ok(physFail.errors.some((e) => e.code === 'VESSEL_TYPE_INCOMPATIBLE'));

  // 2. Overlapping time window on ACT-B1 (overlaps pc-2601)
  const overlapFail = validateBerthAssignment({
    berth: actBerth1,
    vessel: mscVessel,
    windowStartIso: '2026-12-12T18:00:00.000Z',
    windowEndIso: '2026-12-13T10:00:00.000Z',
    existingPortCalls: dataset.portCalls,
  });
  assert.equal(overlapFail.valid, false);
  assert.ok(overlapFail.errors.some((e) => e.code === 'TIME_SLOT_OVERLAP'));

  // 3. Non-overlapping future slot on ACT-B2 passes cleanly
  const validFuture = validateBerthAssignment({
    berth: actBerth2,
    vessel: mscVessel,
    windowStartIso: '2026-12-14T00:00:00.000Z',
    windowEndIso: '2026-12-14T22:00:00.000Z',
    existingPortCalls: dataset.portCalls,
  });
  assert.equal(validFuture.valid, true);
  assert.equal(validFuture.errors.length, 0);

  // 4. Editing same port call ignores itself for overlap
  const pc2601 = dataset.portCalls.find((p) => p.id === 'pc-2601')!;
  const maerskVessel = dataset.vessels.find((v) => v.id === 'vsl-maersk-aden')!;
  const selfEdit = validateBerthAssignment({
    berth: actBerth1,
    vessel: maerskVessel,
    arrivalDraftMeters: pc2601.arrivalDraftMeters,
    windowStartIso: pc2601.eta,
    windowEndIso: pc2601.etd,
    existingPortCalls: dataset.portCalls,
    ignorePortCallId: pc2601.id,
  });
  assert.equal(selfEdit.valid, true);
});

test('validateAndApplyWarehouseMovement updates usedCapacity, detects congestion, and prevents overfill/underflow', () => {
  const coldBlock = dataset.warehouses.find((w) => w.id === 'wh-act-rf1')!; // 318 / 420 TEU

  // Inbound exceeding remaining capacity (102 TEU left)
  const overfill = validateAndApplyWarehouseMovement({
    warehouse: coldBlock,
    direction: 'inbound',
    quantity: 120,
    referenceNumber: 'GP-26-091',
    cargoSummaryEn: 'Reefer discharge batch',
    cargoSummaryAr: 'دفعة حاويات مبردة',
    operatorName: 'Samir Al-Haddad',
  });
  assert.equal(overfill.valid, false);
  assert.ok(overfill.errors.some((e) => e.code === 'CAPACITY_EXCEEDED'));

  // Inbound pushing utilization >= 90% triggers congested status
  const nearFull = validateAndApplyWarehouseMovement({
    warehouse: coldBlock,
    direction: 'inbound',
    quantity: 70,
    referenceNumber: 'GP-26-092',
    cargoSummaryEn: 'Cold chain pharmaceuticals batch',
    cargoSummaryAr: 'دفعة أدوية مبردة',
    operatorName: 'Samir Al-Haddad',
  });
  assert.equal(nearFull.valid, true);
  assert.equal(nearFull.nextUsedCapacity, 388);
  assert.equal(nearFull.nextStatus, 'congested');
  assert.ok(nearFull.movement);

  // Outbound exceeding current stock
  const underflow = validateAndApplyWarehouseMovement({
    warehouse: coldBlock,
    direction: 'outbound',
    quantity: 500,
    referenceNumber: 'GP-26-093',
    cargoSummaryEn: 'Gate out',
    cargoSummaryAr: 'خروج',
    operatorName: 'Samir Al-Haddad',
  });
  assert.equal(underflow.valid, false);
  assert.ok(underflow.errors.some((e) => e.code === 'INSUFFICIENT_STOCK'));
});

test('getSeedPilotageLogsForPortCall generates ordered pilotage timeline for active port calls', () => {
  const pc = dataset.portCalls.find((p) => p.id === 'pc-2601')!;
  const logs = getSeedPilotageLogsForPortCall(pc);
  assert.ok(logs.length >= 3);
  assert.ok(logs.some((l) => l.eventType === 'pilot_boarded'));
  assert.ok(logs.some((l) => l.eventType === 'all_fast'));
});
