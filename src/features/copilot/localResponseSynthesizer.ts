import { hasCapability } from '../../security/permissions';
import {
  UserRole,
  type AuditLog,
  type Locale,
  type ModuleKey,
  type Organization,
  type RoleDefinition,
  type Warehouse,
} from '../../types/database';
import type {
  ContainerCargoSummary,
  CopilotActionTrigger,
  CopilotIntent,
  CopilotRecommendedAction,
  CopilotStructuredBrief,
  FreightCostBreakdown,
  VesselBreakdownSummary,
} from './copilotTypes';
import type { ParsedSmartQuery } from './smartQueryParser';

export interface SampleTrackingRef {
  code: string;
  kind: 'container' | 'bl';
  hintEn: string;
  hintAr: string;
}

interface SynthesisInput {
  locale: Locale;
  intent: CopilotIntent;
  parsed: ParsedSmartQuery;
  isPublicSafe: boolean;
  roleDefinition: RoleDefinition;
  fleetSummary: VesselBreakdownSummary;
  focusedVesselId?: string;
  cargoMatches: ContainerCargoSummary[];
  freightEstimates: FreightCostBreakdown[];
  organizations: Organization[];
  matchedOrg?: Organization;
  warehouses: Warehouse[];
  auditLogs: AuditLog[];
  sampleTrackingRefs?: SampleTrackingRef[];
  actions: CopilotActionTrigger[];
  canAssignBerth: boolean;
  canAccessClearance: boolean;
  canAccessDeliveryOrders: boolean;
  permissionDeniedReason?: {
    en: string;
    ar: string;
  };
}

function getSectionTitlesForIntent(
  intent: CopilotIntent,
  locale: Locale
): NonNullable<CopilotStructuredBrief['sectionTitles']> {
  if (locale === 'ar') {
    switch (intent) {
      case 'help_overview':
        return {
          primaryHeading: 'دليل الاستخدام والصلاحيات',
          insightHeading: 'نصائح التنقل السريع',
          actionsHeading: 'استعلامات مقترحة واختصارات',
        };
      case 'cargo_tracking':
      case 'container_cargo_lookup':
      case 'cargo_category_lookup':
        return {
          primaryHeading: 'حالة التتبع والشحنة',
          insightHeading: 'التفاصيل اللوجستية',
          actionsHeading: 'إجراءات التتبع السريعة',
        };
      case 'fleet_status':
      case 'vessel_lookup':
      case 'berth_availability':
        return {
          primaryHeading: 'ملخص البيانات المباشرة',
          insightHeading: 'الرؤية التشغيلية',
          actionsHeading: 'الخطوات التشغيلية الموصى بها',
        };
      case 'freight_estimate':
        return {
          primaryHeading: 'تقدير النقل البري والتخليص',
          insightHeading: 'تفصيل التكاليف والوجهات',
          actionsHeading: 'إجراءات التسعير والتخليص',
        };
      case 'clearance_status':
        return {
          primaryHeading: 'حالة التخليص الجمركي',
          insightHeading: 'الإجراءات الجمركية والمستحقات',
          actionsHeading: 'الخطوات الجمركية الموصى بها',
        };
      case 'traders_directory':
        return {
          primaryHeading: 'ملخص الدليل التجاري',
          insightHeading: 'حالة التحقق والتعاملات',
          actionsHeading: 'روابط الأدلة التجارية',
        };
      case 'analytics_reports':
        return {
          primaryHeading: 'ملخص مؤشرات الأداء',
          insightHeading: 'التحليلات والتقارير',
          actionsHeading: 'روابط التحليلات والتقارير',
        };
      case 'admin_audit':
        return {
          primaryHeading: 'ملخص سجل التدقيق والأمان',
          insightHeading: 'الحوكمة والصلاحيات',
          actionsHeading: 'روابط الإدارة والتدقيق',
        };
      case 'permission_denied':
        return {
          primaryHeading: 'الوصول مقيد — صلاحيات غير كافية',
          insightHeading: 'حدود صلاحيات دورك النشط',
          actionsHeading: 'بدائل مسموحة لدورك',
        };
      default:
        return {
          primaryHeading: 'ملخص البيانات المباشرة',
          insightHeading: 'الرؤية التشغيلية',
          actionsHeading: 'الخطوات التشغيلية الموصى بها',
        };
    }
  }

  switch (intent) {
    case 'help_overview':
      return {
        primaryHeading: 'Usage & Role Guide',
        insightHeading: 'Quick Navigation Tips',
        actionsHeading: 'Quick Prompts & Shortcuts',
      };
    case 'cargo_tracking':
    case 'container_cargo_lookup':
    case 'cargo_category_lookup':
      return {
        primaryHeading: 'Shipment & Tracking Status',
        insightHeading: 'Logistics Details',
        actionsHeading: 'Quick Tracking Actions',
      };
    case 'fleet_status':
    case 'vessel_lookup':
    case 'berth_availability':
      return {
        primaryHeading: 'Live Fleet Brief',
        insightHeading: 'Operational Insight',
        actionsHeading: 'Recommended Next Actions',
      };
    case 'freight_estimate':
      return {
        primaryHeading: 'Inland Freight & Clearance Estimate',
        insightHeading: 'Cost Breakdown & Corridors',
        actionsHeading: 'Quote & Clearance Actions',
      };
    case 'clearance_status':
      return {
        primaryHeading: 'Customs Clearance Status',
        insightHeading: 'Compliance & Dues Insight',
        actionsHeading: 'Recommended Clearance Actions',
      };
    case 'traders_directory':
      return {
        primaryHeading: 'Trade Directory Summary',
        insightHeading: 'KYC & Trade Activity',
        actionsHeading: 'Directory Shortcuts',
      };
    case 'analytics_reports':
      return {
        primaryHeading: 'Port Performance Summary',
        insightHeading: 'Analytics & Reporting Insight',
        actionsHeading: 'Analytics & Reports Shortcuts',
      };
    case 'admin_audit':
      return {
        primaryHeading: 'Security & Audit Summary',
        insightHeading: 'Governance & Access Insight',
        actionsHeading: 'Admin & Audit Actions',
      };
    case 'permission_denied':
      return {
        primaryHeading: 'Access Restricted — Insufficient Role Permissions',
        insightHeading: 'Active Role Permission Boundary',
        actionsHeading: 'Permitted Alternatives',
      };
    default:
      return {
        primaryHeading: 'Live Fleet Brief',
        insightHeading: 'Operational Insight',
        actionsHeading: 'Recommended Next Actions',
      };
  }
}

const MODULE_LABELS: Record<ModuleKey, { en: string; ar: string }> = {
  vessels: { en: 'Vessels & Port Calls', ar: 'السفن والرحلات وطلبات الرسو' },
  cargo: { en: 'Manifests, Shipments & Containers', ar: 'المنافيست والشحنات والحاويات' },
  traders: { en: 'Traders, Carriers & Agents', ar: 'التجار والخطوط والوكلاء' },
  infrastructure: { en: 'Terminals, Berths & Warehouses', ar: 'المحطات والأرصفة والمستودعات' },
  tracking: { en: 'Cargo Tracking & Maritime Map', ar: 'تتبع الشحنات والخريطة البحرية' },
  documents: { en: 'Document Verification', ar: 'التوثيق والمستندات' },
  clearance: { en: 'Customs Clearance & Delivery Orders', ar: 'التخليص الجمركي وأذونات التسليم' },
  finance: { en: 'Fees, Duties & Financial Reports', ar: 'الرسوم الجمركية والتقارير المالية' },
  admin: { en: 'Users, Roles & Audit Logs', ar: 'إدارة المستخدمين والأدوار والتدقيق' },
  public_portal: { en: 'Public Tracking Portal', ar: 'بوابة التتبع العامة' },
};

function fmtUsd(amount: number): string {
  return `$${Math.round(amount).toLocaleString('en-US')}`;
}

function joinList(items: string[], locale: Locale): string {
  if (items.length === 0) return locale === 'ar' ? 'لا يوجد' : 'none';
  if (items.length === 1) return items[0];
  const sep = locale === 'ar' ? '، ' : ', ';
  const lastSep = locale === 'ar' ? ' و' : ' and ';
  return `${items.slice(0, -1).join(sep)}${lastSep}${items[items.length - 1]}`;
}

/**
 * Formats an Arabic vessel name cleanly without duplicating prefixes like "السفينة سفينة ..."
 * and without leaving nested parentheses like "((محاكاة))" when embedded in prose.
 */
export function formatArabicVesselLabel(
  nameAr: string | undefined,
  nameEn: string,
  options?: { withPrefix?: boolean; stripSimTag?: boolean }
): string {
  const raw = (nameAr?.trim() || nameEn.trim()).replace(/\s+/g, ' ');
  const cleaned = options?.stripSimTag
    ? raw.replace(/\s*\((?:محاكاة|Sim)\)\s*/gi, '').trim()
    : raw;

  if (!options?.withPrefix) {
    return cleaned;
  }

  // Already starts with a vessel class word (سفينة / السفينة / ناقلة / الناقلة / عبارة / قاطرة)
  if (/^(?:ال)?(?:سفينة|ناقلة|عبارة|قاطرة)\s+/.test(cleaned)) {
    return cleaned;
  }
  return `السفينة ${cleaned}`;
}

function buildActionFromTrigger(
  trigger: CopilotActionTrigger,
  locale: Locale,
  overrideLabel?: string
): CopilotRecommendedAction {
  return {
    id: `rec-${trigger.id}`,
    label: overrideLabel ?? (locale === 'ar' ? trigger.labelAr : trigger.labelEn),
    kind: trigger.kind,
    emphasis: trigger.emphasis,
    route: trigger.route,
    vesselId: trigger.vesselId,
    promptText: trigger.promptText,
    freightDefaults: trigger.freightDefaults,
  };
}

function buildSafeRolePrompts(input: SynthesisInput): CopilotRecommendedAction[] {
  const { locale, roleDefinition, isPublicSafe, sampleTrackingRefs = [] } = input;
  const role = roleDefinition.role;
  const actions: CopilotRecommendedAction[] = [];

  if (isPublicSafe || hasCapability(role, 'canViewVessels')) {
    actions.push({
      id: 'safe-prompt-vessels',
      label: locale === 'ar' ? 'كم عدد السفن في الميناء؟' : 'How many vessels are currently in port?',
      kind: 'run_prompt',
      emphasis: 'primary',
      promptText:
        locale === 'ar' ? 'كم عدد السفن في الميناء؟' : 'How many vessels are currently in port?',
    });
  }

  if (isPublicSafe) {
    actions.push({
      id: 'safe-prompt-public-track',
      label:
        locale === 'ar' ? 'تتبع البوليصة BL-MSK-ADN-260884' : 'Track B/L BL-MSK-ADN-260884',
      kind: 'run_prompt',
      emphasis: 'secondary',
      promptText:
        locale === 'ar'
          ? 'تتبع الحالة العامة للبوليصة BL-MSK-ADN-260884'
          : 'Track public shipment status for BL-MSK-ADN-260884',
    });
  } else if (hasCapability(role, 'canViewContainers') || hasCapability(role, 'canViewShipments')) {
    const sampleRef = sampleTrackingRefs[0]?.code;
    if (sampleRef) {
      actions.push({
        id: `safe-prompt-track-${sampleRef}`,
        label:
          locale === 'ar' ? `تتبع ${sampleRef}` : `Track ${sampleRef}`,
        kind: 'run_prompt',
        emphasis: actions.length === 0 ? 'primary' : 'secondary',
        promptText:
          locale === 'ar' ? `تتبع ${sampleRef}` : `Track ${sampleRef}`,
      });
    } else if (hasCapability(role, 'canViewClearance')) {
      actions.push({
        id: 'safe-prompt-clearance',
        label:
          locale === 'ar' ? 'عرض حالة الشحنات بالتخليص' : 'Check shipments in clearance',
        kind: 'run_prompt',
        emphasis: actions.length === 0 ? 'primary' : 'secondary',
        promptText:
          locale === 'ar'
            ? 'ما حالة الشحنات في التخليص الجمركي؟'
            : 'Check clearance status for active shipments',
      });
    }
  }

  if (!isPublicSafe && hasCapability(role, 'canViewBerths') && role === UserRole.VESSEL_OPS) {
    actions.push({
      id: 'safe-prompt-berths',
      label: locale === 'ar' ? 'الأرصفة المتاحة حالياً' : 'Show available berths',
      kind: 'run_prompt',
      emphasis: 'secondary',
      promptText:
        locale === 'ar' ? 'ما هي الأرصفة المتاحة حالياً؟' : 'Show available berths right now',
    });
  } else if (!isPublicSafe && role === UserRole.FINANCE_OFFICER) {
    actions.push({
      id: 'safe-prompt-finance-dues',
      label:
        locale === 'ar' ? 'الشحنات بانتظار سداد الرسوم' : 'Shipments awaiting payment',
      kind: 'run_prompt',
      emphasis: actions.length === 0 ? 'primary' : 'secondary',
      promptText:
        locale === 'ar'
          ? 'ما هي الشحنات التي تنتظر سداد الرسوم؟'
          : 'Which shipments are awaiting payment?',
    });
  } else {
    actions.push({
      id: 'safe-prompt-freight',
      label:
        locale === 'ar' ? 'تكلفة النقل إلى صنعاء' : "Estimate Freight Cost to Sana'a",
      kind: 'run_prompt',
      emphasis: 'secondary',
      promptText:
        locale === 'ar'
          ? 'قدّر تكلفة النقل البري لحاوية 40 قدم من ميناء عدن إلى صنعاء'
          : "Estimate inland transport cost for a 40ft container from Aden to Sana'a",
    });
  }

  return actions.slice(0, 3);
}

function synthesizePermissionDeniedBrief(input: SynthesisInput): CopilotStructuredBrief {
  const { locale, roleDefinition, isPublicSafe, permissionDeniedReason } = input;
  const roleLabel = isPublicSafe
    ? locale === 'ar'
      ? 'زائر البوابة العامة'
      : 'Public Portal Visitor'
    : locale === 'ar'
      ? roleDefinition.labelAr
      : roleDefinition.labelEn;

  const safePrompts = buildSafeRolePrompts(input);
  safePrompts.push({
    id: 'denied-show-role-guide',
    label: locale === 'ar' ? 'عرض صلاحيات ودليل حسابي' : 'View My Role Capabilities & Guide',
    kind: 'run_prompt',
    emphasis: 'secondary',
    promptText: locale === 'ar' ? 'كيف استخدم الحساب؟' : 'How do I use this account?',
  });

  if (locale === 'ar') {
    return {
      dataBrief:
        permissionDeniedReason?.ar ??
        `تم رفض الوصول: هذا الاستعلام يتجاوز صلاحيات دورك النشط «${roleLabel}» بموجب سياسة التحكم بالوصول (RBAC). لم يتم استرجاع أو كشف أي بيانات مقيدة.`,
      operationalAndCostInsight: `نطاق صلاحيات دور «${roleLabel}»: ${
        isPublicSafe
          ? 'جداول السفن العامة، التتبع العام المعتمد، وتقديرات النقل البري القياسية فقط.'
          : roleDefinition.scopeSummaryAr
      } إذا كنت بحاجة إلى هذه البيانات، يرجى استخدام حساب مخوّل أو التواصل مع مدير النظام الأعلى.`,
      recommendedNextActions: safePrompts.slice(0, 4),
    };
  }

  return {
    dataBrief:
      permissionDeniedReason?.en ??
      `Permission Denied: This query exceeds the access level of your active role (${roleLabel}) under zero-trust RBAC enforcement. No restricted records or fields were retrieved.`,
    operationalAndCostInsight: `Permitted scope for ${roleLabel}: ${
      isPublicSafe
        ? 'public vessel schedules, approved public milestone tracking, and standard inland corridor freight benchmarks only.'
        : roleDefinition.scopeSummaryEn
    } Please switch to an authorized role or contact the Super Admin if you require access.`,
    recommendedNextActions: safePrompts.slice(0, 4),
  };
}

function synthesizeHelpOverview(input: SynthesisInput): CopilotStructuredBrief {
  const { locale, roleDefinition, isPublicSafe, canAssignBerth, canAccessClearance } = input;
  const role = roleDefinition.role;
  const enabledModules = (Object.keys(roleDefinition.permissions) as ModuleKey[])
    .filter((mod) => (roleDefinition.permissions[mod]?.length ?? 0) > 0)
    .map((mod) => (locale === 'ar' ? MODULE_LABELS[mod].ar : MODULE_LABELS[mod].en));

  const actions: CopilotRecommendedAction[] = buildSafeRolePrompts(input);

  if (canAssignBerth && hasCapability(role, 'canViewBerths')) {
    actions.push({
      id: 'help-nav-berths',
      label: locale === 'ar' ? 'الانتقال إلى إدارة الأرصفة' : 'Open Berths Control Desk',
      kind: 'navigate',
      emphasis: 'secondary',
      route: '/berths',
    });
  } else if (canAccessClearance && hasCapability(role, 'canViewClearance')) {
    actions.push({
      id: 'help-nav-clearance',
      label: locale === 'ar' ? 'الانتقال إلى التخليص الجمركي' : 'Open Customs Clearance Desk',
      kind: 'navigate',
      emphasis: 'secondary',
      route: '/clearance',
    });
  } else if (!isPublicSafe && hasCapability(role, 'canViewWarehouses')) {
    actions.push({
      id: 'help-nav-warehouses',
      label: locale === 'ar' ? 'الانتقال إلى المستودعات والساحات' : 'Open Warehouses & Yard',
      kind: 'navigate',
      emphasis: 'secondary',
      route: '/warehouses',
    });
  } else if (!isPublicSafe && hasCapability(role, 'canViewManifests')) {
    actions.push({
      id: 'help-nav-manifests',
      label: locale === 'ar' ? 'الانتقال إلى قوائم الشحن' : 'Open Cargo Manifests',
      kind: 'navigate',
      emphasis: 'secondary',
      route: '/manifests',
    });
  } else if (hasCapability(role, 'canViewTrackingMap')) {
    actions.push({
      id: 'help-nav-tracking',
      label: locale === 'ar' ? 'فتح خريطة التتبع البحري' : 'Open Maritime Tracking Map',
      kind: 'navigate',
      emphasis: 'secondary',
      route: isPublicSafe ? '/tracking?public=1' : '/tracking',
    });
  }

  if (locale === 'ar') {
    const roleTitle = isPublicSafe ? 'زائر البوابة العامة' : roleDefinition.labelAr;
    const scopeSummary = isPublicSafe
      ? 'وصول عام آمن لجدول السفن والتتبع المعتمد وتقدير النقل البري مع إخفاء البيانات التجارية والمالية'
      : roleDefinition.scopeSummaryAr;

    return {
      dataBrief: `دورك النشط حالياً هو «${roleTitle}» (${scopeSummary}). الوحدات المتاحة لحسابك تشمل: ${joinList(enabledModules.slice(0, 6), 'ar')}.`,
      operationalAndCostInsight: isPublicSafe
        ? 'يمكنك التنقل من القائمة الجانبية لاستعراض جدول السفن وبوابة التتبع العامة، أو استخدام هذا المساعد مباشرة للاستعلام عن حركة الميناء وتتبع البوالص المعتمدة وحساب تكلفة النقل البري إلى صنعاء وتعز والمكلا ومناطق عدن. يمكنك أيضاً تبديل دور الحساب من قائمة الملف الشخصي أعلى الشاشة لتجربة صلاحيات فرق الميناء.'
        : 'استخدم القائمة الجانبية للتنقل بين الوحدات المصرحة لدورك فقط، والبحث الشامل (⌘K) للوصول السريع للسجلات المتاحة، أو قائمة الملف الشخصي أعلى الشاشة لتبديل اللغة والمظهر أو محاكاة الأدوار. اكتب أي سؤال ضمن نطاق صلاحياتك للحصول على بيانات فورية وأزرار تنفيذ مباشرة.',
      recommendedNextActions: actions,
    };
  }

  const roleTitle = isPublicSafe ? 'Public Portal Visitor' : roleDefinition.labelEn;
  const scopeSummary = isPublicSafe
    ? 'Public-safe vessel schedules, approved tracking milestones, and corridor freight benchmarks with commercial/financial details masked'
    : roleDefinition.scopeSummaryEn;

  return {
    dataBrief: `Your active account role is ${roleTitle} (${scopeSummary}). Enabled modules for this session: ${joinList(enabledModules.slice(0, 6), 'en')}.`,
    operationalAndCostInsight: isPublicSafe
      ? 'Use the sidebar to browse public vessel schedules and the tracking map, or ask this Copilot directly for live vessel counts, public B/L status, and Aden inland corridor freight estimates. You can switch roles anytime from the top-right profile menu to preview internal port workflows.'
      : 'Use the left sidebar to navigate modules authorized for your role, press ⌘K for scoped global search, or switch roles/language/theme in the top bar. Ask this Copilot any operational question within your role scope to query live data and trigger safe actions.',
    recommendedNextActions: actions,
  };
}

function synthesizeFleetOrBerthBrief(input: SynthesisInput): CopilotStructuredBrief {
  const { locale, intent, fleetSummary, isPublicSafe, actions } = input;
  const activeOps =
    fleetSummary.statusBreakdown.berthed + fleetSummary.statusBreakdown.cargoOps;
  const anchored =
    fleetSummary.statusBreakdown.anchorage + fleetSummary.statusBreakdown.approaching;
  const enRoute = fleetSummary.statusBreakdown.enRoute;

  const typeParts = fleetSummary.byType.map((t) =>
    locale === 'ar' ? `${t.count} ${t.labelAr}` : `${t.count} ${t.labelEn}${t.count > 1 ? 's' : ''}`
  );
  const originParts = fleetSummary.originPorts
    .slice(0, 4)
    .map((o) => (locale === 'ar' ? `${o.nameAr} (${o.code})` : `${o.nameEn} (${o.code})`));
  const flagParts = fleetSummary.flagStates
    .slice(0, 4)
    .map((f) => (locale === 'ar' ? `${f.nameAr} (${f.count})` : `${f.nameEn} (${f.count})`));

  const availableBerthList = fleetSummary.availableBerths.map(
    (b) => `${b.code} (${b.terminalCode} · ${b.maxLoaMeters}m / ${b.maxDraftMeters}m)`
  );
  const totalDischargeTeu = fleetSummary.vessels.reduce((sum, v) => sum + v.containersToDischarge, 0);
  const totalDischargeMt = fleetSummary.vessels.reduce((sum, v) => sum + v.cargoToDischargeMt, 0);
  const unassignedVessels = fleetSummary.vessels.filter((v) => v.needsBerthAssignment);

  const clickableActions = actions.map((act) => buildActionFromTrigger(act, locale));

  if (locale === 'ar') {
    const statusPartsAr: string[] = [];
    if (activeOps > 0) statusPartsAr.push(`${activeOps} راسية/قيد عمليات الشحن`);
    if (anchored > 0) statusPartsAr.push(`${anchored} في المخطاف/الاقتراب`);
    if (enRoute > 0) statusPartsAr.push(`${enRoute} في الطريق إلى الميناء`);

    const dataBrief =
      intent === 'berth_availability'
        ? `تتوفر حالياً ${fleetSummary.availableBerths.length} أرصفة جاهزة للاستقبال في ميناء عدن: ${availableBerthList.length > 0 ? joinList(availableBerthList, 'ar') : 'جميع الأرصفة مشغولة أو محجوزة حالياً'}. كما توجد ${fleetSummary.totalInPort} سفن نشطة ضمن حركة الميناء (${joinList(statusPartsAr, 'ar')}).`
        : `توجد حالياً ${fleetSummary.totalInPort} سفن نشطة في نطاق ميناء عدن: ${joinList(typeParts, 'ar')}. توزيع الحالة: ${joinList(statusPartsAr, 'ar')}، قادمة من ${joinList(originParts, 'ar')}، وترفع أعلام ${joinList(flagParts, 'ar')}.`;

    const leadVesselAr = unassignedVessels[0]
      ? formatArabicVesselLabel(unassignedVessels[0].nameAr, unassignedVessels[0].name, {
          withPrefix: false,
          stripSimTag: true,
        })
      : '';

    const insight =
      unassignedVessels.length > 0
        ? `توجد ${unassignedVessels.length} سفن بانتظار تخصيص رصيف — أبرزها ${leadVesselAr} — مقابل ${fleetSummary.availableBerths.length} رصيف متاح حالياً. حجم التفريغ المجدول يبلغ ${totalDischargeTeu.toLocaleString('en-US')} حاوية و${totalDischargeMt.toLocaleString('en-US')} طن متري، مما يستدعي سرعة جدولة الرسو لتفادي رسوم تأخير السفن.`
        : `كافة السفن النشطة داخل الميناء مرتبطة بأرصفة محددة، بحجم تفريغ مجدول قدره ${totalDischargeTeu.toLocaleString('en-US')} حاوية و${totalDischargeMt.toLocaleString('en-US')} طن متري عبر محطات الميناء.${isPublicSafe ? ' البيانات التجارية الخاصة محجوبة في وضع البوابة العامة.' : ''}`;

    return {
      dataBrief,
      operationalAndCostInsight: insight,
      recommendedNextActions: clickableActions,
    };
  }

  const statusPartsEn: string[] = [];
  if (activeOps > 0) statusPartsEn.push(`${activeOps} berthed/active cargo ops`);
  if (anchored > 0) statusPartsEn.push(`${anchored} at anchorage/approaching`);
  if (enRoute > 0) statusPartsEn.push(`${enRoute} inbound en route`);

  const dataBrief =
    intent === 'berth_availability'
      ? `Port of Aden currently has ${fleetSummary.availableBerths.length} available berth(s): ${availableBerthList.length > 0 ? joinList(availableBerthList, 'en') : 'none currently free'}. Across the active port schedule, ${fleetSummary.totalInPort} vessels are tracked (${joinList(statusPartsEn, 'en')}).`
      : `There are currently ${fleetSummary.totalInPort} active vessels in the Port of Aden schedule: ${joinList(typeParts, 'en')}. Status breakdown: ${joinList(statusPartsEn, 'en')}. Voyages originate from ${joinList(originParts, 'en')} under ${joinList(flagParts, 'en')} flags.`;

  const leadVesselEn = unassignedVessels[0]
    ? unassignedVessels[0].name.replace(/\s*\(Sim\)\s*/gi, '').trim()
    : '';

  const insight =
    unassignedVessels.length > 0
      ? `${unassignedVessels.length} vessel(s) await berth allocation — led by ${leadVesselEn} (LOA ${unassignedVessels[0].lengthOverallMeters}m · draft ${unassignedVessels[0].maxDraftMeters}m) — with ${fleetSummary.availableBerths.length} compatible berth(s) open. Scheduled discharge totals ${totalDischargeTeu.toLocaleString('en-US')} containers and ${totalDischargeMt.toLocaleString('en-US')} MT; prompt berthing minimizes anchorage demurrage.`
      : `All active port vessels have confirmed quay assignments covering ${totalDischargeTeu.toLocaleString('en-US')} discharge containers and ${totalDischargeMt.toLocaleString('en-US')} MT of cargo.${isPublicSafe ? ' Commercial manifests and trader records remain masked under Public Portal privacy rules.' : ''}`;

  return {
    dataBrief,
    operationalAndCostInsight: insight,
    recommendedNextActions: clickableActions,
  };
}

function synthesizeVesselLookupBrief(input: SynthesisInput): CopilotStructuredBrief {
  const { locale, fleetSummary, focusedVesselId, isPublicSafe, actions } = input;
  const v =
    fleetSummary.vessels.find((item) => item.id === focusedVesselId) ??
    fleetSummary.vessels[0];

  if (!v) return synthesizeFleetOrBerthBrief(input);

  const compatibleBerths = fleetSummary.availableBerths.filter(
    (b) =>
      b.allowedVesselTypes.includes(v.type) &&
      b.maxLoaMeters >= v.lengthOverallMeters &&
      b.maxDraftMeters >= v.maxDraftMeters
  );
  const clickableActions = actions.map((act) => buildActionFromTrigger(act, locale));

  if (locale === 'ar') {
    const vesselTitleAr = formatArabicVesselLabel(v.nameAr, v.name, {
      withPrefix: true,
      stripSimTag: true,
    });
    const berthText = v.berthCode
      ? `الرصيف ${v.berthCode} (${v.terminalCode ?? 'YEADE'})`
      : 'بدون رصيف مخصص حالياً — المخطاف أو الاقتراب';
    const dataBrief = `${vesselTitleAr} (${v.imoNumber}) من فئة ${v.typeLabelAr} وترفع علم ${v.flagCountryAr}، حالتها الحالية: ${v.statusLabelAr} عند ${berthText}، قادمة من ${v.originPortAr ?? 'غير محدد'} بطول ${v.lengthOverallMeters}م وغاطس ${v.maxDraftMeters}م.`;
    const insight = v.needsBerthAssignment
      ? `تنتظر تخصيص رصيف، ويوجد ${compatibleBerths.length} رصيف متاح مطابق هندسياً لأبعادها${compatibleBerths.length > 0 ? `: ${compatibleBerths.map((b) => b.code).join('، ')}` : ' — يتطلب جدولة نافذة قادمة'}. حمولتها المجدولة للتفريغ: ${v.containersToDischarge} حاوية و${v.cargoToDischargeMt.toLocaleString('en-US')} طن.`
      : `عمليات التفريغ المجدولة تشمل ${v.containersToDischarge} حاوية و${v.cargoToDischargeMt.toLocaleString('en-US')} طن متري.${isPublicSafe ? ' التفاصيل التجارية للبيان محجوبة في وضع الزائر العام.' : ' يمكنك فحص توزيع الحاويات مباشرة عبر عارض الشحن ثلاثي الأبعاد.'}`;

    return {
      dataBrief,
      operationalAndCostInsight: insight,
      recommendedNextActions: clickableActions,
    };
  }

  const cleanNameEn = v.name.replace(/\s*\(Sim\)\s*/gi, '').trim();
  const berthText = v.berthCode
    ? `Berth ${v.berthCode} (${v.terminalCode ?? 'YEADE'})`
    : 'unassigned — Anchorage / Approaching';
  const dataBrief = `${cleanNameEn} (IMO ${v.imoNumber}) is a ${v.flagCountryEn}-flagged ${v.typeLabelEn} arriving from ${v.originPortEn ?? 'international corridor'}. Current status: ${v.statusLabelEn} at ${berthText} (LOA ${v.lengthOverallMeters}m · Max Draft ${v.maxDraftMeters}m).`;
  const insight = v.needsBerthAssignment
    ? `This vessel requires quay allocation; ${compatibleBerths.length} available berth(s) satisfy its LOA, draft, and vessel-class constraints${compatibleBerths.length > 0 ? `: ${compatibleBerths.map((b) => b.code).join(', ')}` : ' — schedule next open window'}. Planned discharge: ${v.containersToDischarge} containers / ${v.cargoToDischargeMt.toLocaleString('en-US')} MT.`
    : `Scheduled discharge workload is ${v.containersToDischarge} containers and ${v.cargoToDischargeMt.toLocaleString('en-US')} MT.${isPublicSafe ? ' Commercial manifest and consignee details are masked under Public Portal privacy rules.' : ' Inspect deck/hold bay tiers and customs clearance status directly in the 3D Cargo Visualizer.'}`;

  return {
    dataBrief,
    operationalAndCostInsight: insight,
    recommendedNextActions: clickableActions,
  };
}

function synthesizeCargoOrClearanceBrief(input: SynthesisInput): CopilotStructuredBrief {
  const {
    locale,
    intent,
    cargoMatches,
    freightEstimates,
    isPublicSafe,
    parsed,
    actions,
    sampleTrackingRefs = [],
  } = input;

  if (cargoMatches.length === 0) {
    const dynamicClickable = actions.map((act) => buildActionFromTrigger(act, locale));
    const hasExplicitId = Boolean(
      parsed.containerNumber ||
        parsed.billOfLading ||
        parsed.shipmentRef ||
        parsed.manifestNumber ||
        parsed.clearanceRef
    );
    const isTrackingPromptWithoutId =
      !hasExplicitId &&
      (intent === 'cargo_tracking' ||
        parsed.asksTracking ||
        parsed.asksShipments ||
        parsed.asksContainers);

    const activeSamples =
      sampleTrackingRefs.length > 0
        ? sampleTrackingRefs.slice(0, 3)
        : [
            {
              code: 'BL-MSK-ADN-260884',
              kind: 'bl' as const,
              hintEn: 'Public B/L',
              hintAr: 'بوليصة شحن',
            },
          ];

    const trackingPageAction: CopilotRecommendedAction = {
      id: 'track-open-page',
      label: locale === 'ar' ? 'فتح صفحة تتبع البضائع' : 'Open Cargo Tracking Page',
      kind: 'locate_map',
      emphasis: 'primary',
      route: isPublicSafe ? '/tracking?public=1' : '/tracking',
    };

    const hasTrackingLinkAlready = dynamicClickable.some((a) => a.route?.startsWith('/tracking'));

    if (isTrackingPromptWithoutId) {
      const sampleChips: CopilotRecommendedAction[] = activeSamples.map((sample, idx) => ({
        id: `track-sample-${sample.code}`,
        label:
          locale === 'ar'
            ? `${sample.kind === 'container' ? 'حاوية' : 'بوليصة'}: ${sample.code}`
            : `${sample.kind === 'container' ? 'Container' : 'B/L'}: ${sample.code}`,
        kind: 'run_prompt',
        emphasis: idx === 0 && !hasTrackingLinkAlready ? 'secondary' : 'secondary',
        promptText:
          locale === 'ar'
            ? `تتبع ${sample.code}`
            : `Track ${sample.code}`,
      }));

      const extraNavButtons = dynamicClickable.filter((a) => !a.route?.startsWith('/tracking'));
      const trackingButton =
        dynamicClickable.find((a) => a.route?.startsWith('/tracking')) ?? trackingPageAction;

      const combinedActions: CopilotRecommendedAction[] = [
        trackingButton,
        ...sampleChips,
        ...extraNavButtons,
      ].slice(0, 6);

      const sampleCodesText = activeSamples.map((s) => s.code).join(' · ');

      if (locale === 'ar') {
        return {
          dataBrief: `لتتبع بضاعتك أو شحنتك فوراً، يرجى إدخال رقم الحاوية (مثل MSCU4829104) أو رقم بوليصة الشحن (مثل BL-MSK-ADN-260884)، أو اختيار أحد السجلات النشطة في قاعدة البيانات أدناه: ${sampleCodesText}.`,
          operationalAndCostInsight: isPublicSafe
            ? 'يعرض التتبع العام مسار الشحنة، السفينة الناقلة، المحطة، ومرحلة الإنجاز المعتمدة مع حماية سرية البيانات التجارية. يمكنك أيضاً فتح صفحة التتبع المباشر لاستعراض الخريطة البحرية.'
            : 'عند تحديد رقم الحاوية أو البوليصة سأعرض لك موقعها الدقيق في الساحة أو على متن السفينة، الرصيف المخصص، مرحلة التخليص الجمركي، وتقدير تكلفة النقل البري مباشرة.',
          recommendedNextActions: combinedActions,
        };
      }

      return {
        dataBrief: `To track your cargo right away, enter a Container Number (e.g., MSCU4829104) or Bill of Lading (e.g., BL-MSK-ADN-260884), or select one of the active database references below: ${sampleCodesText}.`,
        operationalAndCostInsight: isPublicSafe
          ? 'Public cargo tracking returns approved shipment milestones, vessel name, and terminal status while masking commercial fields. You can also jump directly to the live Tracking page.'
          : 'Once an ID is provided, I will retrieve its live vessel/berth or yard coordinates, customs clearance stage, assigned trader, and inland delivery estimate.',
        recommendedNextActions: combinedActions,
      };
    }

    if (locale === 'ar') {
      const sampleChipsAr: CopilotRecommendedAction[] = activeSamples.slice(0, 2).map((s) => ({
        id: `fallback-sample-${s.code}`,
        label: `تجربة تتبع ${s.code}`,
        kind: 'run_prompt',
        emphasis: dynamicClickable.length === 0 ? 'primary' : 'secondary',
        promptText: `تتبع ${s.code}`,
      }));
      const fallbackActions: CopilotRecommendedAction[] = [
        ...dynamicClickable,
        ...(hasTrackingLinkAlready ? [] : [trackingPageAction]),
        ...sampleChipsAr,
      ].slice(0, 6);

      return {
        dataBrief: isPublicSafe
          ? 'لم يتم العثور على سجل تتبع عام معتمد مطابق لرقم الحاوية أو البوليصة المدخل.'
          : 'لم يتم العثور على حاوية أو بوليصة شحن مطابقة ضمن نطاق صلاحيات دورك الحالي.',
        operationalAndCostInsight: isPublicSafe
          ? 'تتيح البوابة العامة الاستعلام عن البوالص المعتمدة للنشر فقط (مثل BL-MSK-ADN-260884) مع حجب أسماء التجار والقيم المالية.'
          : 'تحقق من صيغة رقم الحاوية (11 خانة) أو رقم البوليصة، أو اختر أحد السجلات النشطة أدناه لتجربة التتبع المباشر.',
        recommendedNextActions: fallbackActions,
      };
    }

    const sampleChipsEn: CopilotRecommendedAction[] = activeSamples.slice(0, 2).map((s) => ({
      id: `fallback-sample-${s.code}`,
      label: `Try tracking ${s.code}`,
      kind: 'run_prompt',
      emphasis: dynamicClickable.length === 0 ? 'primary' : 'secondary',
      promptText: `Track ${s.code}`,
    }));
    const fallbackActions: CopilotRecommendedAction[] = [
      ...dynamicClickable,
      ...(hasTrackingLinkAlready ? [] : [trackingPageAction]),
      ...sampleChipsEn,
    ].slice(0, 6);

    return {
      dataBrief: isPublicSafe
        ? 'No public-approved tracking record matched the queried container or Bill of Lading reference.'
        : 'No matching container, shipment, or clearance record was found within your active RBAC scope.',
      operationalAndCostInsight: isPublicSafe
        ? 'The Public Portal only surfaces port-approved milestone references (e.g., BL-MSK-ADN-260884) and strictly masks private trader manifests and financials.'
        : 'Verify the 11-character ISO Container ID or Bill of Lading number, or click an active sample record below to test live tracking.',
      recommendedNextActions: fallbackActions,
    };
  }

  const primary = cargoMatches[0];
  const primaryEst = freightEstimates[0];
  const refLabel = primary.containerNumber
    ? `${primary.containerNumber} (${primary.isoType ?? primary.containerSize})`
    : primary.billOfLadingNumber;
  const clickableActions = actions.map((act) => buildActionFromTrigger(act, locale));

  if (locale === 'ar') {
    const coordPart = primary.stowageOrYardCoords
      ? ` عند الإحداثيات ${primary.stowageOrYardCoords}`
      : '';
    const traderPart = primary.isTraderMasked
      ? 'بيانات التاجر والقيم المالية محجوبة وفق صلاحيات البوابة العامة'
      : `التاجر/المرسل إليه: ${primary.traderNameAr}`;
    const multiNote =
      cargoMatches.length > 1
        ? ` — تم العثور على ${cargoMatches.length} سجلات مطابقة معروضة أدناه.`
        : '.';

    const dataBrief = `تم تحديد ${refLabel} التابعة للبوليصة ${primary.billOfLadingNumber} في ${primary.locationLabelAr}${coordPart}، بوزن ${primary.grossWeightMt} طن متري (${primary.cargoDescriptionAr}). مرحلة التخليص الحالية: ${primary.clearanceStageAr} — ${traderPart}${multiNote}`;

    const costSnippet = primaryEst
      ? ` التقدير اللوجستي للنقل البري إلى ${primaryEst.destinationAr} (${primaryEst.distanceKm} كم · ${primaryEst.transitHoursRange}) يبلغ حوالي ${fmtUsd(primaryEst.totalEstimatedUsd)} شاملة النقل (${fmtUsd(primaryEst.inlandHaulageUsd)}) ومناولة المحطة والتخليص (${fmtUsd(primaryEst.terminalHandlingUsd + primaryEst.customsClearanceEstimateUsd)}).`
      : '';
    const duesSnippet =
      !isPublicSafe && primary.financialSummary?.totalPayableUsd !== undefined
        ? ` الرسوم الجمركية والمينائية المسجلة: ${fmtUsd(primary.financialSummary.totalPayableUsd)} (${primary.financialSummary.isPaid ? 'مسددة' : 'مستحقة السداد'}).`
        : '';

    return {
      dataBrief,
      operationalAndCostInsight: `${primary.proactiveGuidanceAr}${duesSnippet}${costSnippet}`,
      recommendedNextActions: clickableActions,
    };
  }

  const coordPart = primary.stowageOrYardCoords
    ? ` at coordinates ${primary.stowageOrYardCoords}`
    : '';
  const traderPart = primary.isTraderMasked
    ? 'commercial trader and financial fields are masked under Public Portal privacy rules'
    : `assigned to ${primary.traderNameEn}`;
  const multiNote =
    cargoMatches.length > 1
      ? ` — ${cargoMatches.length} matching records listed below.`
      : '.';

  const dataBrief = `Located ${refLabel} under B/L ${primary.billOfLadingNumber} at ${primary.locationLabelEn}${coordPart} (${primary.grossWeightMt} MT · ${primary.cargoDescriptionEn}). Clearance stage: ${primary.clearanceStageEn} — ${traderPart}${multiNote}`;

  const costSnippet = primaryEst
    ? ` Estimated inland delivery to ${primaryEst.destinationEn} (${primaryEst.distanceKm} km · ${primaryEst.transitHoursRange}) totals ${fmtUsd(primaryEst.totalEstimatedUsd)} including haulage (${fmtUsd(primaryEst.inlandHaulageUsd)}) plus THC & customs facilitation (${fmtUsd(primaryEst.terminalHandlingUsd + primaryEst.customsClearanceEstimateUsd)}).`
    : '';
  const duesSnippet =
    !isPublicSafe && primary.financialSummary?.totalPayableUsd !== undefined
      ? ` Assessed port & customs dues: ${fmtUsd(primary.financialSummary.totalPayableUsd)} (${primary.financialSummary.isPaid ? 'Paid' : 'Due'}).`
      : '';
  const filterPrefix =
    parsed.clearanceStatusFilter && cargoMatches.length > 1
      ? `Filtered ${cargoMatches.length} shipments matching your clearance criteria. `
      : '';

  return {
    dataBrief,
    operationalAndCostInsight: `${filterPrefix}${primary.proactiveGuidanceEn}${duesSnippet}${costSnippet}`,
    recommendedNextActions: clickableActions,
  };
}

function synthesizeFreightEstimateBrief(input: SynthesisInput): CopilotStructuredBrief {
  const { locale, freightEstimates, cargoMatches, isPublicSafe, actions } = input;
  const primary = freightEstimates[0];
  const cargo = cargoMatches[0];

  if (!primary) return synthesizeHelpOverview(input);

  const specialUsd =
    primary.reeferSurchargeUsd + primary.hazmatEscortUsd + primary.heavyAxleSurchargeUsd;
  const compareLine = freightEstimates
    .slice(1)
    .map((e) =>
      locale === 'ar'
        ? `${e.destinationAr}: ${fmtUsd(e.totalEstimatedUsd)}`
        : `${e.destinationEn}: ${fmtUsd(e.totalEstimatedUsd)}`
    );
  const clickableActions = actions.map((act) => buildActionFromTrigger(act, locale));

  if (locale === 'ar') {
    const refPart = cargo
      ? ` للحاوية/البوليصة ${cargo.containerNumber ?? cargo.billOfLadingNumber}`
      : '';
    const rbacPart =
      isPublicSafe && cargo
        ? ' — أسماء التجار والرسوم الجمركية الخاصة محجوبة في وضع البوابة العامة'
        : '';
    const dataBrief = `التكلفة التقديرية للنقل البري والتخليص${refPart} (${primary.containerSize} · ${primary.isoType} · ${primary.weightMt} طن) من ${primary.originTerminalCode} إلى ${primary.destinationAr} (${primary.distanceKm} كم · ${primary.transitHoursRange}) هي ${fmtUsd(primary.totalEstimatedUsd)}، وتشمل النقل البري ${fmtUsd(primary.inlandHaulageUsd)}، ومناولة المحطة ${fmtUsd(primary.terminalHandlingUsd)}، والتخليص والجمارك التقديرية ${fmtUsd(primary.customsClearanceEstimateUsd)}${specialUsd > 0 ? `، وإضافات التبريد/المواد الخطرة/الوزن الزائد ${fmtUsd(specialUsd)}` : ''}${rbacPart}.`;

    const insight = `مقارنة الوجهات الأخرى من ميناء عدن: ${joinList(compareLine, 'ar')}. ${cargo ? `${cargo.proactiveGuidanceAr} ` : ''}تجهيز مستندات التخليص قبل التفريغ يخفض مخاطر رسوم الأرضيات ويسرّع خروج الشاحنة من البوابة.${isPublicSafe ? ' التقديرات مبنية على التعرفة العامة القياسية مع إخفاء القيم التجارية الخاصة.' : ''}`;

    return {
      dataBrief,
      operationalAndCostInsight: insight,
      recommendedNextActions: clickableActions,
    };
  }

  const refPart = cargo
    ? ` for ${cargo.containerNumber ?? cargo.billOfLadingNumber}`
    : '';
  const rbacPart =
    isPublicSafe && cargo
      ? ' — commercial trader and private customs fee fields are masked in Public Portal mode'
      : '';
  const dataBrief = `Estimated Port of Aden inland delivery & clearance cost${refPart} (${primary.containerSize} ${primary.isoType} · ${primary.weightMt} MT) from ${primary.originTerminalCode} to ${primary.destinationEn} (${primary.distanceKm} km · ${primary.transitHoursRange}) is ${fmtUsd(primary.totalEstimatedUsd)}: inland haulage ${fmtUsd(primary.inlandHaulageUsd)}, terminal handling (THC) ${fmtUsd(primary.terminalHandlingUsd)}, estimated customs/clearance ${fmtUsd(primary.customsClearanceEstimateUsd)}${specialUsd > 0 ? `, and special reefer/hazmat/heavy-axle surcharges ${fmtUsd(specialUsd)}` : ''}${rbacPart}.`;

  const insight = `Corridor comparison from Aden: ${joinList(compareLine, 'en')}. ${cargo ? `${cargo.proactiveGuidanceEn} ` : ''}Pre-filing clearance documents prior to discharge helps avoid yard dwell demurrage and speeds up gate-out dispatch.${isPublicSafe ? ' Tariff estimates reflect public port benchmarks; private commercial figures remain masked.' : ''}`;

  return {
    dataBrief,
    operationalAndCostInsight: insight,
    recommendedNextActions: clickableActions,
  };
}

function synthesizeTradersDirectoryBrief(input: SynthesisInput): CopilotStructuredBrief {
  const { locale, isPublicSafe, organizations, matchedOrg, actions, roleDefinition } = input;
  const clickableActions = actions.map((act) => buildActionFromTrigger(act, locale));

  if (isPublicSafe || organizations.length === 0) {
    if (locale === 'ar') {
      return {
        dataBrief: isPublicSafe
          ? 'دليل التجار وشركات الملاحة والوكلاء الملاحيين محمي بصلاحيات التحكم بالوصول (RBAC) وغير متاح في وضع البوابة العامة.'
          : `لا توجد سجلات جهات تجارية متاحة ضمن نطاق دور «${roleDefinition.labelAr}» حالياً.`,
        operationalAndCostInsight:
          'لحماية سرية بيانات المستوردين والوكلاء والحدود الائتمانية، يلزم تسجيل الدخول بدور تشغيلي مصرح له (مثل مدير الميناء أو عمليات الشحن أو الجمارك أو التاجر لسجلات مؤسسته).',
        recommendedNextActions:
          clickableActions.length > 0
            ? clickableActions
            : [
                {
                  id: 'dir-fallback-vessels',
                  label: 'عرض السفن الحالية في الميناء',
                  kind: 'run_prompt',
                  emphasis: 'primary',
                  promptText: 'كم عدد السفن الموجودة حالياً في الميناء؟',
                },
              ],
      };
    }

    return {
      dataBrief: isPublicSafe
        ? 'The Traders, Shipping Lines, and Agents directory is restricted under RBAC privacy rules and masked in Public Portal mode.'
        : `No commercial directory organizations are exposed within the active ${roleDefinition.labelEn} scope.`,
      operationalAndCostInsight:
        'Commercial importer profiles, KYC status, and credit limits require an authorized staff role or a scoped Trader Importer session.',
      recommendedNextActions:
        clickableActions.length > 0
          ? clickableActions
          : [
              {
                id: 'dir-fallback-vessels',
                label: 'View Active Vessels in Port',
                kind: 'run_prompt',
                emphasis: 'primary',
                promptText: 'How many vessels are currently in port?',
              },
            ],
    };
  }

  const tradersCount = organizations.filter(
    (o) => o.type === 'importer' || o.type === 'exporter'
  ).length;
  const carriersCount = organizations.filter((o) => o.type === 'carrier').length;
  const agentsCount = organizations.filter(
    (o) => o.type === 'shipping_agent' || o.type === 'customs_broker'
  ).length;
  const pendingKyc = organizations.filter((o) => o.status === 'pending_verification').length;

  if (locale === 'ar') {
    const matchedPart = matchedOrg
      ? ` تم مطابقة الجهة «${matchedOrg.nameAr}» (${matchedOrg.registrationNumber} · ${matchedOrg.cityAr}).`
      : '';
    return {
      dataBrief: `يضم الدليل التجاري المصرح لدورك ${organizations.length} جهات مسجلة: ${tradersCount} تجار/مستوردين، ${carriersCount} شركات ملاحة، و${agentsCount} وكلاء ومخلصين جمركيين.${matchedPart}`,
      operationalAndCostInsight:
        pendingKyc > 0
          ? `توجد ${pendingKyc} جهة بانتظار استكمال التحقق (KYC)؛ يمكنك الانتقال مباشرة إلى الأدلة أدناه لاستعراض شجرة التعاملات والشحنات والوثائق المرتبطة بكل جهة.`
          : 'كافة الجهات الظاهرة نشطة ومعتمدة (Active KYC)؛ استخدم الأزرار أدناه لفتح الدليل المطلوب مفلترًا فوراً.',
      recommendedNextActions: clickableActions,
    };
  }

  const matchedPart = matchedOrg
    ? ` Matched organization: ${matchedOrg.nameEn} (${matchedOrg.registrationNumber} · ${matchedOrg.cityEn}).`
    : '';
  return {
    dataBrief: `Your authorized directory scope contains ${organizations.length} registered organizations: ${tradersCount} traders/importers, ${carriersCount} shipping lines, and ${agentsCount} licensed agents & customs brokers.${matchedPart}`,
    operationalAndCostInsight:
      pendingKyc > 0
        ? `${pendingKyc} organization(s) have pending KYC verification. Jump directly into the filtered directory views below to inspect trade relationship trees, linked shipments, and compliance files.`
        : 'All visible organizations hold active KYC standing. Use the quick links below to open the Traders, Shipping Lines, or Agents directory directly.',
    recommendedNextActions: clickableActions,
  };
}

function synthesizeAnalyticsReportsBrief(input: SynthesisInput): CopilotStructuredBrief {
  const { locale, isPublicSafe, roleDefinition, fleetSummary, warehouses, actions } = input;
  const clickableActions = actions.map((act) => buildActionFromTrigger(act, locale));
  const hasAnalyticsOrReports =
    !isPublicSafe &&
    (hasCapability(roleDefinition.role, 'canViewExecutiveAnalytics') ||
      hasCapability(roleDefinition.role, 'canViewOperationalReports'));

  if (!hasAnalyticsOrReports) {
    if (locale === 'ar') {
      return {
        dataBrief:
          'لوحات التحليلات التشغيلية والتقارير المالية مخصصة لموظفي هيئة الميناء الداخليين فقط وفق سياسة الصلاحيات (RBAC).',
        operationalAndCostInsight:
          'تم إخفاء روابط التقارير والتحليلات المقيدة عن هذا الحساب تلقائياً. يمكنك متابعة حركة السفن المعلنة أو تقدير تكلفة النقل البري المتاحة لدورك.',
        recommendedNextActions: [
          {
            id: 'analytics-fallback-fleet',
            label: 'كم عدد السفن في الميناء؟',
            kind: 'run_prompt',
            emphasis: 'primary',
            promptText: 'كم عدد السفن في الميناء؟',
          },
          {
            id: 'analytics-fallback-freight',
            label: 'تقدير تكلفة النقل إلى صنعاء',
            kind: 'run_prompt',
            emphasis: 'secondary',
            promptText: 'قدّر تكلفة النقل البري لحاوية 40 قدم إلى صنعاء',
          },
        ],
      };
    }

    return {
      dataBrief:
        'Port Analytics dashboards and financial/operational Reports are restricted to internal port staff roles under RBAC security policy.',
      operationalAndCostInsight:
        'Restricted analytics and reporting links have been omitted for your current role. You can continue querying public vessel schedules or inland freight benchmarks.',
      recommendedNextActions: [
        {
          id: 'analytics-fallback-fleet',
          label: 'How many vessels are currently in port?',
          kind: 'run_prompt',
          emphasis: 'primary',
          promptText: 'How many vessels are currently in port?',
        },
        {
          id: 'analytics-fallback-freight',
          label: "Estimate Freight Cost to Sana'a",
          kind: 'run_prompt',
          emphasis: 'secondary',
          promptText: "Estimate inland freight for a 40ft container from Aden to Sana'a",
        },
      ],
    };
  }

  const totalTeu = fleetSummary.vessels.reduce((sum, v) => sum + v.containersToDischarge, 0);
  const totalMt = fleetSummary.vessels.reduce((sum, v) => sum + v.cargoToDischargeMt, 0);
  const avgWhUtil =
    warehouses.length > 0
      ? Math.round(
          warehouses.reduce(
            (sum, w) => sum + (w.totalCapacity > 0 ? (w.usedCapacity / w.totalCapacity) * 100 : 0),
            0
          ) / warehouses.length
        )
      : 0;

  if (locale === 'ar') {
    return {
      dataBrief: `ملخص الأداء المباشر لميناء عدن: ${fleetSummary.totalInPort} سفن نشطة بحجم تفريغ مجدول ${totalTeu.toLocaleString('en-US')} حاوية و${totalMt.toLocaleString('en-US')} طن متري، مع ${fleetSummary.availableBerths.length} أرصفة متاحة${warehouses.length > 0 ? ` ومتوسط إشغال مستودعات يبلغ ${avgWhUtil}%` : ''}.`,
      operationalAndCostInsight:
        'يمكنك فتح لوحة التحليلات التفاعلية لمقارنة إنتاجية المحطات وزمن دوران السفن ومعدل بقاء الحاويات، أو الانتقال إلى التقارير لتصدير ملخصات الورديات وتقارير الرسوم المالية.',
      recommendedNextActions: clickableActions,
    };
  }

  return {
    dataBrief: `Live Port of Aden performance snapshot: ${fleetSummary.totalInPort} active vessels with ${totalTeu.toLocaleString('en-US')} scheduled discharge containers and ${totalMt.toLocaleString('en-US')} MT cargo volume, ${fleetSummary.availableBerths.length} open berth(s)${warehouses.length > 0 ? `, and ${avgWhUtil}% average storage utilization across ${warehouses.length} warehouse/yard zones` : ''}.`,
    operationalAndCostInsight:
      'Open Port Analytics to inspect TEU throughput trends, berth turnaround, and container dwell distribution, or open Reports to export shift summaries and financial port-dues statements.',
    recommendedNextActions: clickableActions,
  };
}

function synthesizeAdminAuditBrief(input: SynthesisInput): CopilotStructuredBrief {
  const { locale, isPublicSafe, roleDefinition, auditLogs, actions } = input;
  const clickableActions = actions.map((act) => buildActionFromTrigger(act, locale));
  const hasAdminAccess =
    !isPublicSafe && hasCapability(roleDefinition.role, 'canViewAuditLogs');

  if (!hasAdminAccess) {
    if (locale === 'ar') {
      return {
        dataBrief: `الوصول إلى سجلات التدقيق وإدارة المستخدمين والأدوار مقصور على صلاحيات مدير الميناء أو مدير النظام فقط (دورك الحالي: ${isPublicSafe ? 'زائر البوابة العامة' : roleDefinition.labelAr}).`,
        operationalAndCostInsight:
          'تمت تصفية روابط الإدارة والتدقيق المقيدة تلقائياً التزاماً بسياسة RBAC. يمكنك الاستعلام عن السفن أو الشحنات أو الأرصفة ضمن صلاحيات دورك الحالي.',
        recommendedNextActions:
          clickableActions.length > 0
            ? clickableActions
            : [
                {
                  id: 'admin-fallback-help',
                  label: 'عرض دليل استخدام حسابي وصلاحياتي',
                  kind: 'run_prompt',
                  emphasis: 'primary',
                  promptText: 'كيف استخدم الحساب؟',
                },
              ],
      };
    }

    return {
      dataBrief: `Security Audit Logs and Admin controls require Port Admin or Super Admin authorization (active session role: ${isPublicSafe ? 'Public Portal Visitor' : roleDefinition.labelEn}).`,
      operationalAndCostInsight:
        'Restricted /admin/* action links have been automatically filtered out for your role under RBAC enforcement. Ask about your active role guide or operational modules instead.',
      recommendedNextActions:
        clickableActions.length > 0
          ? clickableActions
          : [
              {
                id: 'admin-fallback-help',
                label: 'Show My Role & Account Guide',
                kind: 'run_prompt',
                emphasis: 'primary',
                promptText: 'How do I use this account?',
              },
            ],
    };
  }

  const criticalCount = auditLogs.filter((l) => l.severity === 'critical').length;
  const warningCount = auditLogs.filter((l) => l.severity === 'warning').length;

  if (locale === 'ar') {
    return {
      dataBrief: `تم تسجيل ${auditLogs.length} حدثاً في سجل التدقيق الأمني للنظام، تشمل ${criticalCount} تنبيهات حرجة و${warningCount} تنبيهات تحذيرية عبر عمليات السفن والتخليص والمستخدمين.`,
      operationalAndCostInsight:
        'يحتفظ سجل التدقيق بتتبع زمني غير قابل للتعديل لجميع الموافقات وتخصيص الأرصفة وتعديلات الصلاحيات. افتح سجل التدقيق أو لوحات الإدارة أدناه للمراجعة الفورية.',
      recommendedNextActions: clickableActions,
    };
  }

  return {
    dataBrief: `Security audit trail holds ${auditLogs.length} recorded operational events, including ${criticalCount} critical alert(s) and ${warningCount} warning event(s) across maritime, clearance, and access-control modules.`,
    operationalAndCostInsight:
      'Every berth assignment, customs decision, and administrative update is logged chronologically. Jump straight into Security Audit Logs or admin governance screens below.',
    recommendedNextActions: clickableActions,
  };
}

export function synthesizeLocalCopilotBrief(input: SynthesisInput): CopilotStructuredBrief {
  let brief: CopilotStructuredBrief;
  switch (input.intent) {
    case 'permission_denied':
      brief = synthesizePermissionDeniedBrief(input);
      break;
    case 'help_overview':
      brief = synthesizeHelpOverview(input);
      break;
    case 'traders_directory':
      brief = synthesizeTradersDirectoryBrief(input);
      break;
    case 'analytics_reports':
      brief = synthesizeAnalyticsReportsBrief(input);
      break;
    case 'admin_audit':
      brief = synthesizeAdminAuditBrief(input);
      break;
    case 'vessel_lookup':
      brief = synthesizeVesselLookupBrief(input);
      break;
    case 'freight_estimate':
      brief = synthesizeFreightEstimateBrief(input);
      break;
    case 'cargo_tracking':
    case 'container_cargo_lookup':
    case 'cargo_category_lookup':
    case 'clearance_status':
      brief = synthesizeCargoOrClearanceBrief(input);
      break;
    case 'berth_availability':
    case 'fleet_status':
    default:
      brief = synthesizeFleetOrBerthBrief(input);
      break;
  }

  return {
    ...brief,
    sectionTitles: brief.sectionTitles ?? getSectionTitlesForIntent(input.intent, input.locale),
  };
}
