import assert from 'node:assert/strict';
import test from 'node:test';
import { runGroundedCopilotQuery } from '../features/copilot/copilotQueryEngine';
import { buildPortYard3DModel } from '../features/infrastructure/yard3d/yard3DLogic';
import { buildVessel3DModelData } from '../features/maritime/vessel3d/vessel3DLogic';
import { buildAdenSeedDataset } from '../lib/seedData';
import { UserRole } from '../types/database';
import {
  canInspectCargoInterior,
  canViewSensitiveManifest,
  hasCapability,
  redactRecordForRole,
} from './permissions';

const ALL_ROLES: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.PORT_ADMIN,
  UserRole.VESSEL_OPS,
  UserRole.CARGO_OPS,
  UserRole.DOCUMENTATION_OFFICER,
  UserRole.CLEARANCE_OFFICER,
  UserRole.FINANCE_OFFICER,
  UserRole.TRADER_IMPORTER,
  UserRole.PUBLIC_VISITOR,
];

test('Super Admin exclusivity: ONLY Super Admin holds hard delete, user management, and system settings', () => {
  for (const role of ALL_ROLES) {
    const isSuper = role === UserRole.SUPER_ADMIN;
    assert.equal(hasCapability(role, 'canHardDelete'), isSuper, `canHardDelete mismatch for ${role}`);
    assert.equal(hasCapability(role, 'canManageUsers'), isSuper, `canManageUsers mismatch for ${role}`);
    assert.equal(
      hasCapability(role, 'canModifySystemSettings'),
      isSuper,
      `canModifySystemSettings mismatch for ${role}`
    );
  }
});

test('Zero-trust role separation across all 9 roles matches exact operational domains', () => {
  // Port Admin: read-only audit, no delete/settings/users, no payment confirmation
  assert.equal(hasCapability(UserRole.PORT_ADMIN, 'canViewAuditLogs'), true);
  assert.equal(hasCapability(UserRole.PORT_ADMIN, 'canViewExecutiveAnalytics'), true);
  assert.equal(hasCapability(UserRole.PORT_ADMIN, 'canConfirmPayments'), false);

  // Harbor Master / Vessel Ops: vessels & berths ONLY — no financials, customs, manifests, or 3D interiors
  assert.equal(hasCapability(UserRole.VESSEL_OPS, 'canManageVessels'), true);
  assert.equal(hasCapability(UserRole.VESSEL_OPS, 'canManageBerths'), true);
  assert.equal(hasCapability(UserRole.VESSEL_OPS, 'canViewFinancialData'), false);
  assert.equal(hasCapability(UserRole.VESSEL_OPS, 'canViewClearance'), false);
  assert.equal(hasCapability(UserRole.VESSEL_OPS, 'canViewSensitiveManifest'), false);
  assert.equal(hasCapability(UserRole.VESSEL_OPS, 'canInspectCargoInterior'), false);

  // Cargo / Yard Ops: yard containers & warehouses ONLY — no financials, customs, berths, or 3D interiors
  assert.equal(hasCapability(UserRole.CARGO_OPS, 'canManageYardAndWarehouses'), true);
  assert.equal(hasCapability(UserRole.CARGO_OPS, 'canManageContainers'), true);
  assert.equal(hasCapability(UserRole.CARGO_OPS, 'canManageBerths'), false);
  assert.equal(hasCapability(UserRole.CARGO_OPS, 'canViewFinancialData'), false);
  assert.equal(hasCapability(UserRole.CARGO_OPS, 'canViewClearance'), false);
  assert.equal(hasCapability(UserRole.CARGO_OPS, 'canInspectCargoInterior'), false);

  // Documentation Officer: manifests & docs — no 3D interior, no financials, no customs holds
  assert.equal(hasCapability(UserRole.DOCUMENTATION_OFFICER, 'canManageManifests'), true);
  assert.equal(hasCapability(UserRole.DOCUMENTATION_OFFICER, 'canVerifyDocuments'), true);
  assert.equal(hasCapability(UserRole.DOCUMENTATION_OFFICER, 'canInspectCargoInterior'), false);
  assert.equal(hasCapability(UserRole.DOCUMENTATION_OFFICER, 'canViewFinancialData'), false);
  assert.equal(hasCapability(UserRole.DOCUMENTATION_OFFICER, 'canApproveClearance'), false);

  // Customs Officer / Inspector: clearance, customs notes, 3D interiors — no berths, no warehouses
  assert.equal(hasCapability(UserRole.CLEARANCE_OFFICER, 'canApproveClearance'), true);
  assert.equal(hasCapability(UserRole.CLEARANCE_OFFICER, 'canInspectCargoInterior'), true);
  assert.equal(hasCapability(UserRole.CLEARANCE_OFFICER, 'canViewCustomsNotes'), true);
  assert.equal(hasCapability(UserRole.CLEARANCE_OFFICER, 'canManageBerths'), false);
  assert.equal(hasCapability(UserRole.CLEARANCE_OFFICER, 'canManageYardAndWarehouses'), false);

  // Finance Officer: financials & payment confirmation — no berths, no 3D interiors, no customs holds
  assert.equal(hasCapability(UserRole.FINANCE_OFFICER, 'canViewFinancialData'), true);
  assert.equal(hasCapability(UserRole.FINANCE_OFFICER, 'canConfirmPayments'), true);
  assert.equal(hasCapability(UserRole.FINANCE_OFFICER, 'canViewBerths'), false);
  assert.equal(hasCapability(UserRole.FINANCE_OFFICER, 'canInspectCargoInterior'), false);
  assert.equal(hasCapability(UserRole.FINANCE_OFFICER, 'canApproveClearance'), false);
  assert.equal(hasCapability(UserRole.FINANCE_OFFICER, 'canViewCustomsNotes'), false);

  // Public Visitor: sealed public overview only
  assert.equal(hasCapability(UserRole.PUBLIC_VISITOR, 'canViewVessels'), true);
  assert.equal(hasCapability(UserRole.PUBLIC_VISITOR, 'canView3DExterior'), true);
  assert.equal(hasCapability(UserRole.PUBLIC_VISITOR, 'canInspectCargoInterior'), false);
  assert.equal(hasCapability(UserRole.PUBLIC_VISITOR, 'canViewSensitiveManifest'), false);
  assert.equal(hasCapability(UserRole.PUBLIC_VISITOR, 'canViewFinancialData'), false);
  assert.equal(hasCapability(UserRole.PUBLIC_VISITOR, 'canExportOperationalData'), false);
});

test('3D Digital Twin interior cargo inspection gate seals containers for unauthorized roles and cross-org Traders', () => {
  // Explicitly authorized
  assert.equal(canInspectCargoInterior(UserRole.SUPER_ADMIN), true);
  assert.equal(canInspectCargoInterior(UserRole.PORT_ADMIN), true);
  assert.equal(canInspectCargoInterior(UserRole.CLEARANCE_OFFICER), true);
  assert.equal(
    canInspectCargoInterior(UserRole.TRADER_IMPORTER, {
      viewerOrgId: 'org-redsea-trading',
      itemConsigneeOrgId: 'org-redsea-trading',
      isOwnerMasked: false,
    }),
    true
  );

  // Explicitly denied — container must remain physically sealed
  assert.equal(canInspectCargoInterior(UserRole.PUBLIC_VISITOR), false);
  assert.equal(canInspectCargoInterior(UserRole.VESSEL_OPS), false);
  assert.equal(canInspectCargoInterior(UserRole.CARGO_OPS), false);
  assert.equal(canInspectCargoInterior(UserRole.DOCUMENTATION_OFFICER), false);
  assert.equal(canInspectCargoInterior(UserRole.FINANCE_OFFICER), false);

  // Trader clicking another merchant's container or an unowned/masked container
  assert.equal(
    canInspectCargoInterior(UserRole.TRADER_IMPORTER, {
      viewerOrgId: 'org-redsea-trading',
      itemConsigneeOrgId: 'org-saba-pharma',
      isOwnerMasked: false,
    }),
    false
  );
  assert.equal(
    canInspectCargoInterior(UserRole.TRADER_IMPORTER, {
      viewerOrgId: 'org-redsea-trading',
      isOwnerMasked: true,
    }),
    false
  );

  // Public Portal override always seals interiors even for admin sessions previewing /portal
  assert.equal(canInspectCargoInterior(UserRole.SUPER_ADMIN, { isPublicSafe: true }), false);
  assert.equal(canViewSensitiveManifest(UserRole.SUPER_ADMIN, { isPublicSafe: true }), false);
});

test('Service-level redactRecordForRole strips financial, customs hold, and commercial manifest fields', () => {
  const sampleShipment = {
    id: 'shp-1',
    billOfLadingNumber: 'BL-MSK-ADN-260884',
    manifestNumber: 'MNF-2026-001',
    consigneeNameEn: 'Saba Pharma',
    consigneeNameAr: 'سبأ للأدوية',
    shipperNameEn: 'Global Exporter',
    shipperNameAr: 'المصدر العالمي',
    declaredValueUsd: 245000,
    estimatedDemurrageUsd: 1200,
    notesEn: 'Internal customs inspection remark',
    notesAr: 'ملاحظة تفتيش جمركي داخلية',
  };

  // Cargo Ops lacks financial, customs notes, and sensitive manifest capabilities
  const cargoOpsView = redactRecordForRole('shipments', sampleShipment, {
    role: UserRole.CARGO_OPS,
  });
  assert.equal(cargoOpsView.declaredValueUsd, 0);
  assert.equal(cargoOpsView.estimatedDemurrageUsd, undefined);
  assert.equal(cargoOpsView.billOfLadingNumber, 'Restricted (RBAC)');
  assert.equal(cargoOpsView.consigneeNameEn, 'Restricted (RBAC)');
  assert.equal(cargoOpsView.notesEn, undefined);

  // Documentation Officer can view sensitive manifest B/L, but NOT financials or customs notes
  const docOfficerView = redactRecordForRole('shipments', sampleShipment, {
    role: UserRole.DOCUMENTATION_OFFICER,
  });
  assert.equal(docOfficerView.billOfLadingNumber, 'BL-MSK-ADN-260884');
  assert.equal(docOfficerView.declaredValueUsd, 0);
  assert.equal(docOfficerView.notesEn, undefined);

  // Finance Officer can view financials, NOT customs hold notes
  const clearanceSample = {
    id: 'clr-1',
    billOfLadingNumber: 'BL-MSK-ADN-260884',
    consigneeNameEn: 'Saba Pharma',
    consigneeNameAr: 'سبأ للأدوية',
    assessedDutiesUsd: 14500,
    portChargesUsd: 2100,
    demurrageUsd: 400,
    totalPayableUsd: 17000,
    holdReasonEn: 'Confidential X-ray discrepancy',
    holdReasonAr: 'ملاحظة فحص سري',
  };
  const financeView = redactRecordForRole('clearanceWorkflows', clearanceSample, {
    role: UserRole.FINANCE_OFFICER,
  });
  assert.equal(financeView.totalPayableUsd, 17000);
  assert.equal(financeView.holdReasonEn, undefined);
  assert.equal(financeView.holdReasonAr, undefined);
});

test('3D Yard & Vessel model builders redact sensitive manifest fields for Cargo Ops, Vessel Ops, and Public Visitor', () => {
  const seed = buildAdenSeedDataset();

  const yardForCargoOps = buildPortYard3DModel({
    terminals: seed.terminals,
    warehouses: seed.warehouses,
    containers: seed.containers,
    shipments: seed.shipments,
    cargoItems: seed.cargoItems,
    clearanceWorkflows: seed.clearanceWorkflows,
    organizations: seed.organizations,
    viewerRole: UserRole.CARGO_OPS,
    isPublicMasked: false,
  });
  assert.ok(yardForCargoOps.items.length > 0);
  for (const item of yardForCargoOps.items) {
    assert.equal(item.isOwnerMasked, true, 'Cargo Ops yard items must mask commercial owner');
    assert.equal(item.billOfLadingNumber, undefined, 'Cargo Ops must not receive B/L in 3D yard');
    assert.equal(item.hsCode, undefined, 'Cargo Ops must not receive HS code in 3D yard');
  }

  const targetVessel = seed.vessels[0];
  const vesselForVesselOps = buildVessel3DModelData({
    vessel: targetVessel,
    voyages: seed.voyages,
    portCalls: seed.portCalls,
    manifests: seed.manifests,
    shipments: seed.shipments,
    containers: seed.containers,
    cargoItems: seed.cargoItems,
    clearanceWorkflows: seed.clearanceWorkflows,
    viewerRole: UserRole.VESSEL_OPS,
    isPublicMasked: false,
  });
  assert.ok(vesselForVesselOps.containers.length > 0);
  for (const c of vesselForVesselOps.containers) {
    assert.equal(c.isCommercialRedacted, true, 'Vessel Ops vessel 3D containers must redact commercial data');
    assert.equal(c.billOfLadingNumber, undefined);
    assert.equal(c.holdReasonEn, undefined);
  }
});

test('AI Copilot isolates queries by active role and politely refuses out-of-scope requests with zero data leakage', async () => {
  // 1. Public Visitor asking for container interior contents -> permission_denied
  const pubInterior = await runGroundedCopilotQuery('What is inside container MSCU4829104?', {
    session: { role: UserRole.PUBLIC_VISITOR, userId: 'usr-public' },
    locale: 'en',
    isPublicPortalRoute: true,
    preferLocal: true,
  });
  assert.equal(pubInterior.intent, 'permission_denied');
  assert.equal(pubInterior.cargoMatches.length, 0);
  assert.equal(pubInterior.actions.length, 0);
  assert.ok(pubInterior.structured.dataBrief.includes('Permission Denied'));

  // 2. Merchant / Importer asking about ANOTHER merchant's container/B/L -> permission_denied
  const traderOtherContainer = await runGroundedCopilotQuery('Locate container CMAU9102847', {
    session: {
      role: UserRole.TRADER_IMPORTER,
      userId: 'usr-trader-redsea',
      organizationId: 'org-redsea-trading',
    },
    locale: 'en',
    preferLocal: true,
  });
  assert.equal(traderOtherContainer.intent, 'permission_denied');
  assert.equal(traderOtherContainer.cargoMatches.length, 0);
  assert.equal(traderOtherContainer.actions.length, 0);

  const traderOtherBlAr = await runGroundedCopilotQuery('تتبع البوليصة BL-MSK-ADN-260884', {
    session: {
      role: UserRole.TRADER_IMPORTER,
      userId: 'usr-trader-redsea',
      organizationId: 'org-redsea-trading',
    },
    locale: 'ar',
    preferLocal: true,
  });
  assert.equal(traderOtherBlAr.intent, 'permission_denied');
  assert.equal(traderOtherBlAr.cargoMatches.length, 0);
  assert.ok(traderOtherBlAr.structured.dataBrief.includes('رفض الوصول'));

  // 3. Merchant / Importer querying OWN container (MSCU4829104 belongs to org-redsea-trading) -> ALLOWED
  const traderOwnContainer = await runGroundedCopilotQuery('Locate container MSCU4829104', {
    session: {
      role: UserRole.TRADER_IMPORTER,
      userId: 'usr-trader-redsea',
      organizationId: 'org-redsea-trading',
    },
    locale: 'en',
    preferLocal: true,
  });
  assert.notEqual(traderOwnContainer.intent, 'permission_denied');
  assert.equal(traderOwnContainer.cargoMatches[0]?.containerNumber, 'MSCU4829104');

  // 4. Harbor Master / Vessel Ops asking for financial invoices -> permission_denied
  const vesselOpsFinance = await runGroundedCopilotQuery(
    'Show declared value and customs duties invoices for active shipments',
    {
      session: { role: UserRole.VESSEL_OPS, userId: 'usr-vessel-ops' },
      locale: 'en',
      preferLocal: true,
    }
  );
  assert.equal(vesselOpsFinance.intent, 'permission_denied');
  assert.equal(vesselOpsFinance.cargoMatches.length, 0);

  // 5. Cargo / Yard Ops asking for financial invoices OR interior contents -> permission_denied
  const cargoOpsInterior = await runGroundedCopilotQuery('ما بداخل الحاوية MSCU4829104؟', {
    session: { role: UserRole.CARGO_OPS, userId: 'usr-cargo-ops' },
    locale: 'ar',
    preferLocal: true,
  });
  assert.equal(cargoOpsInterior.intent, 'permission_denied');
  assert.equal(cargoOpsInterior.cargoMatches.length, 0);

  // 6. Cargo / Yard Ops querying exterior yard location for MSCU4829104 -> ALLOWED with masked commercial data
  const cargoOpsExterior = await runGroundedCopilotQuery(
    'Locate container MSCU4829104 yard block coordinates',
    {
      session: { role: UserRole.CARGO_OPS, userId: 'usr-cargo-ops' },
      locale: 'en',
      preferLocal: true,
    }
  );
  assert.notEqual(cargoOpsExterior.intent, 'permission_denied');
  assert.equal(cargoOpsExterior.cargoMatches[0]?.containerNumber, 'MSCU4829104');
  assert.equal(cargoOpsExterior.cargoMatches[0]?.isTraderMasked, true);
  assert.equal(cargoOpsExterior.cargoMatches[0]?.financialSummary, undefined);

  // 7. Finance Officer asking to assign berth or view audit logs -> permission_denied
  const financeBerth = await runGroundedCopilotQuery('Assign berth for MV Maersk Aden', {
    session: { role: UserRole.FINANCE_OFFICER, userId: 'usr-finance' },
    locale: 'en',
    preferLocal: true,
  });
  assert.equal(financeBerth.intent, 'permission_denied');
  assert.equal(financeBerth.actions.length, 0);

  const financeAudit = await runGroundedCopilotQuery('Show security audit logs', {
    session: { role: UserRole.FINANCE_OFFICER, userId: 'usr-finance' },
    locale: 'en',
    preferLocal: true,
  });
  assert.equal(financeAudit.intent, 'permission_denied');

  // 8. Port Admin asking to manage system settings or delete records -> permission_denied
  const portAdminSettings = await runGroundedCopilotQuery('Open system settings and reset database', {
    session: { role: UserRole.PORT_ADMIN, userId: 'usr-port-admin' },
    locale: 'en',
    preferLocal: true,
  });
  assert.equal(portAdminSettings.intent, 'permission_denied');
});
