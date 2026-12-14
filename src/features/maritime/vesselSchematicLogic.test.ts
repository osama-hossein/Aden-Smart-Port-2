import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildAdenSeedDataset } from '../../lib/seedData';
import {
  buildVesselSchematicModel,
  formatBayRowTierCode,
  getRowSideLabel,
} from './vesselSchematicLogic';

describe('vesselSchematicLogic', () => {
  const dataset = buildAdenSeedDataset();

  it('formats Bay-Row-Tier coordinates and classifies Port/Starboard rows per ISO standard', () => {
    assert.equal(formatBayRowTierCode('3', '2', '84'), '03-02-84');
    assert.equal(getRowSideLabel('02'), 'port');
    assert.equal(getRowSideLabel('06'), 'port');
    assert.equal(getRowSideLabel('01'), 'starboard');
    assert.equal(getRowSideLabel('05'), 'starboard');
  });

  it('maps MV Maersk Aden systems, bays, and exact tracked containers to Shipment, Manifest, and Clearance', () => {
    const vessel = dataset.vessels.find((v) => v.id === 'vsl-maersk-aden')!;
    const model = buildVesselSchematicModel({
      vessel,
      voyages: dataset.voyages,
      portCalls: dataset.portCalls,
      manifests: dataset.manifests,
      shipments: dataset.shipments,
      containers: dataset.containers,
      cargoItems: dataset.cargoItems,
      clearanceWorkflows: dataset.clearanceWorkflows,
    });

    assert.equal(model.mode, 'container');
    assert.ok(model.machineryZones.some((z) => z.id === 'mach-main-engine'));
    assert.ok(model.machineryZones.some((z) => z.id === 'mach-aux-power'));
    assert.ok(model.machineryZones.some((z) => z.id === 'mach-bow-thruster'));
    assert.equal(model.bays.length, 7);

    // Tracked containers from seedData must be mapped with exact Bay-Row-Tier coordinates and linked IDs
    const mscu = model.containerSlots.find((s) => s.containerNumber === 'MSCU4829104');
    assert.ok(mscu, 'MSCU4829104 should be mapped on MV Maersk Aden');
    assert.equal(mscu.isTrackedDbRecord, true);
    assert.match(mscu.coordinate.code, /^\d{2}-\d{2}-\d{2}$/);
    assert.equal(mscu.shipmentId, 'shp-redsea-01');
    assert.equal(mscu.billOfLadingNumber, 'BL-MSK-ADN-260881');
    assert.equal(mscu.manifestId, 'mnf-26041');
    assert.equal(mscu.manifestNumber, 'MNF-ADN-26041');
    assert.equal(mscu.clearanceStatus, 'on_hold');
    assert.equal(mscu.originPortCode, 'AEJEA');
    assert.equal(mscu.destinationPortCode, 'YEADE');

    const cmau = model.containerSlots.find((s) => s.containerNumber === 'CMAU9102847');
    assert.ok(cmau);
    assert.equal(cmau.shipmentId, 'shp-saba-01');
    assert.equal(cmau.clearanceStatus, 'approved');
    assert.ok(model.stability.totalCargoMt > 500);
    assert.ok(model.stability.gmMeters > 0.2);
  });

  it('recalculates longitudinal LCG, trim, transverse TCG, and heel when containers or ballast shift', () => {
    const vessel = dataset.vessels.find((v) => v.id === 'vsl-maersk-aden')!;
    const baseModel = buildVesselSchematicModel({
      vessel,
      voyages: dataset.voyages,
      portCalls: dataset.portCalls,
      manifests: dataset.manifests,
      shipments: dataset.shipments,
      containers: dataset.containers,
      cargoItems: dataset.cargoItems,
      clearanceWorkflows: dataset.clearanceWorkflows,
    });

    // Shift heavy tracked container MSCU4829104 forward to Bay 01 & starboard Row 05
    const shiftedModel = buildVesselSchematicModel({
      vessel,
      voyages: dataset.voyages,
      portCalls: dataset.portCalls,
      manifests: dataset.manifests,
      shipments: dataset.shipments,
      containers: dataset.containers,
      cargoItems: dataset.cargoItems,
      clearanceWorkflows: dataset.clearanceWorkflows,
      slotCoordinateOverrides: {
        'cnt-mscu-4829104': {
          bay: '01',
          row: '05',
          tier: '84',
          code: '01-05-84',
          level: 'deck',
        },
      },
      ballastOverrides: {
        fwdBallastFactor: 1.4,
        aftBallastFactor: 0.4,
      },
    });

    assert.ok(
      shiftedModel.stability.lcgFromMidshipMeters > baseModel.stability.lcgFromMidshipMeters,
      'Moving cargo & ballast forward must shift LCG toward bow'
    );
    assert.ok(
      shiftedModel.stability.trimMeters > baseModel.stability.trimMeters,
      'Moving mass forward must increase bow-down trim'
    );
    assert.ok(
      shiftedModel.stability.tcgMeters > baseModel.stability.tcgMeters,
      'Moving a container from port Row 02 to starboard Row 05 must shift TCG positive'
    );

    // Discharging a container reduces total cargo mass
    const dischargedModel = buildVesselSchematicModel({
      vessel,
      voyages: dataset.voyages,
      portCalls: dataset.portCalls,
      manifests: dataset.manifests,
      shipments: dataset.shipments,
      containers: dataset.containers,
      cargoItems: dataset.cargoItems,
      clearanceWorkflows: dataset.clearanceWorkflows,
      slotDischargedOverrides: {
        'cnt-mscu-4829104': true,
      },
    });

    assert.ok(
      dischargedModel.stability.totalCargoMt < baseModel.stability.totalCargoMt,
      'Discharging a container must reduce onboard cargo tonnage'
    );
  });

  it('adapts schematic topology for Bulk Carriers and Oil Tankers', () => {
    const bulkVessel = dataset.vessels.find((v) => v.id === 'vsl-hadhramaut-grain')!;
    const bulkModel = buildVesselSchematicModel({
      vessel: bulkVessel,
      voyages: dataset.voyages,
      portCalls: dataset.portCalls,
      manifests: dataset.manifests,
      shipments: dataset.shipments,
      containers: dataset.containers,
      cargoItems: dataset.cargoItems,
      clearanceWorkflows: dataset.clearanceWorkflows,
    });
    assert.equal(bulkModel.mode, 'bulk_carrier');
    assert.equal(bulkModel.bulkOrTankSlots.length, 5);
    assert.equal(bulkModel.bulkOrTankSlots[0].billOfLadingNumber, 'BL-ABC-ADN-260705');
    assert.equal(bulkModel.stability.totalCargoMt, 18500);

    const tankerVessel = dataset.vessels.find((v) => v.id === 'vsl-aden-meridian')!;
    const tankerModel = buildVesselSchematicModel({
      vessel: tankerVessel,
      voyages: dataset.voyages,
      portCalls: dataset.portCalls,
      manifests: dataset.manifests,
      shipments: dataset.shipments,
      containers: dataset.containers,
      cargoItems: dataset.cargoItems,
      clearanceWorkflows: dataset.clearanceWorkflows,
    });
    assert.equal(tankerModel.mode, 'oil_tanker');
    assert.equal(tankerModel.bulkOrTankSlots.length, 8);
    assert.ok(tankerModel.machineryZones.some((z) => z.category === 'pumproom'));
  });

  it('enforces public-safe commercial redaction when isPublicMasked is true', () => {
    const vessel = dataset.vessels.find((v) => v.id === 'vsl-maersk-aden')!;
    const publicModel = buildVesselSchematicModel({
      vessel,
      voyages: dataset.voyages,
      portCalls: dataset.portCalls,
      manifests: dataset.manifests,
      shipments: dataset.shipments,
      containers: dataset.containers,
      cargoItems: dataset.cargoItems,
      clearanceWorkflows: dataset.clearanceWorkflows,
      isPublicMasked: true,
    });

    const mscu = publicModel.containerSlots.find((s) => s.containerNumber === 'MSCU4829104')!;
    assert.equal(mscu.isCommercialRedacted, true);
    assert.equal(mscu.billOfLadingNumber, undefined);
    assert.equal(mscu.importerNameEn, undefined);
    assert.equal(mscu.consigneeNameEn, undefined);
    assert.equal(mscu.hsCode, undefined);
    assert.equal(mscu.coordinate.code, '05-02-84');
  });

  it('keeps machinery compartments non-overlapping across container, bulk carrier, and oil tanker hulls', () => {
    const vesselIds = ['vsl-maersk-aden', 'vsl-hadhramaut-grain', 'vsl-aden-meridian'];
    const overlaps = (
      a: { xStartPct: number; xEndPct: number; yStartPct: number; yEndPct: number },
      b: { xStartPct: number; xEndPct: number; yStartPct: number; yEndPct: number }
    ) =>
      a.xStartPct < b.xEndPct &&
      a.xEndPct > b.xStartPct &&
      a.yStartPct < b.yEndPct &&
      a.yEndPct > b.yStartPct;

    for (const id of vesselIds) {
      const vessel = dataset.vessels.find((v) => v.id === id)!;
      const model = buildVesselSchematicModel({
        vessel,
        voyages: dataset.voyages,
        portCalls: dataset.portCalls,
        manifests: dataset.manifests,
        shipments: dataset.shipments,
        containers: dataset.containers,
        cargoItems: dataset.cargoItems,
        clearanceWorkflows: dataset.clearanceWorkflows,
      });

      for (let i = 0; i < model.machineryZones.length; i++) {
        for (let j = i + 1; j < model.machineryZones.length; j++) {
          const za = model.machineryZones[i];
          const zb = model.machineryZones[j];
          assert.equal(
            overlaps(za, zb),
            false,
            `${vessel.name}: machinery zone ${za.code} overlaps ${zb.code}`
          );
        }
        for (const slot of model.bulkOrTankSlots) {
          const za = model.machineryZones[i];
          assert.equal(
            overlaps(za, slot),
            false,
            `${vessel.name}: machinery zone ${za.code} overlaps cargo compartment ${slot.code}`
          );
        }
      }
    }
  });
});
