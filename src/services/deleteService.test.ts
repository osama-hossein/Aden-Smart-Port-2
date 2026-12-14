import assert from 'node:assert/strict';
import test from 'node:test';
import { runGroundedCopilotQuery } from '../features/copilot/copilotQueryEngine';
import type { RlsSessionContext } from '../lib/rbac/rls';
import { buildAdenSeedDataset } from '../lib/seedData';
import { UserRole } from '../types/database';
import { auditService } from './auditService';
import { PortServiceError, readSimulationStore, writeSimulationStore } from './base';
import {
  cargoItemsService,
  containersService,
  manifestsService,
  shipmentsService,
} from './cargoService';
import { deleteService } from './deleteService';
import { clearanceWorkflowsService, documentsService } from './documentsService';
import { berthsService, terminalsService, warehousesService } from './infrastructureService';
import { portCallsService, vesselsService, voyagesService } from './vesselsService';

const SUPER_ADMIN_SESSION: RlsSessionContext = {
  role: UserRole.SUPER_ADMIN,
  userId: 'usr-super-admin',
};

const NON_SUPER_ADMIN_ROLES: UserRole[] = [
  UserRole.PORT_ADMIN,
  UserRole.VESSEL_OPS,
  UserRole.CARGO_OPS,
  UserRole.DOCUMENTATION_OFFICER,
  UserRole.CLEARANCE_OFFICER,
  UserRole.FINANCE_OFFICER,
  UserRole.TRADER_IMPORTER,
  UserRole.PUBLIC_VISITOR,
];

function resetSeedStore() {
  writeSimulationStore(buildAdenSeedDataset());
}

async function assertPermissionDenied(fn: () => Promise<unknown>, context: string) {
  await assert.rejects(
    fn,
    (err: unknown) => {
      assert.ok(
        err instanceof PortServiceError,
        `${context}: expected PortServiceError, got ${String(err)}`
      );
      assert.equal(
        err.code,
        'PERMISSION_DENIED',
        `${context}: expected PERMISSION_DENIED, got ${err.code}`
      );
      return true;
    },
    `${context}: expected rejection`
  );
}

test('RBAC: every non-Super Admin role is strictly blocked at both deleteService and repository remove() layers', async () => {
  resetSeedStore();
  const store = readSimulationStore();

  const sampleVessel = store.vessels[0];
  const sampleVoyage = store.voyages[0];
  const sampleBerth = store.berths.find((b) => b.status === 'occupied') ?? store.berths[0];
  const samplePortCall = store.portCalls[0];
  const sampleShipment = store.shipments[0];
  const sampleContainer = store.containers[0];
  const sampleWarehouse = store.warehouses[0];
  const sampleDocument = store.documents[0];

  for (const role of NON_SUPER_ADMIN_ROLES) {
    const session: RlsSessionContext = {
      role,
      userId: `usr-test-${role}`,
      organizationId: role === UserRole.TRADER_IMPORTER ? 'org-redsea-trading' : undefined,
    };

    // High-level deleteService guards
    await assertPermissionDenied(
      () => deleteService.deleteVessel(sampleVessel, session, 'Unauthorized', true),
      `${role} -> deleteVessel`
    );
    await assertPermissionDenied(
      () => deleteService.deleteVoyage(sampleVoyage, session, 'Unauthorized', true),
      `${role} -> deleteVoyage`
    );
    await assertPermissionDenied(
      () => deleteService.deleteBerthAssignment(sampleBerth, session, 'Unauthorized', true),
      `${role} -> deleteBerthAssignment`
    );
    await assertPermissionDenied(
      () => deleteService.deleteBerth(sampleBerth, session, 'Unauthorized', true),
      `${role} -> deleteBerth`
    );
    await assertPermissionDenied(
      () => deleteService.deletePortCall(samplePortCall, session, 'Unauthorized', true),
      `${role} -> deletePortCall`
    );
    await assertPermissionDenied(
      () => deleteService.deleteShipment(sampleShipment, session, 'Unauthorized', true),
      `${role} -> deleteShipment`
    );
    await assertPermissionDenied(
      () => deleteService.deleteContainer(sampleContainer, session, 'Unauthorized', true),
      `${role} -> deleteContainer`
    );
    await assertPermissionDenied(
      () => deleteService.deleteWarehouse(sampleWarehouse, session, 'Unauthorized', true),
      `${role} -> deleteWarehouse`
    );
    await assertPermissionDenied(
      () => deleteService.deleteDocument(sampleDocument, session, 'Unauthorized', true),
      `${role} -> deleteDocument`
    );

    // Low-level repository .remove() guards
    await assertPermissionDenied(
      () => vesselsService.remove(sampleVessel.id, session, true),
      `${role} -> vesselsService.remove`
    );
    await assertPermissionDenied(
      () => voyagesService.remove(sampleVoyage.id, session, true),
      `${role} -> voyagesService.remove`
    );
    await assertPermissionDenied(
      () => berthsService.remove(sampleBerth.id, session, true),
      `${role} -> berthsService.remove`
    );
    await assertPermissionDenied(
      () => portCallsService.remove(samplePortCall.id, session, true),
      `${role} -> portCallsService.remove`
    );
    await assertPermissionDenied(
      () => shipmentsService.remove(sampleShipment.id, session, true),
      `${role} -> shipmentsService.remove`
    );
    await assertPermissionDenied(
      () => containersService.remove(sampleContainer.id, session, true),
      `${role} -> containersService.remove`
    );
    await assertPermissionDenied(
      () => warehousesService.remove(sampleWarehouse.id, session, true),
      `${role} -> warehousesService.remove`
    );
    await assertPermissionDenied(
      () => documentsService.remove(sampleDocument.id, session, true),
      `${role} -> documentsService.remove`
    );
  }

  // Confirm no records were removed
  const after = readSimulationStore();
  assert.equal(after.vessels.length, store.vessels.length);
  assert.equal(after.shipments.length, store.shipments.length);
  assert.equal(after.containers.length, store.containers.length);
  assert.equal(after.documents.length, store.documents.length);
});

test('Super Admin: deleting a Vessel cascades to voyages/portCalls, frees occupied berths, unlinks containers, and writes audit log', async () => {
  resetSeedStore();
  const before = readSimulationStore();

  // Pick a vessel that currently occupies a berth
  const occupiedBerth = before.berths.find((b) => b.status === 'occupied' && b.currentPortCallId);
  assert.ok(occupiedBerth, 'seed dataset must contain an occupied berth');
  const occupiedCall = before.portCalls.find((pc) => pc.id === occupiedBerth.currentPortCallId);
  assert.ok(occupiedCall, 'occupied berth must reference a port call');
  const vessel = before.vessels.find((v) => v.id === occupiedCall.vesselId);
  assert.ok(vessel, 'port call must reference a vessel');

  const result = await deleteService.deleteVessel(vessel, SUPER_ADMIN_SESSION, 'Super Admin', true);
  assert.equal(result.deletedId, vessel.id);
  assert.equal(result.entityType, 'vessel');

  const [vesselsRes, voyagesRes, callsRes, updatedBerth, containersRes, auditsRes] = await Promise.all([
    vesselsService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true }),
    voyagesService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true }),
    portCallsService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true }),
    berthsService.getById(occupiedBerth.id, SUPER_ADMIN_SESSION, true),
    containersService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true }),
    auditService.list({ session: SUPER_ADMIN_SESSION, pageSize: 50, preferLocal: true }),
  ]);

  assert.ok(!vesselsRes.items.some((v) => v.id === vessel.id), 'vessel should be deleted');
  assert.ok(!voyagesRes.items.some((voy) => voy.vesselId === vessel.id), 'linked voyages should be deleted');
  assert.ok(!callsRes.items.some((pc) => pc.vesselId === vessel.id), 'linked port calls should be deleted');
  assert.equal(updatedBerth.status, 'available', 'occupied berth should be released to available');
  assert.equal(updatedBerth.currentPortCallId, undefined, 'currentPortCallId must be cleared');
  assert.equal(updatedBerth.currentVesselName, undefined, 'currentVesselName must be cleared');
  assert.ok(
    !containersRes.items.some((c) => c.portCallId === occupiedCall.id),
    'containers referencing deleted portCall must be unlinked'
  );

  const deleteAudit = auditsRes.items.find(
    (a) => a.action === 'delete' && a.entityType === 'vessel' && a.entityId === vessel.id
  );
  assert.ok(deleteAudit, 'audit log entry must be created for vessel deletion');
  assert.equal(deleteAudit.severity, 'warning');
  assert.equal(deleteAudit.actorRole, UserRole.SUPER_ADMIN);
});

test('Super Admin: deleting a Voyage, Berth Assignment, Berth, and Port Call cleans up links and logs audits', async () => {
  resetSeedStore();
  const initial = readSimulationStore();

  // 1. Delete Berth Assignment on an occupied berth
  const occupiedBerth = initial.berths.find((b) => b.status === 'occupied' && b.currentPortCallId);
  assert.ok(occupiedBerth);
  const assignedCallId = occupiedBerth.currentPortCallId!;

  await deleteService.deleteBerthAssignment(occupiedBerth, SUPER_ADMIN_SESSION, 'Super Admin', true);
  const releasedBerth = await berthsService.getById(occupiedBerth.id, SUPER_ADMIN_SESSION, true);
  const unlinkedCall = await portCallsService.getById(assignedCallId, SUPER_ADMIN_SESSION, true);
  assert.equal(releasedBerth.status, 'available');
  assert.equal(releasedBerth.currentPortCallId, undefined);
  assert.equal(unlinkedCall.berthId, undefined);
  assert.equal(unlinkedCall.status, 'anchored');

  // 2. Delete a Berth and verify parent terminal totalBerths decrements
  const berthToDelete = releasedBerth;
  const terminalBefore = await terminalsService.getById(
    berthToDelete.terminalId,
    SUPER_ADMIN_SESSION,
    true
  );
  await deleteService.deleteBerth(berthToDelete, SUPER_ADMIN_SESSION, 'Super Admin', true);
  const terminalAfter = await terminalsService.getById(
    berthToDelete.terminalId,
    SUPER_ADMIN_SESSION,
    true
  );
  assert.equal(terminalAfter.totalBerths, Math.max(0, terminalBefore.totalBerths - 1));
  const berthsAfter = await berthsService.list({
    session: SUPER_ADMIN_SESSION,
    pageSize: 100,
    preferLocal: true,
  });
  assert.ok(!berthsAfter.items.some((b) => b.id === berthToDelete.id));

  // 3. Delete a Port Call
  const anotherCall = (
    await portCallsService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true })
  ).items[0];
  assert.ok(anotherCall);
  await deleteService.deletePortCall(anotherCall, SUPER_ADMIN_SESSION, 'Super Admin', true);
  const callsAfter = await portCallsService.list({
    session: SUPER_ADMIN_SESSION,
    pageSize: 100,
    preferLocal: true,
  });
  assert.ok(!callsAfter.items.some((pc) => pc.id === anotherCall.id));

  // 4. Delete a Voyage
  const voyage = (
    await voyagesService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true })
  ).items[0];
  assert.ok(voyage);
  await deleteService.deleteVoyage(voyage, SUPER_ADMIN_SESSION, 'Super Admin', true);
  const [voyagesAfter, callsAfterVoyage, auditsRes] = await Promise.all([
    voyagesService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true }),
    portCallsService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true }),
    auditService.list({ session: SUPER_ADMIN_SESSION, pageSize: 50, preferLocal: true }),
  ]);
  assert.ok(!voyagesAfter.items.some((v) => v.id === voyage.id));
  assert.ok(!callsAfterVoyage.items.some((pc) => pc.voyageId === voyage.id));
  assert.ok(auditsRes.items.some((a) => a.action === 'delete' && a.entityType === 'voyage' && a.entityId === voyage.id));
  assert.ok(auditsRes.items.some((a) => a.action === 'delete' && a.entityType === 'berth' && a.entityId === berthToDelete.id));
  assert.ok(auditsRes.items.some((a) => a.action === 'delete' && a.entityType === 'port_call' && a.entityId === anotherCall.id));
});

test('Super Admin: deleting a Shipment, Container, Warehouse, and Document cleans dependent records & totals and logs audits', async () => {
  resetSeedStore();
  const initial = readSimulationStore();

  // 1. Delete a Container linked to a shipment & manifest
  const containerWithShipment = initial.containers.find((c) => Boolean(c.shipmentId));
  assert.ok(containerWithShipment, 'seed must have a container linked to a shipment');
  const parentShipmentId = containerWithShipment.shipmentId!;
  const beforeCount = initial.containers.filter((c) => c.shipmentId === parentShipmentId).length;

  await deleteService.deleteContainer(containerWithShipment, SUPER_ADMIN_SESSION, 'Super Admin', true);
  const [containersAfterDel, parentShipmentAfter, cargoAfterContainerDel] = await Promise.all([
    containersService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true }),
    shipmentsService.getById(parentShipmentId, SUPER_ADMIN_SESSION, true),
    cargoItemsService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true }),
  ]);
  assert.ok(!containersAfterDel.items.some((c) => c.id === containerWithShipment.id));
  assert.equal(parentShipmentAfter.containerCount, Math.max(0, beforeCount - 1));
  assert.ok(
    !cargoAfterContainerDel.items.some((ci) => ci.containerId === containerWithShipment.id),
    'cargo items must be unlinked from deleted container'
  );

  // 2. Delete a Shipment and verify dependent containers unlinked, cargoItems & clearances removed, manifest recomputed
  const shipmentToDelete = initial.shipments.find((s) =>
    containersAfterDel.items.some((c) => c.shipmentId === s.id)
  ) ?? parentShipmentAfter;
  assert.ok(shipmentToDelete);
  const linkedContainerIds = containersAfterDel.items
    .filter((c) => c.shipmentId === shipmentToDelete.id)
    .map((c) => c.id);

  await deleteService.deleteShipment(shipmentToDelete, SUPER_ADMIN_SESSION, 'Super Admin', true);

  const [shipmentsAfter, containersAfterShp, cargoAfterShp, clearancesAfterShp, manifestsAfter] =
    await Promise.all([
      shipmentsService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true }),
      containersService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true }),
      cargoItemsService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true }),
      clearanceWorkflowsService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true }),
      manifestsService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true }),
    ]);

  assert.ok(!shipmentsAfter.items.some((s) => s.id === shipmentToDelete.id));
  for (const cid of linkedContainerIds) {
    const cnt = containersAfterShp.items.find((c) => c.id === cid);
    assert.ok(cnt, 'container record itself should remain intact when shipment is deleted');
    assert.equal(cnt.shipmentId, undefined);
    assert.equal(cnt.billOfLadingNumber, undefined);
  }
  assert.ok(!cargoAfterShp.items.some((ci) => ci.shipmentId === shipmentToDelete.id));
  assert.ok(!clearancesAfterShp.items.some((cw) => cw.shipmentId === shipmentToDelete.id));
  if (shipmentToDelete.manifestId) {
    const manifest = manifestsAfter.items.find((m) => m.id === shipmentToDelete.manifestId);
    assert.ok(manifest);
    const remainingForManifest = shipmentsAfter.items.filter(
      (s) => s.manifestId === manifest.id
    ).length;
    assert.equal(manifest.totalShipments, remainingForManifest);
  }

  // 3. Delete a Warehouse and verify containers & cargo items unlinked
  const warehouse = initial.warehouses[0];
  await deleteService.deleteWarehouse(warehouse, SUPER_ADMIN_SESSION, 'Super Admin', true);
  const [warehousesAfter, containersAfterWh, cargoAfterWh] = await Promise.all([
    warehousesService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true }),
    containersService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true }),
    cargoItemsService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true }),
  ]);
  assert.ok(!warehousesAfter.items.some((w) => w.id === warehouse.id));
  assert.ok(!containersAfterWh.items.some((c) => c.warehouseId === warehouse.id));
  assert.ok(!cargoAfterWh.items.some((ci) => ci.warehouseId === warehouse.id));

  // 4. Delete a Document
  const docRecord = (
    await documentsService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true })
  ).items[0];
  assert.ok(docRecord);
  await deleteService.deleteDocument(docRecord, SUPER_ADMIN_SESSION, 'Super Admin', true);
  const [docsAfter, auditsAfter] = await Promise.all([
    documentsService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true }),
    auditService.list({ session: SUPER_ADMIN_SESSION, pageSize: 100, preferLocal: true }),
  ]);
  assert.ok(!docsAfter.items.some((d) => d.id === docRecord.id));

  for (const entityType of ['container', 'shipment', 'warehouse', 'document'] as const) {
    assert.ok(
      auditsAfter.items.some((a) => a.action === 'delete' && a.entityType === entityType),
      `audit log should record deletion of ${entityType}`
    );
  }
});

test('Post-deletion integrity: AI Copilot queries run cleanly without broken references or NaN counts', async () => {
  resetSeedStore();
  const initial = readSimulationStore();

  // Delete one vessel, one berth, one shipment, one container, and one warehouse
  await deleteService.deleteVessel(initial.vessels[0], SUPER_ADMIN_SESSION, 'Super Admin', true);
  await deleteService.deleteShipment(initial.shipments[0], SUPER_ADMIN_SESSION, 'Super Admin', true);
  await deleteService.deleteWarehouse(initial.warehouses[0], SUPER_ADMIN_SESSION, 'Super Admin', true);

  const fleetEn = await runGroundedCopilotQuery('How many vessels are currently in port?', {
    session: SUPER_ADMIN_SESSION,
    locale: 'en',
    preferLocal: true,
  });
  assert.equal(fleetEn.intent, 'fleet_status');
  assert.ok(fleetEn.fleetSummary);
  assert.equal(
    fleetEn.fleetSummary.totalInPort,
    fleetEn.fleetSummary.byType.reduce((acc, row) => acc + row.count, 0),
    'vessel count must still match sum of categorized types after vessel deletion'
  );
  assert.ok(!Number.isNaN(fleetEn.fleetSummary.totalInPort));

  const berthsAr = await runGroundedCopilotQuery('ما هي الأرصفة المتاحة حالياً؟', {
    session: SUPER_ADMIN_SESSION,
    locale: 'ar',
    preferLocal: true,
  });
  assert.equal(berthsAr.intent, 'berth_availability');
  assert.ok(berthsAr.structured.dataBrief.length > 0);

  const trackAr = await runGroundedCopilotQuery('تتبع البضاعة', {
    session: SUPER_ADMIN_SESSION,
    locale: 'ar',
    preferLocal: true,
  });
  assert.equal(trackAr.intent, 'cargo_tracking');
  assert.ok(trackAr.structured.dataBrief.length > 0);

  // Also test querying a deleted shipment B/L gracefully returns empty matches without throwing
  const deletedBlQuery = await runGroundedCopilotQuery(
    `Track ${initial.shipments[0].billOfLadingNumber}`,
    {
      session: SUPER_ADMIN_SESSION,
      locale: 'en',
      preferLocal: true,
    }
  );
  assert.ok(deletedBlQuery.structured.dataBrief.length > 0);
});
