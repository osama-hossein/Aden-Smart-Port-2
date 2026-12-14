import {
  recomputeManifestTotals,
  recomputeShipmentContainerCount,
} from '../features/cargo/cargoLogic';
import type { RlsSessionContext } from '../lib/rbac/rls';
import {
  UserRole,
  type Berth,
  type Container,
  type DocumentRecord,
  type FirestoreCollectionName,
  type PortCall,
  type PortEntityType,
  type Shipment,
  type Vessel,
  type Voyage,
  type Warehouse,
  type WarehouseMovement,
} from '../types/database';
import { auditService } from './auditService';
import { PortServiceError } from './base';
import {
  cargoItemsService,
  containersService,
  manifestsService,
  publicTrackingService,
  shipmentsService,
} from './cargoService';
import { clearanceWorkflowsService, documentsService } from './documentsService';
import { berthsService, terminalsService, warehousesService } from './infrastructureService';
import { portCallsService, vesselsService, voyagesService } from './vesselsService';

export const WAREHOUSE_MOVEMENTS_STORAGE_KEY = 'aden-port-warehouse-movements-v1';

export interface DeleteCleanupResult {
  deletedId: string;
  entityType: PortEntityType;
  entityReference: string;
  cleanedCount: number;
  summaryEn: string;
  summaryAr: string;
}

function assertSuperAdmin(
  session: RlsSessionContext,
  collectionName: FirestoreCollectionName
): void {
  if (session.role !== UserRole.SUPER_ADMIN) {
    throw new PortServiceError(
      'PERMISSION_DENIED',
      collectionName,
      `Only Super Admin (مدير النظام الأعلى) is authorized to delete records from ${collectionName}.`
    );
  }
}

async function removePublicTrackingByCode(
  trackingCode: string | undefined,
  session: RlsSessionContext,
  preferLocal?: boolean
): Promise<number> {
  if (!trackingCode) return 0;
  const normalized = trackingCode.trim().toUpperCase();
  const res = await publicTrackingService.list({ session, pageSize: 200, preferLocal });
  const matches = res.items.filter(
    (p) => p.trackingCode.trim().toUpperCase() === normalized
  );
  for (const rec of matches) {
    await publicTrackingService.remove(rec.id, session, preferLocal);
  }
  return matches.length;
}

async function removeDirectEntityDocuments(
  entityType: PortEntityType,
  entityId: string,
  session: RlsSessionContext,
  preferLocal?: boolean
): Promise<number> {
  const res = await documentsService.list({ session, pageSize: 200, preferLocal });
  const linked = res.items.filter(
    (d) => d.entityType === entityType && d.entityId === entityId
  );
  for (const docRec of linked) {
    await documentsService.remove(docRec.id, session, preferLocal);
  }
  return linked.length;
}

/**
 * Super Admin-only: Deletes a Vessel and cleanly removes/unlinks its voyages,
 * port calls, berth assignments, container port-call links, and vessel documents.
 */
export async function deleteVesselWithCleanup(
  vessel: Vessel,
  session: RlsSessionContext,
  actorName: string,
  preferLocal?: boolean
): Promise<DeleteCleanupResult> {
  assertSuperAdmin(session, 'vessels');

  const [pcRes, voyRes, berthRes, cntRes] = await Promise.all([
    portCallsService.list({ session, pageSize: 200, preferLocal }),
    voyagesService.list({ session, pageSize: 200, preferLocal }),
    berthsService.list({ session, pageSize: 200, preferLocal }),
    containersService.list({ session, pageSize: 250, preferLocal }),
  ]);

  const linkedCalls = pcRes.items.filter((pc) => pc.vesselId === vessel.id);
  const linkedCallIds = new Set(linkedCalls.map((pc) => pc.id));
  const linkedVoyages = voyRes.items.filter((voy) => voy.vesselId === vessel.id);

  let cleaned = 0;

  // Free any berths occupied/reserved by this vessel or its port calls
  for (const berth of berthRes.items) {
    const matchesCall =
      Boolean(berth.currentPortCallId) && linkedCallIds.has(berth.currentPortCallId!);
    const matchesName =
      Boolean(berth.currentVesselName) && berth.currentVesselName === vessel.name;
    if (matchesCall || matchesName) {
      await berthsService.update(
        berth.id,
        {
          status: berth.status === 'maintenance' ? 'maintenance' : 'available',
          currentPortCallId: undefined,
          currentVesselName: undefined,
          nextAvailableAt: undefined,
        },
        session,
        preferLocal
      );
      cleaned += 1;
    }
  }

  // Unlink containers referencing deleted port calls
  for (const cnt of cntRes.items) {
    if (cnt.portCallId && linkedCallIds.has(cnt.portCallId)) {
      await containersService.update(
        cnt.id,
        { portCallId: undefined, vesselName: undefined },
        session,
        preferLocal
      );
      cleaned += 1;
    }
  }

  // Remove dependent port calls and matching public tracking rows
  for (const pc of linkedCalls) {
    cleaned += await removePublicTrackingByCode(pc.callReference, session, preferLocal);
    cleaned += await removeDirectEntityDocuments('port_call', pc.id, session, preferLocal);
    await portCallsService.remove(pc.id, session, preferLocal);
    cleaned += 1;
  }

  // Remove dependent voyages
  for (const voy of linkedVoyages) {
    cleaned += await removeDirectEntityDocuments('voyage', voy.id, session, preferLocal);
    await voyagesService.remove(voy.id, session, preferLocal);
    cleaned += 1;
  }

  // Remove directly attached vessel documents
  cleaned += await removeDirectEntityDocuments('vessel', vessel.id, session, preferLocal);

  // Finally delete the vessel record
  await vesselsService.remove(vessel.id, session, preferLocal);

  const summaryEn = `Deleted vessel ${vessel.name} (IMO ${vessel.imoNumber}) and cleaned up ${linkedVoyages.length} voyage(s) and ${linkedCalls.length} port call(s).`;
  const summaryAr = `تم حذف السفينة ${vessel.nameAr ?? vessel.name} (IMO ${vessel.imoNumber}) وتنظيف ${linkedVoyages.length} رحلة و ${linkedCalls.length} طلب رسو مرتبط.`;

  await auditService.logActivity(
    {
      actorName,
      action: 'delete',
      severity: 'warning',
      entityType: 'vessel',
      entityId: vessel.id,
      entityReference: vessel.imoNumber,
      summaryEn,
      summaryAr,
      changes: {
        vessel: { before: { id: vessel.id, name: vessel.name, imoNumber: vessel.imoNumber }, after: null },
      },
    },
    session,
    preferLocal
  );

  return {
    deletedId: vessel.id,
    entityType: 'vessel',
    entityReference: vessel.imoNumber,
    cleanedCount: cleaned,
    summaryEn,
    summaryAr,
  };
}

/**
 * Super Admin-only: Deletes a Voyage and cleanly removes/frees dependent port calls and berths.
 */
export async function deleteVoyageWithCleanup(
  voyage: Voyage,
  session: RlsSessionContext,
  actorName: string,
  preferLocal?: boolean
): Promise<DeleteCleanupResult> {
  assertSuperAdmin(session, 'voyages');

  const [pcRes, berthRes, cntRes] = await Promise.all([
    portCallsService.list({ session, pageSize: 200, preferLocal }),
    berthsService.list({ session, pageSize: 200, preferLocal }),
    containersService.list({ session, pageSize: 250, preferLocal }),
  ]);

  const linkedCalls = pcRes.items.filter((pc) => pc.voyageId === voyage.id);
  const linkedCallIds = new Set(linkedCalls.map((pc) => pc.id));
  let cleaned = 0;

  for (const berth of berthRes.items) {
    if (berth.currentPortCallId && linkedCallIds.has(berth.currentPortCallId)) {
      await berthsService.update(
        berth.id,
        {
          status: berth.status === 'maintenance' ? 'maintenance' : 'available',
          currentPortCallId: undefined,
          currentVesselName: undefined,
          nextAvailableAt: undefined,
        },
        session,
        preferLocal
      );
      cleaned += 1;
    }
  }

  for (const cnt of cntRes.items) {
    if (cnt.portCallId && linkedCallIds.has(cnt.portCallId)) {
      await containersService.update(cnt.id, { portCallId: undefined }, session, preferLocal);
      cleaned += 1;
    }
  }

  for (const pc of linkedCalls) {
    cleaned += await removePublicTrackingByCode(pc.callReference, session, preferLocal);
    cleaned += await removeDirectEntityDocuments('port_call', pc.id, session, preferLocal);
    await portCallsService.remove(pc.id, session, preferLocal);
    cleaned += 1;
  }

  cleaned += await removeDirectEntityDocuments('voyage', voyage.id, session, preferLocal);
  await voyagesService.remove(voyage.id, session, preferLocal);

  const summaryEn = `Deleted voyage ${voyage.voyageNumber} (${voyage.vesselName}) and cleaned up ${linkedCalls.length} linked port call(s).`;
  const summaryAr = `تم حذف الرحلة ${voyage.voyageNumber} (${voyage.vesselName}) وتنظيف ${linkedCalls.length} طلب رسو مرتبط.`;

  await auditService.logActivity(
    {
      actorName,
      action: 'delete',
      severity: 'warning',
      entityType: 'voyage',
      entityId: voyage.id,
      entityReference: voyage.voyageNumber,
      summaryEn,
      summaryAr,
      changes: {
        voyage: { before: { id: voyage.id, voyageNumber: voyage.voyageNumber }, after: null },
      },
    },
    session,
    preferLocal
  );

  return {
    deletedId: voyage.id,
    entityType: 'voyage',
    entityReference: voyage.voyageNumber,
    cleanedCount: cleaned,
    summaryEn,
    summaryAr,
  };
}

/**
 * Super Admin-only: Deletes a Berth Assignment (releases the berth to available and unlinks port calls).
 */
export async function deleteBerthAssignmentWithCleanup(
  berth: Berth,
  session: RlsSessionContext,
  actorName: string,
  preferLocal?: boolean
): Promise<DeleteCleanupResult> {
  assertSuperAdmin(session, 'berths');

  const pcRes = await portCallsService.list({ session, pageSize: 200, preferLocal });
  const linkedCalls = pcRes.items.filter(
    (pc) =>
      pc.berthId === berth.id ||
      (berth.currentPortCallId && pc.id === berth.currentPortCallId)
  );

  let cleaned = 0;
  for (const pc of linkedCalls) {
    if (pc.status !== 'departed' && pc.status !== 'cancelled') {
      const nextStatus =
        pc.status === 'berthed' || pc.status === 'working_cargo' ? 'anchored' : pc.status;
      await portCallsService.update(
        pc.id,
        {
          berthId: undefined,
          berthCode: undefined,
          status: nextStatus,
        },
        session,
        preferLocal
      );
      cleaned += 1;
    }
  }

  const prevVessel = berth.currentVesselName ?? 'Assigned vessel';
  await berthsService.update(
    berth.id,
    {
      status: 'available',
      currentPortCallId: undefined,
      currentVesselName: undefined,
      nextAvailableAt: undefined,
    },
    session,
    preferLocal
  );

  const summaryEn = `Removed berth assignment on ${berth.code} (${prevVessel}) and released quay slot to available.`;
  const summaryAr = `تم حذف تخصيص الرصيف ${berth.code} (${prevVessel}) وإعادة الرصيف إلى حالة متاح.`;

  await auditService.logActivity(
    {
      actorName,
      action: 'delete',
      severity: 'warning',
      entityType: 'berth',
      entityId: berth.id,
      entityReference: berth.code,
      summaryEn,
      summaryAr,
      changes: {
        berthAssignment: {
          before: {
            berthCode: berth.code,
            currentPortCallId: berth.currentPortCallId ?? null,
            currentVesselName: berth.currentVesselName ?? null,
          },
          after: null,
        },
      },
    },
    session,
    preferLocal
  );

  return {
    deletedId: berth.id,
    entityType: 'berth',
    entityReference: berth.code,
    cleanedCount: cleaned,
    summaryEn,
    summaryAr,
  };
}

/**
 * Super Admin-only: Deletes a Berth record and safely unlinks all referencing port calls.
 */
export async function deleteBerthWithCleanup(
  berth: Berth,
  session: RlsSessionContext,
  actorName: string,
  preferLocal?: boolean
): Promise<DeleteCleanupResult> {
  assertSuperAdmin(session, 'berths');

  const [pcRes, termRes] = await Promise.all([
    portCallsService.list({ session, pageSize: 200, preferLocal }),
    terminalsService.list({ session, pageSize: 100, preferLocal }),
  ]);

  const linkedCalls = pcRes.items.filter((pc) => pc.berthId === berth.id);
  let cleaned = 0;

  for (const pc of linkedCalls) {
    const nextStatus =
      pc.status === 'berthed' || pc.status === 'working_cargo' ? 'anchored' : pc.status;
    await portCallsService.update(
      pc.id,
      {
        berthId: undefined,
        berthCode: undefined,
        status: nextStatus,
      },
      session,
      preferLocal
    );
    cleaned += 1;
  }

  cleaned += await removeDirectEntityDocuments('berth', berth.id, session, preferLocal);
  await berthsService.remove(berth.id, session, preferLocal);

  // Sync parent terminal berth count if applicable
  const parentTerminal = termRes.items.find((t) => t.id === berth.terminalId);
  if (parentTerminal && parentTerminal.totalBerths > 0) {
    await terminalsService.update(
      parentTerminal.id,
      { totalBerths: Math.max(0, parentTerminal.totalBerths - 1) },
      session,
      preferLocal
    );
  }

  const summaryEn = `Deleted berth ${berth.code} (${berth.nameEn}) and unlinked ${linkedCalls.length} port call(s).`;
  const summaryAr = `تم حذف الرصيف ${berth.code} (${berth.nameAr}) وفك ارتباط ${linkedCalls.length} طلب رسو.`;

  await auditService.logActivity(
    {
      actorName,
      action: 'delete',
      severity: 'warning',
      entityType: 'berth',
      entityId: berth.id,
      entityReference: berth.code,
      summaryEn,
      summaryAr,
      changes: {
        berth: { before: { id: berth.id, code: berth.code, terminalCode: berth.terminalCode }, after: null },
      },
    },
    session,
    preferLocal
  );

  return {
    deletedId: berth.id,
    entityType: 'berth',
    entityReference: berth.code,
    cleanedCount: cleaned,
    summaryEn,
    summaryAr,
  };
}

/**
 * Super Admin-only: Deletes a Port Call / Berth Assignment and frees its berth cleanly.
 */
export async function deletePortCallWithCleanup(
  portCall: PortCall,
  session: RlsSessionContext,
  actorName: string,
  preferLocal?: boolean
): Promise<DeleteCleanupResult> {
  assertSuperAdmin(session, 'portCalls');

  const [berthRes, cntRes] = await Promise.all([
    berthsService.list({ session, pageSize: 200, preferLocal }),
    containersService.list({ session, pageSize: 250, preferLocal }),
  ]);

  let cleaned = 0;

  for (const berth of berthRes.items) {
    if (berth.currentPortCallId === portCall.id || berth.id === portCall.berthId) {
      if (berth.currentPortCallId === portCall.id) {
        await berthsService.update(
          berth.id,
          {
            status: berth.status === 'maintenance' ? 'maintenance' : 'available',
            currentPortCallId: undefined,
            currentVesselName: undefined,
            nextAvailableAt: undefined,
          },
          session,
          preferLocal
        );
        cleaned += 1;
      }
    }
  }

  for (const cnt of cntRes.items) {
    if (cnt.portCallId === portCall.id) {
      await containersService.update(cnt.id, { portCallId: undefined }, session, preferLocal);
      cleaned += 1;
    }
  }

  cleaned += await removePublicTrackingByCode(portCall.callReference, session, preferLocal);
  cleaned += await removeDirectEntityDocuments('port_call', portCall.id, session, preferLocal);

  await portCallsService.remove(portCall.id, session, preferLocal);

  const summaryEn = `Deleted port call ${portCall.callReference} (${portCall.vesselName}) and released linked berth slot.`;
  const summaryAr = `تم حذف طلب الرسو ${portCall.callReference} (${portCall.vesselName}) وتحرير الرصيف المرتبط.`;

  await auditService.logActivity(
    {
      actorName,
      action: 'delete',
      severity: 'warning',
      entityType: 'port_call',
      entityId: portCall.id,
      entityReference: portCall.callReference,
      summaryEn,
      summaryAr,
      changes: {
        portCall: { before: { id: portCall.id, callReference: portCall.callReference }, after: null },
      },
    },
    session,
    preferLocal
  );

  return {
    deletedId: portCall.id,
    entityType: 'port_call',
    entityReference: portCall.callReference,
    cleanedCount: cleaned,
    summaryEn,
    summaryAr,
  };
}

/**
 * Super Admin-only: Deletes a Shipment (B/L), unlinks containers, removes dependent
 * cargo items, clearance/delivery order workflows, shipment documents, and recomputes manifest totals.
 */
export async function deleteShipmentWithCleanup(
  shipment: Shipment,
  session: RlsSessionContext,
  actorName: string,
  preferLocal?: boolean
): Promise<DeleteCleanupResult> {
  assertSuperAdmin(session, 'shipments');

  const [cntRes, crgRes, clrRes, shpRes, mnfRes] = await Promise.all([
    containersService.list({ session, pageSize: 250, preferLocal }),
    cargoItemsService.list({ session, pageSize: 250, preferLocal }),
    clearanceWorkflowsService.list({ session, pageSize: 200, preferLocal }),
    shipmentsService.list({ session, pageSize: 200, preferLocal }),
    manifestsService.list({ session, pageSize: 100, preferLocal }),
  ]);

  let cleaned = 0;

  // Unlink containers so ISO equipment remains intact without broken shipment refs
  const linkedContainers = cntRes.items.filter((c) => c.shipmentId === shipment.id);
  const updatedContainers: Container[] = [];
  for (const cnt of cntRes.items) {
    if (cnt.shipmentId === shipment.id) {
      const updated = await containersService.update(
        cnt.id,
        {
          shipmentId: undefined,
          billOfLadingNumber: undefined,
          manifestId: undefined,
          consigneeOrgId: undefined,
        },
        session,
        preferLocal
      );
      updatedContainers.push(updated);
      cleaned += 1;
    } else {
      updatedContainers.push(cnt);
    }
  }

  // Remove dependent cargo line items
  const linkedItems = crgRes.items.filter((ci) => ci.shipmentId === shipment.id);
  for (const item of linkedItems) {
    await cargoItemsService.remove(item.id, session, preferLocal);
    cleaned += 1;
  }

  // Remove dependent clearance workflows / delivery orders
  const linkedClearances = clrRes.items.filter(
    (cw) => cw.shipmentId === shipment.id || cw.id === shipment.clearanceWorkflowId
  );
  for (const cw of linkedClearances) {
    await clearanceWorkflowsService.remove(cw.id, session, preferLocal);
    cleaned += 1;
  }

  // Remove directly attached shipment documents & public tracking rows
  cleaned += await removeDirectEntityDocuments('shipment', shipment.id, session, preferLocal);
  cleaned += await removePublicTrackingByCode(shipment.billOfLadingNumber, session, preferLocal);

  // Delete the shipment record
  await shipmentsService.remove(shipment.id, session, preferLocal);

  // Recompute parent manifest totals
  const parentManifest = mnfRes.items.find((m) => m.id === shipment.manifestId);
  if (parentManifest) {
    const remainingShipments = shpRes.items.filter((s) => s.id !== shipment.id);
    const totals = recomputeManifestTotals(parentManifest, remainingShipments, updatedContainers);
    await manifestsService.update(parentManifest.id, totals, session, preferLocal);
  }

  const summaryEn = `Deleted shipment ${shipment.billOfLadingNumber}; unlinked ${linkedContainers.length} container(s) and removed ${linkedClearances.length} clearance/DO workflow(s).`;
  const summaryAr = `تم حذف الشحنة ${shipment.billOfLadingNumber} وفك ارتباط ${linkedContainers.length} حاوية وحذف ${linkedClearances.length} سجل تخليص/إذن تسليم.`;

  await auditService.logActivity(
    {
      actorName,
      action: 'delete',
      severity: 'warning',
      entityType: 'shipment',
      entityId: shipment.id,
      entityReference: shipment.billOfLadingNumber,
      summaryEn,
      summaryAr,
      changes: {
        shipment: {
          before: { id: shipment.id, billOfLadingNumber: shipment.billOfLadingNumber },
          after: null,
        },
      },
    },
    session,
    preferLocal
  );

  return {
    deletedId: shipment.id,
    entityType: 'shipment',
    entityReference: shipment.billOfLadingNumber,
    cleanedCount: cleaned,
    summaryEn,
    summaryAr,
  };
}

/**
 * Super Admin-only: Deletes a Container, unlinks cargo items, removes matching public tracking,
 * and recalculates parent shipment and manifest container counts.
 */
export async function deleteContainerWithCleanup(
  container: Container,
  session: RlsSessionContext,
  actorName: string,
  preferLocal?: boolean
): Promise<DeleteCleanupResult> {
  assertSuperAdmin(session, 'containers');

  const [crgRes, cntRes, shpRes, mnfRes] = await Promise.all([
    cargoItemsService.list({ session, pageSize: 250, preferLocal }),
    containersService.list({ session, pageSize: 250, preferLocal }),
    shipmentsService.list({ session, pageSize: 200, preferLocal }),
    manifestsService.list({ session, pageSize: 100, preferLocal }),
  ]);

  let cleaned = 0;

  // Unlink cargo items assigned to this container
  for (const item of crgRes.items) {
    if (item.containerId === container.id) {
      await cargoItemsService.update(
        item.id,
        { containerId: undefined, containerNumber: undefined },
        session,
        preferLocal
      );
      cleaned += 1;
    }
  }

  cleaned += await removeDirectEntityDocuments('container', container.id, session, preferLocal);
  cleaned += await removePublicTrackingByCode(container.containerNumber, session, preferLocal);

  await containersService.remove(container.id, session, preferLocal);

  const remainingContainers = cntRes.items.filter((c) => c.id !== container.id);

  if (container.shipmentId) {
    const parentShipment = shpRes.items.find((s) => s.id === container.shipmentId);
    if (parentShipment) {
      const nextCount = recomputeShipmentContainerCount(parentShipment.id, remainingContainers);
      await shipmentsService.update(
        parentShipment.id,
        { containerCount: nextCount },
        session,
        preferLocal
      );
    }
  }

  if (container.manifestId) {
    const parentManifest = mnfRes.items.find((m) => m.id === container.manifestId);
    if (parentManifest) {
      const totals = recomputeManifestTotals(parentManifest, shpRes.items, remainingContainers);
      await manifestsService.update(parentManifest.id, totals, session, preferLocal);
    }
  }

  const summaryEn = `Deleted container ${container.containerNumber} (${container.isoType}) and updated linked shipment/manifest totals.`;
  const summaryAr = `تم حذف الحاوية ${container.containerNumber} (${container.isoType}) وتحديث إجماليات الشحنة والمنافيست المرتبط.`;

  await auditService.logActivity(
    {
      actorName,
      action: 'delete',
      severity: 'warning',
      entityType: 'container',
      entityId: container.id,
      entityReference: container.containerNumber,
      summaryEn,
      summaryAr,
      changes: {
        container: {
          before: { id: container.id, containerNumber: container.containerNumber },
          after: null,
        },
      },
    },
    session,
    preferLocal
  );

  return {
    deletedId: container.id,
    entityType: 'container',
    entityReference: container.containerNumber,
    cleanedCount: cleaned,
    summaryEn,
    summaryAr,
  };
}

/**
 * Super Admin-only: Deletes a Warehouse/Yard zone, unlinks containers & cargo items,
 * and cleans up its local movement history.
 */
export async function deleteWarehouseWithCleanup(
  warehouse: Warehouse,
  session: RlsSessionContext,
  actorName: string,
  preferLocal?: boolean
): Promise<DeleteCleanupResult> {
  assertSuperAdmin(session, 'warehouses');

  const [cntRes, crgRes] = await Promise.all([
    containersService.list({ session, pageSize: 250, preferLocal }),
    cargoItemsService.list({ session, pageSize: 250, preferLocal }),
  ]);

  let cleaned = 0;

  for (const cnt of cntRes.items) {
    if (cnt.warehouseId === warehouse.id) {
      await containersService.update(cnt.id, { warehouseId: undefined }, session, preferLocal);
      cleaned += 1;
    }
  }

  for (const item of crgRes.items) {
    if (item.warehouseId === warehouse.id) {
      await cargoItemsService.update(item.id, { warehouseId: undefined }, session, preferLocal);
      cleaned += 1;
    }
  }

  cleaned += await removeDirectEntityDocuments('warehouse', warehouse.id, session, preferLocal);
  await warehousesService.remove(warehouse.id, session, preferLocal);

  // Clean local movement ledger for this warehouse if in browser
  if (typeof window !== 'undefined' && window.localStorage) {
    const raw = window.localStorage.getItem(WAREHOUSE_MOVEMENTS_STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as WarehouseMovement[];
        if (Array.isArray(parsed)) {
          const filtered = parsed.filter((m) => m.warehouseId !== warehouse.id);
          window.localStorage.setItem(WAREHOUSE_MOVEMENTS_STORAGE_KEY, JSON.stringify(filtered));
        }
      } catch {
        // ignore malformed movement cache
      }
    }
  }

  const summaryEn = `Deleted warehouse ${warehouse.code} (${warehouse.nameEn}) and unlinked ${cleaned} stored reference(s).`;
  const summaryAr = `تم حذف المستودع/الساحة ${warehouse.code} (${warehouse.nameAr}) وفك ارتباط ${cleaned} سجل مخزن.`;

  await auditService.logActivity(
    {
      actorName,
      action: 'delete',
      severity: 'warning',
      entityType: 'warehouse',
      entityId: warehouse.id,
      entityReference: warehouse.code,
      summaryEn,
      summaryAr,
      changes: {
        warehouse: { before: { id: warehouse.id, code: warehouse.code }, after: null },
      },
    },
    session,
    preferLocal
  );

  return {
    deletedId: warehouse.id,
    entityType: 'warehouse',
    entityReference: warehouse.code,
    cleanedCount: cleaned,
    summaryEn,
    summaryAr,
  };
}

/**
 * Super Admin-only: Deletes a Document record from the vault and logs an audit entry.
 */
export async function deleteDocumentWithCleanup(
  docRecord: DocumentRecord,
  session: RlsSessionContext,
  actorName: string,
  preferLocal?: boolean
): Promise<DeleteCleanupResult> {
  assertSuperAdmin(session, 'documents');

  await documentsService.remove(docRecord.id, session, preferLocal);

  const summaryEn = `Deleted document ${docRecord.documentNumber} (${docRecord.titleEn}) linked to ${docRecord.entityReference}.`;
  const summaryAr = `تم حذف الوثيقة ${docRecord.documentNumber} (${docRecord.titleAr}) المرتبطة بالمرجع ${docRecord.entityReference}.`;

  await auditService.logActivity(
    {
      actorName,
      action: 'delete',
      severity: 'warning',
      entityType: 'document',
      entityId: docRecord.id,
      entityReference: docRecord.documentNumber,
      summaryEn,
      summaryAr,
      changes: {
        document: {
          before: {
            id: docRecord.id,
            documentNumber: docRecord.documentNumber,
            fileName: docRecord.fileName,
          },
          after: null,
        },
      },
    },
    session,
    preferLocal
  );

  return {
    deletedId: docRecord.id,
    entityType: 'document',
    entityReference: docRecord.documentNumber,
    cleanedCount: 0,
    summaryEn,
    summaryAr,
  };
}

export const deleteService = {
  deleteVessel: deleteVesselWithCleanup,
  deleteVoyage: deleteVoyageWithCleanup,
  deleteBerthAssignment: deleteBerthAssignmentWithCleanup,
  deleteBerth: deleteBerthWithCleanup,
  deletePortCall: deletePortCallWithCleanup,
  deleteShipment: deleteShipmentWithCleanup,
  deleteContainer: deleteContainerWithCleanup,
  deleteWarehouse: deleteWarehouseWithCleanup,
  deleteDocument: deleteDocumentWithCleanup,
};
