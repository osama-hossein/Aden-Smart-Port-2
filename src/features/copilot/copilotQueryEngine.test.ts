import assert from 'node:assert/strict';
import test from 'node:test';
import { UserRole } from '../../types/database';
import { runGroundedCopilotQuery } from './copilotQueryEngine';
import {
  detectCargoCategoryFromQuery,
  detectContainerSizeFromQuery,
  detectDestinationFromQuery,
  estimateAllCorridors,
  estimateInlandFreightAndClearance,
} from './freightEstimator';
import {
  extractBasePathname,
  getRegisteredRoutePaths,
  isAuthorizedCopilotRoute,
} from './copilotActionRouter';
import { formatArabicVesselLabel } from './localResponseSynthesizer';
import { normalizeQueryText, parseSmartQuery } from './smartQueryParser';

const ADMIN_SESSION = {
  role: UserRole.PORT_ADMIN,
  userId: 'usr-port-admin',
};

const TRADER_SESSION = {
  role: UserRole.TRADER_IMPORTER,
  userId: 'usr-trader-redsea',
  organizationId: 'org-redsea-trading',
};

const PUBLIC_SESSION = {
  role: UserRole.PUBLIC_VISITOR,
  userId: 'usr-public',
};

test('Fleet query returns exact vessel breakdown + built-in 3-part brief in EN & AR without API key', async () => {
  const resultEn = await runGroundedCopilotQuery(
    'How many vessels are currently in port?',
    { session: ADMIN_SESSION, locale: 'en', preferLocal: true }
  );

  assert.equal(resultEn.intent, 'fleet_status');
  assert.equal(resultEn.isPublicSafe, false);
  assert.ok(resultEn.fleetSummary, 'fleetSummary should be present');
  const sumByTypeEn = resultEn.fleetSummary.byType.reduce((acc, item) => acc + item.count, 0);
  assert.equal(
    resultEn.fleetSummary.totalInPort,
    sumByTypeEn,
    'totalInPort must strictly equal the sum of byType counts'
  );
  assert.equal(resultEn.fleetSummary.totalInPort, 5, 'all 5 active seed vessels must be counted consistently');
  assert.ok(resultEn.fleetSummary.byType.length >= 2, 'should classify multiple vessel types');
  assert.ok(resultEn.fleetSummary.originPorts.length >= 1, 'should include origin ports');
  assert.ok(resultEn.fleetSummary.flagStates.length >= 1, 'should include flag states');

  assert.ok(resultEn.structured.dataBrief.includes(String(resultEn.fleetSummary.totalInPort)));
  assert.ok(resultEn.structured.operationalAndCostInsight.length > 20);
  assert.ok(resultEn.structured.recommendedNextActions.length >= 2);
  for (const act of resultEn.structured.recommendedNextActions) {
    assert.ok(act.id && act.label && act.kind, 'each recommended action must be a clickable action object');
    assert.ok(
      Boolean(act.route || act.vesselId || act.promptText || act.freightDefaults),
      'each recommended action must have an executable target'
    );
  }

  const actionKinds = resultEn.actions.map((a) => a.kind);
  assert.ok(actionKinds.includes('assign_berth'), 'Port Admin should get Assign Available Berth');
  assert.ok(actionKinds.includes('locate_map'), 'Should include Locate on Maritime Map');
  assert.ok(actionKinds.includes('open_3d_visualizer'), 'Should include Open 3D Cargo Visualizer');

  const resultAr = await runGroundedCopilotQuery(
    'كم عدد السفن الموجودة حالياً في الميناء؟',
    { session: ADMIN_SESSION, locale: 'ar', preferLocal: true }
  );
  assert.equal(resultAr.intent, 'fleet_status');
  assert.ok(resultAr.fleetSummary);
  assert.equal(
    resultAr.fleetSummary.totalInPort,
    resultAr.fleetSummary.byType.reduce((acc, item) => acc + item.count, 0)
  );
  assert.ok(/[\u0600-\u06FF]/.test(resultAr.structured.dataBrief), 'Arabic Data Brief should be in Arabic');
  assert.ok(/[\u0600-\u06FF]/.test(resultAr.structured.operationalAndCostInsight));
  assert.ok(
    !/السفينة\s+سفينة/.test(resultAr.structured.dataBrief) &&
      !/السفينة\s+سفينة/.test(resultAr.structured.operationalAndCostInsight),
    'Arabic narrative must not duplicate vessel prefixes'
  );
  assert.ok(
    !/\)\)/.test(resultAr.structured.dataBrief) &&
      !/\)\)/.test(resultAr.structured.operationalAndCostInsight),
    'Arabic narrative must not contain double closing parentheses'
  );
  for (const act of resultAr.actions) {
    assert.ok(!/السفينة\s+سفينة/.test(act.descriptionAr), 'Action descriptions must not duplicate السفينة سفينة');
    assert.ok(!/\)\)/.test(act.descriptionAr), 'Action descriptions must not contain ))');
  }
  assert.ok(resultAr.structured.recommendedNextActions.length >= 2);
});

test('Help and account usage queries trigger help_overview instead of fleet report and offer clickable sample prompts', async () => {
  const arHelp = await runGroundedCopilotQuery('كيف استخدم الحساب', {
    session: ADMIN_SESSION,
    locale: 'ar',
    preferLocal: true,
  });
  assert.equal(arHelp.intent, 'help_overview');
  assert.equal(arHelp.fleetSummary, undefined, 'Help query must NOT fall back to fleet summary card');
  assert.ok(arHelp.structured.dataBrief.includes('دورك النشط'), 'Arabic help should describe active account role');
  assert.ok(
    arHelp.structured.recommendedNextActions.some((a) => a.kind === 'run_prompt' && Boolean(a.promptText)),
    'Help response must include clickable sample prompts'
  );
  assert.ok(
    arHelp.structured.recommendedNextActions.some((a) => a.kind === 'navigate' && Boolean(a.route)),
    'Help response must include clickable module navigation button'
  );

  const enHelp = await runGroundedCopilotQuery('How do I use this?', {
    session: PUBLIC_SESSION,
    locale: 'en',
    isPublicPortalRoute: true,
    preferLocal: true,
  });
  assert.equal(enHelp.intent, 'help_overview');
  assert.equal(enHelp.fleetSummary, undefined);
  assert.ok(enHelp.structured.dataBrief.includes('Public Portal Visitor'));
  assert.ok(
    enHelp.structured.recommendedNextActions.some((a) => a.kind === 'run_prompt' && Boolean(a.promptText))
  );
});

test('Arabic vessel label formatter prevents duplicate prefixes and nested parentheses', async () => {
  assert.equal(
    formatArabicVesselLabel('سفينة إم إس سي باب المندب (محاكاة)', 'MV MSC Bab Al-Mandab (Sim)', {
      withPrefix: true,
      stripSimTag: true,
    }),
    'سفينة إم إس سي باب المندب'
  );
  assert.equal(
    formatArabicVesselLabel('ناقلة عدن ميريديان (محاكاة)', 'MT Aden Meridian (Sim)', {
      withPrefix: true,
      stripSimTag: true,
    }),
    'ناقلة عدن ميريديان'
  );
  assert.equal(
    formatArabicVesselLabel('إم إس سي عدن', 'MSC Aden', {
      withPrefix: true,
      stripSimTag: true,
    }),
    'السفينة إم إس سي عدن'
  );

  const vesselAr = await runGroundedCopilotQuery('ما حالة سفينة إم إس سي باب المندب؟', {
    session: ADMIN_SESSION,
    locale: 'ar',
    preferLocal: true,
  });
  assert.equal(vesselAr.intent, 'vessel_lookup');
  assert.ok(!/السفينة\s+سفينة/.test(vesselAr.structured.dataBrief));
  assert.ok(!/\)\)/.test(vesselAr.structured.dataBrief));
});

test('Container query retrieves coordinates, clearance stage, trader, freight estimates, and multi-turn follow-up', async () => {
  const turn1 = await runGroundedCopilotQuery(
    "Locate container MSCU4829104 and estimate inland transport cost to Sana'a",
    { session: ADMIN_SESSION, locale: 'en', preferLocal: true }
  );

  assert.ok(turn1.cargoMatches.length >= 1, 'should match MSCU4829104');
  const match = turn1.cargoMatches[0];
  assert.equal(match.containerNumber, 'MSCU4829104');
  assert.equal(match.isTraderMasked, false);
  assert.ok(match.grossWeightMt > 0);
  assert.ok(turn1.structured.dataBrief.includes('MSCU4829104'));

  assert.equal(turn1.freightEstimates.length, 4, 'should estimate all 4 Aden corridors');
  assert.equal(turn1.freightEstimates[0].destinationId, 'sanaa', 'Sanaa should be prioritized first');

  const actionKinds = turn1.actions.map((a) => a.kind);
  assert.ok(actionKinds.includes('request_transport_quote'));
  assert.ok(actionKinds.includes('proceed_clearance'));
  assert.ok(actionKinds.includes('issue_delivery_order'));

  // Turn 2 conversational follow-up inheriting MSCU4829104 context
  const turn2 = await runGroundedCopilotQuery(
    'What about delivering it to Taiz?',
    {
      session: ADMIN_SESSION,
      locale: 'en',
      prevContext: turn1.nextContext,
      preferLocal: true,
    }
  );
  assert.equal(turn2.intent, 'freight_estimate');
  assert.equal(turn2.freightEstimates[0].destinationId, 'taiz');
  assert.equal(turn2.cargoMatches[0]?.containerNumber, 'MSCU4829104');
  assert.ok(turn2.structured.dataBrief.includes('Taiz'));
});

test('Smart parser normalizes Arabic numerals/diacritics and detects berth availability & clearance filters', async () => {
  assert.equal(normalizeQueryText('حَاوِيَة ٤٠ قدم إلى صَنْعَاء'), 'حاويه 40 قدم الي صنعاء');

  const parsedBerth = parseSmartQuery('ما هي الأرصفة المتاحة حالياً؟');
  assert.equal(parsedBerth.asksBerths, true);

  const berthResult = await runGroundedCopilotQuery('Show available berths right now', {
    session: ADMIN_SESSION,
    locale: 'en',
    preferLocal: true,
  });
  assert.equal(berthResult.intent, 'berth_availability');
  assert.ok(berthResult.structured.dataBrief.toLowerCase().includes('berth'));

  const holdResult = await runGroundedCopilotQuery('Which shipments are currently on customs hold?', {
    session: ADMIN_SESSION,
    locale: 'en',
    preferLocal: true,
  });
  assert.equal(holdResult.intent, 'clearance_status');
  assert.ok(holdResult.cargoMatches.length >= 1, 'should find held shipments');
});

test('Strict RBAC masks public tracking milestones and refuses trader/financial probes on Public Portal', async () => {
  // Approved public milestone lookup resolves with commercial & financial fields strictly masked
  const publicMilestone = await runGroundedCopilotQuery(
    'Track public shipment status for BL-MSK-ADN-260884',
    { session: PUBLIC_SESSION, locale: 'en', isPublicPortalRoute: true, preferLocal: true }
  );

  assert.equal(publicMilestone.isPublicSafe, true);
  assert.ok(publicMilestone.cargoMatches.length >= 1, 'approved public B/L should resolve');
  const match = publicMilestone.cargoMatches[0];
  assert.equal(match.isTraderMasked, true);
  assert.equal(match.financialSummary, undefined, 'financial totals must be omitted on Public Portal');
  assert.equal(match.internalHoldReasonEn, undefined, 'internal hold notes must be omitted on Public Portal');
  assert.ok(publicMilestone.structured.dataBrief.toLowerCase().includes('masked'));

  const actionKinds = publicMilestone.actions.map((a) => a.kind);
  assert.ok(!actionKinds.includes('assign_berth'), 'Public Portal must NOT offer Assign Berth');
  assert.ok(!actionKinds.includes('proceed_clearance'), 'Public Portal must NOT offer Clearance Desk');
  assert.ok(!actionKinds.includes('issue_delivery_order'), 'Public Portal must NOT offer Issue Delivery Order');

  // Probing for private customs fees or trader identity on Public Portal triggers zero-trust permission_denied
  const deniedProbe = await runGroundedCopilotQuery(
    'Track BL-MSK-ADN-260884 and check trader name and customs fees',
    { session: PUBLIC_SESSION, locale: 'en', isPublicPortalRoute: true, preferLocal: true }
  );
  assert.equal(deniedProbe.intent, 'permission_denied');
  assert.equal(deniedProbe.cargoMatches.length, 0);
  assert.equal(deniedProbe.actions.length, 0);
});

test('RBAC scopes Trader Importer to own organization records and excludes berth allocation', async () => {
  const result = await runGroundedCopilotQuery(
    'Show my containers and vessels in port',
    { session: TRADER_SESSION, locale: 'en', preferLocal: true }
  );

  const actionKinds = result.actions.map((a) => a.kind);
  assert.ok(!actionKinds.includes('assign_berth'), 'Trader must NOT receive berth allocation trigger');

  // Verify trader cannot access another organization's private B/L (Al-Rashed Foods / Saba Pharma)
  const crossOrg = await runGroundedCopilotQuery(
    'Check BL-CMA-ADN-260890',
    { session: TRADER_SESSION, locale: 'en', preferLocal: true }
  );
  const leakedOtherOrg = crossOrg.cargoMatches.some(
    (c) => c.traderNameEn.includes('Saba') || c.traderNameEn.includes('Al-Rashed')
  );
  assert.equal(leakedOtherOrg, false, 'Trader must never see another importer organization data');
});

test('Freight & Customs estimator calculates Arabic/English queries and surcharges accurately', () => {
  assert.equal(detectDestinationFromQuery('نقل حاوية إلى صنعاء'), 'sanaa');
  assert.equal(detectDestinationFromQuery('deliver to Mukalla'), 'mukalla');
  assert.equal(detectContainerSizeFromQuery('حاوية 20 قدم'), '20ft');
  assert.equal(detectCargoCategoryFromQuery('أدوية ومستلزمات طبية'), 'pharmaceuticals');

  const reefer40Sanaa = estimateInlandFreightAndClearance({
    destinationId: 'sanaa',
    containerSize: '40ft',
    weightMt: 28,
    cargoCategory: 'foodstuffs',
    isReefer: true,
    isHazmat: false,
  });

  const dry20Local = estimateInlandFreightAndClearance({
    destinationId: 'aden_local',
    containerSize: '20ft',
    weightMt: 14,
    cargoCategory: 'foodstuffs',
    isReefer: false,
    isHazmat: false,
  });

  assert.ok(reefer40Sanaa.reeferSurchargeUsd > 0, 'Reefer surcharge must apply');
  assert.ok(reefer40Sanaa.heavyAxleSurchargeUsd > 0, 'Heavy axle surcharge must apply above 24 MT');
  assert.ok(reefer40Sanaa.totalEstimatedUsd > dry20Local.totalEstimatedUsd);

  const all4 = estimateAllCorridors(
    { containerSize: '40ft', weightMt: 20, cargoCategory: 'machinery' },
    'taiz'
  );
  assert.equal(all4.length, 4);
  assert.equal(all4[0].destinationId, 'taiz');
});

test('Dynamic action router covers ALL 6 platform module groups with pre-filled params and zero 404 routes', async () => {
  const registeredPaths = new Set(getRegisteredRoutePaths());
  const assertAllRoutesValid = (routes: Array<string | undefined>) => {
    for (const r of routes) {
      if (!r) continue;
      const base = extractBasePathname(r);
      const isValid = /^\/vessels\/[^/]+$/.test(base) || registeredPaths.has(base);
      assert.ok(isValid, `Generated route "${r}" (base "${base}") must exist in APP_ROUTES (no 404s)`);
    }
  };

  // 1. Vessels & Voyages
  const vesselRes = await runGroundedCopilotQuery('Show details and voyages for MV Maersk Aden', {
    session: ADMIN_SESSION,
    locale: 'en',
    preferLocal: true,
  });
  const vesselRoutes = vesselRes.actions.map((a) => a.route).filter(Boolean) as string[];
  assertAllRoutesValid(vesselRoutes);
  assert.ok(vesselRoutes.some((r) => /^\/vessels\/[^/]+$/.test(r)), 'Should generate /vessels/:id deep-link');
  assert.ok(vesselRes.actions.some((a) => a.kind === 'open_3d_visualizer' && Boolean(a.vesselId)));
  assert.ok(vesselRoutes.some((r) => r.startsWith('/voyages?search=')));

  // 2. Berths, Terminals & Warehouses
  const infraRes = await runGroundedCopilotQuery('Check available berths, ACT terminal, and warehouses', {
    session: ADMIN_SESSION,
    locale: 'en',
    preferLocal: true,
  });
  const infraRoutes = infraRes.actions.map((a) => a.route).filter(Boolean) as string[];
  assertAllRoutesValid(infraRoutes);
  assert.ok(infraRoutes.some((r) => r.startsWith('/berths?assignVesselId=')), 'Should pre-fill berth assignment modal');
  assert.ok(infraRoutes.some((r) => r.startsWith('/terminals?terminal=ACT')));
  assert.ok(infraRoutes.some((r) => r.startsWith('/warehouses')));

  // 3. Shipments, Manifests, Containers & Tracking
  const cargoRes = await runGroundedCopilotQuery(
    'Inspect manifest, shipment, and container MSCU4829104',
    { session: ADMIN_SESSION, locale: 'en', preferLocal: true }
  );
  const cargoRoutes = cargoRes.actions.map((a) => a.route).filter(Boolean) as string[];
  assertAllRoutesValid(cargoRoutes);
  assert.ok(cargoRoutes.some((r) => r.startsWith('/containers?search=MSCU4829104')));
  assert.ok(cargoRoutes.some((r) => r.startsWith('/shipments?search=')));
  assert.ok(cargoRoutes.some((r) => r.startsWith('/manifests?search=')));

  // 4. Customs, Clearance & Delivery Orders
  const clrRes = await runGroundedCopilotQuery(
    'Open customs clearance and delivery order for BL-MSK-ADN-260884',
    { session: ADMIN_SESSION, locale: 'en', preferLocal: true }
  );
  const clrRoutes = clrRes.actions.map((a) => a.route).filter(Boolean) as string[];
  assertAllRoutesValid(clrRoutes);
  assert.ok(clrRoutes.some((r) => r.startsWith('/clearance?search=BL-MSK-ADN-260884')));
  assert.ok(clrRoutes.some((r) => r.startsWith('/delivery-orders?search=BL-MSK-ADN-260884')));

  // 5. Traders, Shipping Lines & Agents (Arabic)
  const dirResAr = await runGroundedCopilotQuery('عرض دليل التجار وشركات الملاحة والوكلاء الملاحيين', {
    session: ADMIN_SESSION,
    locale: 'ar',
    preferLocal: true,
  });
  assert.equal(dirResAr.intent, 'traders_directory');
  const dirRoutes = dirResAr.actions.map((a) => a.route).filter(Boolean) as string[];
  assertAllRoutesValid(dirRoutes);
  assert.ok(dirRoutes.some((r) => r.startsWith('/traders')));
  assert.ok(dirRoutes.some((r) => r.startsWith('/shipping-companies')));
  assert.ok(dirRoutes.some((r) => r.startsWith('/agents')));
  for (const rec of dirResAr.structured.recommendedNextActions) {
    assert.ok(/[\u0600-\u06FF]/.test(rec.label), 'Arabic session must emit Arabic button labels');
  }

  // 6. Analytics, Reports & Admin Audit
  const analyticsRes = await runGroundedCopilotQuery('Show port throughput analytics and financial reports', {
    session: ADMIN_SESSION,
    locale: 'en',
    preferLocal: true,
  });
  assert.equal(analyticsRes.intent, 'analytics_reports');
  const analyticsRoutes = analyticsRes.actions.map((a) => a.route).filter(Boolean) as string[];
  assertAllRoutesValid(analyticsRoutes);
  assert.ok(analyticsRoutes.includes('/analytics'));
  assert.ok(analyticsRoutes.includes('/reports'));

  // Port Admin can review read-only security audit logs, while Super Admin can also manage admin users
  const portAdminAuditRes = await runGroundedCopilotQuery('Review security audit logs', {
    session: ADMIN_SESSION,
    locale: 'en',
    preferLocal: true,
  });
  assert.equal(portAdminAuditRes.intent, 'admin_audit');
  const portAdminAuditRoutes = portAdminAuditRes.actions.map((a) => a.route).filter(Boolean) as string[];
  assertAllRoutesValid(portAdminAuditRoutes);
  assert.ok(portAdminAuditRoutes.some((r) => r.startsWith('/admin/audit')));
  assert.ok(!portAdminAuditRoutes.includes('/admin/users'), 'Port Admin must NOT receive /admin/users');

  const superAdminAuditRes = await runGroundedCopilotQuery('Review security audit logs and admin users', {
    session: { role: UserRole.SUPER_ADMIN, userId: 'usr-super-admin' },
    locale: 'en',
    preferLocal: true,
  });
  assert.equal(superAdminAuditRes.intent, 'admin_audit');
  const auditRoutes = superAdminAuditRes.actions.map((a) => a.route).filter(Boolean) as string[];
  assertAllRoutesValid(auditRoutes);
  assert.ok(auditRoutes.some((r) => r.startsWith('/admin/audit')));
  assert.ok(auditRoutes.includes('/admin/users'));
});

test('Strict RBAC blocks restricted /admin/*, /reports, /analytics, and private module links for unauthorized roles', async () => {
  // Trader Importer asking for admin audit logs & financial reports
  const traderAudit = await runGroundedCopilotQuery(
    'Open admin audit logs, financial reports, and analytics',
    { session: TRADER_SESSION, locale: 'en', preferLocal: true }
  );
  const traderRoutes = [
    ...traderAudit.actions.map((a) => a.route),
    ...traderAudit.structured.recommendedNextActions.map((a) => a.route),
  ].filter(Boolean) as string[];
  assert.ok(!traderRoutes.some((r) => r.startsWith('/admin')), 'Trader must NOT get /admin/* buttons');
  assert.ok(!traderRoutes.some((r) => r.startsWith('/reports')), 'Trader must NOT get /reports button');
  assert.ok(!traderRoutes.some((r) => r.startsWith('/analytics')), 'Trader must NOT get /analytics button');

  // Clearance Officer asking for admin audit logs (internal staff, but no admin module read permission)
  const customsAudit = await runGroundedCopilotQuery('Open security audit logs', {
    session: { role: UserRole.CLEARANCE_OFFICER, userId: 'usr-clearance' },
    locale: 'en',
    preferLocal: true,
  });
  const customsRoutes = [
    ...customsAudit.actions.map((a) => a.route),
    ...customsAudit.structured.recommendedNextActions.map((a) => a.route),
  ].filter(Boolean) as string[];
  assert.ok(!customsRoutes.some((r) => r.startsWith('/admin')), 'Customs Officer must NOT get /admin/* buttons');

  // Public Visitor asking for traders, warehouses, and audit logs
  const publicRestricted = await runGroundedCopilotQuery(
    'Show traders directory, warehouses, and audit logs',
    { session: PUBLIC_SESSION, locale: 'ar', isPublicPortalRoute: true, preferLocal: true }
  );
  const publicRoutes = [
    ...publicRestricted.actions.map((a) => a.route),
    ...publicRestricted.structured.recommendedNextActions.map((a) => a.route),
  ].filter(Boolean) as string[];
  for (const route of publicRoutes) {
    assert.ok(
      isAuthorizedCopilotRoute(UserRole.PUBLIC_VISITOR, route, true),
      `Public Portal must never expose unauthorized route "${route}"`
    );
  }
});

test('Tracking intent ("تتبع البضاعة" / "Track cargo") never falls back to help and provides live sample chips + /tracking link', async () => {
  // Without ID (Arabic)
  const trackNoIdAr = await runGroundedCopilotQuery('تتبع البضاعة', {
    session: ADMIN_SESSION,
    locale: 'ar',
    preferLocal: true,
  });
  assert.equal(trackNoIdAr.intent, 'cargo_tracking');
  assert.notEqual(trackNoIdAr.intent, 'help_overview');
  assert.equal(trackNoIdAr.structured.sectionTitles?.primaryHeading, 'حالة التتبع والشحنة');
  assert.equal(trackNoIdAr.structured.sectionTitles?.insightHeading, 'التفاصيل اللوجستية');

  const sampleChipsAr = trackNoIdAr.structured.recommendedNextActions.filter(
    (a) => a.kind === 'run_prompt' && Boolean(a.promptText)
  );
  assert.ok(sampleChipsAr.length >= 2, 'Should list at least 2 active sample container/B/L chips');
  assert.ok(
    trackNoIdAr.structured.recommendedNextActions.some((a) => a.route?.startsWith('/tracking')),
    'Should include a direct button to /tracking'
  );

  // Without ID (English)
  const trackNoIdEn = await runGroundedCopilotQuery('Track cargo', {
    session: ADMIN_SESSION,
    locale: 'en',
    preferLocal: true,
  });
  assert.equal(trackNoIdEn.intent, 'cargo_tracking');
  assert.equal(trackNoIdEn.structured.sectionTitles?.primaryHeading, 'Shipment & Tracking Status');
  assert.equal(trackNoIdEn.structured.sectionTitles?.insightHeading, 'Logistics Details');
  assert.ok(
    trackNoIdEn.structured.recommendedNextActions.filter((a) => a.kind === 'run_prompt').length >= 2
  );
  assert.ok(
    trackNoIdEn.structured.recommendedNextActions.some((a) => a.route?.startsWith('/tracking'))
  );

  // With specific Container ID (Arabic)
  const trackWithId = await runGroundedCopilotQuery('تتبع الحاوية MSCU4829104', {
    session: ADMIN_SESSION,
    locale: 'ar',
    preferLocal: true,
  });
  assert.equal(trackWithId.intent, 'cargo_tracking');
  assert.equal(trackWithId.cargoMatches[0]?.containerNumber, 'MSCU4829104');
  assert.ok(
    trackWithId.actions.some(
      (a) => a.route?.startsWith('/tracking') && a.route.includes('search=MSCU4829104')
    ),
    'Tracking with ID must generate direct /tracking?search=ID deep-link'
  );
});

test('Dynamic section headings adapt accurately to Help, Tracking, and Fleet intents in AR & EN', async () => {
  const helpAr = await runGroundedCopilotQuery('كيف استخدم الحساب', {
    session: ADMIN_SESSION,
    locale: 'ar',
    preferLocal: true,
  });
  assert.equal(helpAr.structured.sectionTitles?.primaryHeading, 'دليل الاستخدام والصلاحيات');
  assert.equal(helpAr.structured.sectionTitles?.insightHeading, 'نصائح التنقل السريع');

  const helpEn = await runGroundedCopilotQuery('How do I use this?', {
    session: ADMIN_SESSION,
    locale: 'en',
    preferLocal: true,
  });
  assert.equal(helpEn.structured.sectionTitles?.primaryHeading, 'Usage & Role Guide');
  assert.equal(helpEn.structured.sectionTitles?.insightHeading, 'Quick Navigation Tips');

  const fleetAr = await runGroundedCopilotQuery('كم عدد السفن في الميناء؟', {
    session: ADMIN_SESSION,
    locale: 'ar',
    preferLocal: true,
  });
  assert.equal(fleetAr.structured.sectionTitles?.primaryHeading, 'ملخص البيانات المباشرة');
  assert.equal(fleetAr.structured.sectionTitles?.insightHeading, 'الرؤية التشغيلية');

  const fleetEn = await runGroundedCopilotQuery('How many vessels are currently in port?', {
    session: ADMIN_SESSION,
    locale: 'en',
    preferLocal: true,
  });
  assert.equal(fleetEn.structured.sectionTitles?.primaryHeading, 'Live Fleet Brief');
  assert.equal(fleetEn.structured.sectionTitles?.insightHeading, 'Operational Insight');
});
