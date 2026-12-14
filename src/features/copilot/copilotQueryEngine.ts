import { getRoleDefinition } from '../../lib/rbac/permissions';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { hasCapability } from '../../security/permissions';
import {
  auditService,
  berthsService,
  cargoItemsService,
  clearanceWorkflowsService,
  containersService,
  manifestsService,
  organizationsService,
  portCallsService,
  publicTrackingService,
  shipmentsService,
  terminalsService,
  vesselsService,
  voyagesService,
  warehousesService,
} from '../../services';
import { readSimulationStore } from '../../services/base';
import {
  UserRole,
  type AuditLog,
  type Berth,
  type CargoCategory,
  type CargoItem,
  type ClearanceWorkflow,
  type Container,
  type Manifest,
  type Organization,
  type PortCall,
  type PublicTrackingRecord,
  type Shipment,
  type Terminal,
  type Vessel,
  type VesselOperationalStatus,
  type VesselType,
  type Voyage,
  type Warehouse,
} from '../../types/database';
import { buildVesselSchematicModel } from '../maritime/vesselSchematicLogic';
import type {
  ContainerCargoSummary,
  CopilotActionTrigger,
  CopilotConversationContext,
  CopilotGroundedResult,
  VesselBreakdownSummary,
  VesselQuickSummary,
} from './copilotTypes';
import type { Locale } from '../../types/database';
import {
  estimateAllCorridors,
  inferContainerSizeFromIso,
} from './freightEstimator';
import { buildDynamicCopilotActions } from './copilotActionRouter';
import {
  formatArabicVesselLabel,
  synthesizeLocalCopilotBrief,
} from './localResponseSynthesizer';
import {
  classifySmartIntent,
  normalizeQueryText,
  parseSmartQuery,
  type ParsedSmartQuery,
} from './smartQueryParser';

export interface CopilotQueryOptions {
  session: RlsSessionContext;
  /** Active UI language for built-in bilingual narrative synthesis. Defaults to 'en'. */
  locale?: Locale;
  /** Prior turn context to resolve conversational follow-ups seamlessly. */
  prevContext?: CopilotConversationContext;
  /** Force public-safe RBAC masking (e.g. when invoked from the /portal route). */
  isPublicPortalRoute?: boolean;
  /** Force local simulation dataset (useful for deterministic unit tests). */
  preferLocal?: boolean;
}

const VESSEL_TYPE_LABELS: Record<VesselType, { en: string; ar: string }> = {
  container: { en: 'Container Ship', ar: 'سفينة حاويات' },
  bulk_carrier: { en: 'Bulk Carrier', ar: 'ناقلة بضائع صب' },
  general_cargo: { en: 'General Cargo', ar: 'سفينة بضائع عامة' },
  oil_tanker: { en: 'Oil Tanker', ar: 'ناقلة نفط' },
  roro: { en: 'Ro-Ro Carrier', ar: 'سفينة دحرجة (Ro-Ro)' },
  lpg_carrier: { en: 'LPG Carrier', ar: 'ناقلة غاز مسال' },
  passenger_ferry: { en: 'Passenger Ferry', ar: 'عبارة ركاب' },
  tug_pilot: { en: 'Tug / Pilot Vessel', ar: 'قاطرة / إرشاد' },
};

const VESSEL_STATUS_LABELS: Record<VesselOperationalStatus, { en: string; ar: string }> = {
  en_route: { en: 'En Route', ar: 'في الطريق' },
  anchorage: { en: 'At Anchorage', ar: 'في منطقة المخطاف' },
  approaching: { en: 'Approaching Channel', ar: 'تقترب من القناة' },
  berthed: { en: 'Berthed at Quay', ar: 'راسية على الرصيف' },
  cargo_ops: { en: 'Active Cargo Operations', ar: 'عمليات تفريغ وتحميل' },
  departing: { en: 'Departing', ar: 'قيد المغادرة' },
  departed: { en: 'Departed', ar: 'غادرت الميناء' },
  detained: { en: 'Detained', ar: 'محتجزة' },
};

const ACTIVE_PORT_FLEET_STATUSES = new Set<VesselOperationalStatus>([
  'anchorage',
  'approaching',
  'berthed',
  'cargo_ops',
  'departing',
  'detained',
  'en_route',
]);

function getClearanceStageLabels(statusKey: string): { en: string; ar: string } {
  switch (statusKey) {
    case 'released':
    case 'delivered':
    case 'gate_out':
      return { en: 'Released / Delivery Order Ready', ar: 'مفرج عنها / جاهزة لإذن التسليم' };
    case 'approved':
    case 'cleared':
      return { en: 'Customs Cleared', ar: 'تم التخليص الجمركي' };
    case 'on_hold':
    case 'customs_hold':
    case 'rejected':
      return { en: 'Customs Hold', ar: 'موقوفة جمركياً' };
    case 'under_inspection':
    case 'inspection':
    case 'inspection_required':
      return { en: 'Under Inspection', ar: 'قيد المعاينة والتفتيش' };
    case 'awaiting_payment':
      return { en: 'Awaiting Fee Settlement', ar: 'بانتظار سداد الرسوم' };
    case 'document_review':
    case 'pending_clearance':
      return { en: 'Document Review', ar: 'مراجعة الوثائق' };
    case 'in_yard':
    case 'discharged':
    case 'in_storage':
      return { en: 'Discharged in Terminal Yard', ar: 'مفرغة في ساحة المحطة' };
    default:
      return { en: 'On Vessel / In Transit', ar: 'على متن السفينة / في الطريق' };
  }
}

function buildProactiveGuidance(
  statusKey: string,
  isPublicSafe: boolean,
  hasReefer: boolean,
  hasHazmat: boolean
): { en: string; ar: string } {
  if (statusKey === 'under_inspection' || statusKey === 'inspection' || statusKey === 'inspection_required') {
    return {
      en: 'Flagged Under Inspection — schedule a physical customs inspection slot and ensure Commercial Invoice & Packing List are verified.',
      ar: 'مصنفة قيد المعاينة — يوصى بحجز موعد معاينة جمركية ميدانية والتأكد من اعتماد الفاتورة التجارية وقائمة التعبئة.',
    };
  }
  if (statusKey === 'on_hold' || statusKey === 'customs_hold') {
    return isPublicSafe
      ? {
          en: 'Shipment requires additional clearance review — contact your licensed customs broker or shipping agent for status updates.',
          ar: 'الشحنة تتطلب مراجعة تخليص إضافية — يرجى التواصل مع المخلص الجمركي أو الوكيل الملاحي.',
        }
      : {
          en: 'Customs Hold active — review hold findings in Clearance Workflows and submit missing compliance certificates to lift hold.',
          ar: 'يوجد قيد جمركي نشط — راجع أسباب القيد في مسارات التخليص واستكمل الشهادات المطلوبة لرفع القيد.',
        };
  }
  if (statusKey === 'awaiting_payment') {
    return {
      en: 'Pending port dues & customs duty settlement — confirm payment to unlock final clearance approval and Delivery Order issuance.',
      ar: 'بانتظار سداد رسوم الميناء والجمارك — أكّد السداد لإصدار الإفراج النهائي وإذن التسليم.',
    };
  }
  if (statusKey === 'approved' || statusKey === 'cleared' || statusKey === 'released') {
    const specialNoteEn = hasReefer
      ? ' Prioritize genset-equipped reefer truck dispatch to prevent cold-chain drift.'
      : hasHazmat
        ? ' Assign IMDG-certified carrier and escort clearance.'
        : '';
    const specialNoteAr = hasReefer
      ? ' يُعطى الأولوية لشاحنة مبردة بمولد كهربائي للحفاظ على سلسلة التبريد.'
      : hasHazmat
        ? ' يلزم تخصيص ناقل معتمد للمواد الخطرة وتصريح مرافقة.'
        : '';
    return {
      en: `Customs clearance completed — issue electronic Delivery Order and schedule inland transport dispatch.${specialNoteEn}`,
      ar: `اكتمل التخليص الجمركي — يمكن إصدار إذن التسليم الإلكتروني وجدولة النقل البري فوراً.${specialNoteAr}`,
    };
  }
  return {
    en: 'Monitor vessel discharge window and pre-file electronic clearance documents to avoid terminal dwell demurrage.',
    ar: 'تابع نافذة تفريغ السفينة وبادر برفع مستندات التخليص المسبق لتفادي رسوم الأرضيات.',
  };
}

function buildFleetSummary(
  vessels: Vessel[],
  voyages: Voyage[],
  portCalls: PortCall[],
  berths: Berth[]
): VesselBreakdownSummary {
  const activeVessels = vessels.filter((v) => ACTIVE_PORT_FLEET_STATUSES.has(v.status));
  const byTypeMap = new Map<VesselType, number>();
  const originMap = new Map<string, { code: string; nameEn: string; nameAr: string; count: number }>();
  const flagMap = new Map<string, { code: string; nameEn: string; nameAr: string; count: number }>();

  const statusBreakdown = {
    berthed: 0,
    cargoOps: 0,
    anchorage: 0,
    approaching: 0,
    enRoute: 0,
    departing: 0,
  };

  const quickVessels: VesselQuickSummary[] = activeVessels.map((v) => {
    const activeCall =
      portCalls.find((pc) => pc.vesselId === v.id && pc.status !== 'departed' && pc.status !== 'cancelled') ??
      portCalls.find((pc) => pc.vesselId === v.id);
    const activeVoyage =
      voyages.find((voy) => voy.id === activeCall?.voyageId) ??
      voyages.find((voy) => voy.vesselId === v.id);

    if (v.status === 'berthed') statusBreakdown.berthed += 1;
    else if (v.status === 'cargo_ops') statusBreakdown.cargoOps += 1;
    else if (v.status === 'anchorage') statusBreakdown.anchorage += 1;
    else if (v.status === 'approaching') statusBreakdown.approaching += 1;
    else if (v.status === 'en_route') statusBreakdown.enRoute += 1;
    else if (v.status === 'departing') statusBreakdown.departing += 1;

    byTypeMap.set(v.type, (byTypeMap.get(v.type) ?? 0) + 1);

    const flagExisting = flagMap.get(v.flagCountryCode);
    if (flagExisting) {
      flagExisting.count += 1;
    } else {
      flagMap.set(v.flagCountryCode, {
        code: v.flagCountryCode,
        nameEn: v.flagCountryEn,
        nameAr: v.flagCountryAr,
        count: 1,
      });
    }

    if (activeVoyage) {
      const origKey = activeVoyage.originPortCode;
      const existingOrig = originMap.get(origKey);
      if (existingOrig) {
        existingOrig.count += 1;
      } else {
        originMap.set(origKey, {
          code: activeVoyage.originPortCode,
          nameEn: activeVoyage.originPortNameEn,
          nameAr: activeVoyage.originPortNameAr,
          count: 1,
        });
      }
    }

    const typeMeta = VESSEL_TYPE_LABELS[v.type];
    const statusMeta = VESSEL_STATUS_LABELS[v.status];

    return {
      id: v.id,
      name: v.name,
      nameAr: v.nameAr,
      imoNumber: v.imoNumber,
      type: v.type,
      typeLabelEn: typeMeta.en,
      typeLabelAr: typeMeta.ar,
      flagCountryCode: v.flagCountryCode,
      flagCountryEn: v.flagCountryEn,
      flagCountryAr: v.flagCountryAr,
      status: v.status,
      statusLabelEn: statusMeta.en,
      statusLabelAr: statusMeta.ar,
      originPortCode: activeVoyage?.originPortCode,
      originPortEn: activeVoyage?.originPortNameEn,
      originPortAr: activeVoyage?.originPortNameAr,
      terminalCode: activeCall?.terminalCode,
      berthCode: activeCall?.berthCode,
      eta: activeCall?.eta ?? activeVoyage?.eta,
      etd: activeCall?.etd ?? activeVoyage?.etd,
      lengthOverallMeters: v.lengthOverallMeters,
      maxDraftMeters: v.maxDraftMeters,
      containersToDischarge: activeCall?.containersToDischarge ?? 0,
      cargoToDischargeMt: activeCall?.cargoToDischargeMt ?? 0,
      needsBerthAssignment:
        !activeCall?.berthCode &&
        (v.status === 'anchorage' || v.status === 'approaching' || v.status === 'en_route'),
    };
  });

  const byType = Array.from(byTypeMap.entries())
    .map(([type, count]) => ({
      type,
      labelEn: VESSEL_TYPE_LABELS[type].en,
      labelAr: VESSEL_TYPE_LABELS[type].ar,
      count,
    }))
    .sort((a, b) => b.count - a.count);

  const availableBerths = berths
    .filter((b) => b.status === 'available')
    .map((b) => ({
      id: b.id,
      code: b.code,
      terminalCode: b.terminalCode,
      maxLoaMeters: b.maxLoaMeters,
      maxDraftMeters: b.maxDraftMeters,
      allowedVesselTypes: b.allowedVesselTypes,
    }));

  return {
    totalInPort: activeVessels.length,
    totalTracked: vessels.length,
    byType,
    originPorts: Array.from(originMap.values()).sort((a, b) => b.count - a.count),
    flagStates: Array.from(flagMap.values()).sort((a, b) => b.count - a.count),
    statusBreakdown,
    availableBerths,
    vessels: quickVessels,
  };
}

function resolveVesselStowageCoord(
  vessel: Vessel | undefined,
  containerNumber: string | undefined,
  voyages: Voyage[],
  portCalls: PortCall[],
  manifests: Manifest[],
  shipments: Shipment[],
  containers: Container[],
  cargoItems: CargoItem[],
  clearanceWorkflows: ClearanceWorkflow[]
): string | undefined {
  if (!vessel || !containerNumber) return undefined;
  const schematic = buildVesselSchematicModel({
    vessel,
    voyages,
    portCalls,
    manifests,
    shipments,
    containers,
    cargoItems,
    clearanceWorkflows,
  });
  const slot = schematic.containerSlots.find(
    (s) => s.containerNumber.toUpperCase() === containerNumber.toUpperCase()
  );
  if (!slot) return undefined;
  return `Bay ${slot.coordinate.bay} · Row ${slot.coordinate.row} · Tier ${slot.coordinate.tier} (${slot.coordinate.level})`;
}

interface PermissionDenialCheckInput {
  role: UserRole;
  organizationId?: string;
  isPublicSafe: boolean;
  parsed: ParsedSmartQuery;
  qLower: string;
  normalizedIso?: string;
  normalizedBl?: string;
  normalizedShp?: string;
  normalizedClr?: string;
  normalizedMnf?: string;
  cargoMatchCount: number;
  hasMatchedOrg: boolean;
}

/**
 * Zero-trust Copilot query guard: inspects the requested data domain against the
 * active session's granular capabilities and organization tenant boundary.
 * Returns a bilingual refusal explanation when a query exceeds the role's access level.
 */
function detectCopilotPermissionDenial(
  input: PermissionDenialCheckInput
): { en: string; ar: string } | undefined {
  const {
    role,
    organizationId,
    isPublicSafe,
    parsed,
    qLower,
    normalizedIso,
    normalizedBl,
    normalizedShp,
    normalizedClr,
    normalizedMnf,
    cargoMatchCount,
    hasMatchedOrg,
  } = input;

  // Onboarding / usage help questions are always allowed
  if (parsed.asksGreetingOrHelp) return undefined;

  // Super Admin holds unrestricted global access
  if (role === UserRole.SUPER_ADMIN && !isPublicSafe) return undefined;

  // 1. System Settings, User Management, Reseed, or Record Hard Deletion (Super Admin ONLY)
  const asksSuperAdminAction =
    /(delete record|delete vessel|delete container|delete shipment|remove vessel|drop database|reseed|reset database|manage users|admin users|system settings|admin settings|modify settings|حذف سجل|حذف السفينه|حذف الحاويه|حذف الشحنه|اداره المستخدمين|اعدادات النظام|اعاده تهيئه)/i.test(
      qLower
    );
  if (
    asksSuperAdminAction &&
    (isPublicSafe ||
      (!hasCapability(role, 'canModifySystemSettings') &&
        !hasCapability(role, 'canManageUsers') &&
        !hasCapability(role, 'canHardDelete')))
  ) {
    return {
      en: 'Permission Denied: System configuration, user account management, and record deletion are strictly restricted to the Super Admin role.',
      ar: 'تم رفض الوصول: تعديل إعدادات النظام وإدارة المستخدمين وحذف السجلات مقصورة حصرياً على دور «مدير النظام الأعلى (Super Admin)».',
    };
  }

  // 2. Security Audit Logs (Super Admin & Port Director read-only)
  const asksAudit =
    parsed.asksAdminAudit ||
    /(audit log|audit trail|security log|سجل التدقيق|سجلات التدقيق|سجل الامان)/i.test(qLower);
  if (asksAudit && (isPublicSafe || !hasCapability(role, 'canViewAuditLogs'))) {
    return {
      en: 'Permission Denied: Security Audit Logs and governance trails exceed your active role permissions.',
      ar: 'تم رفض الوصول: الاطلاع على سجلات التدقيق الأمني وسجل الحوكمة يتجاوز صلاحيات دورك النشط.',
    };
  }

  // 3. Container Interior Contents & Opening Sealed Containers (3D / Manifest Interior)
  const asksInteriorContents =
    /(what is inside|what's inside|whats inside|inside container|inside the container|container contents|cargo contents|interior of|open container|inspect interior|ما بداخل|داخل الحاويه|محتوي الحاويه|محتويات الحاويه|افتح الحاويه|فتح الحاويه|بضاعه داخل)/i.test(
      qLower
    );
  if (asksInteriorContents && (isPublicSafe || !hasCapability(role, 'canInspectCargoInterior'))) {
    return {
      en: 'Permission Denied: Inspecting container interiors and commercial cargo contents requires Customs Inspector, Port Director, Super Admin, or owning Merchant authorization. Containers remain physically sealed for your role.',
      ar: 'تم رفض الوصول: فحص محتويات الحاويات الداخلية مقصور على ضابط الجمارك أو مدير الميناء أو مدير النظام أو التاجر المالك للشحنة فقط. تبقى الحاويات مختومة وفق صلاحيات دورك.',
    };
  }

  // 4. Private Financial Data (Declared Value, Invoices, Customs Duties, Billing, Payments, Credit Limits)
  const asksPrivateFinancials =
    /(declared value|customs value|valuation|invoice|invoices|port dues|customs duties|duty assessment|assessed duties|outstanding balance|credit limit|payment status|confirm payment|billing|financial report|financials|revenue|customs fees|القيمه المصرحه|تقييم جمركي|فواتير|الفاتوره|الرسوم الجمركيه|مستحقات جمركيه|حد ائتماني|رصيد مستحق|تاكيد السداد|تقرير مالي|التقارير الماليه|ايرادات|رسوم جمركيه|البيانات الماليه)/i.test(
      qLower
    );
  const isPureCorridorFreightEstimate =
    parsed.asksFreight &&
    !/(declared value|valuation|invoice|invoices|credit limit|outstanding balance|confirm payment|financial report|financials|القيمه المصرحه|فواتير|الفاتوره|تاكيد السداد|تقرير مالي|التقارير الماليه)/i.test(
      qLower
    );
  if (
    asksPrivateFinancials &&
    !isPureCorridorFreightEstimate &&
    (isPublicSafe || !hasCapability(role, 'canViewFinancialData'))
  ) {
    return {
      en: 'Permission Denied: Financial invoices, declared cargo valuations, customs duty assessments, and billing records are restricted to Finance, Customs, Port Administration, or the owning Merchant.',
      ar: 'تم رفض الوصول: الفواتير المالية والقيم المصرحة وتقييمات الرسوم الجمركية مقيدة ولا تتوفر لصلاحيات دورك النشط.',
    };
  }

  // 5. Sensitive Commercial Manifests, HS Codes & Importer / Consignee Identities
  const asksSensitiveManifest =
    parsed.asksManifests ||
    /(hs code|manifest details|commercial manifest|packing list|cargo manifest|consignee name|importer name|trader name|owner of|who owns|رمز التعرفه|تفاصيل المنافيست|قائمه الشحن|قوائم الشحن|اسم التاجر|اسم المستورد|من يملك|صاحب الشحنه|صاحب الحاويه)/i.test(
      qLower
    );
  if (asksSensitiveManifest && (isPublicSafe || !hasCapability(role, 'canViewSensitiveManifest'))) {
    return {
      en: 'Permission Denied: Commercial cargo manifests, Bills of Lading details, HS codes, and importer identities are masked under zero-trust RBAC for your role.',
      ar: 'تم رفض الوصول: قوائم الشحن التجارية وتفاصيل البوالص ورموز التعرفة وأسماء المستوردين محجوبة عن دورك النشط وفق سياسة الصلاحيات.',
    };
  }

  // 6. Customs Hold Notes & Clearance Approvals / Workflows
  const asksCustomsNotes =
    /(hold reason|customs note|inspection note|rejection reason|سبب الحجز|سبب القيد|ملاحظات الجمارك|ملاحظات التفتيش)/i.test(
      qLower
    );
  if (asksCustomsNotes && (isPublicSafe || !hasCapability(role, 'canViewCustomsNotes'))) {
    return {
      en: 'Permission Denied: Internal customs hold notes and inspection remarks require Customs Officer, Port Director, or Super Admin clearance.',
      ar: 'تم رفض الوصول: ملاحظات القيود الجمركية والتفتيش الداخلي مقصورة على ضابط الجمارك أو إدارة الميناء.',
    };
  }

  const asksClearanceMutation =
    /(approve clearance|place hold|lift hold|release customs|issue delivery order|الموافقه علي التخليص|ايقاف جمركي|رفع القيد|اصدار اذن التسليم)/i.test(
      qLower
    );
  if (
    asksClearanceMutation &&
    (isPublicSafe ||
      (!hasCapability(role, 'canApproveClearance') &&
        !hasCapability(role, 'canIssueDeliveryOrders')))
  ) {
    return {
      en: 'Permission Denied: Approving customs clearance, placing or lifting holds, and issuing Delivery Orders are restricted to authorized Customs and Port Administration officers.',
      ar: 'تم رفض الوصول: اعتماد التخليص الجمركي وفرض أو رفع القيود وإصدار أذونات التسليم مقصورة على ضباط الجمارك وإدارة الميناء المخولين.',
    };
  }

  if (parsed.asksClearance && !parsed.asksFreight) {
    if (isPublicSafe && cargoMatchCount === 0) {
      return {
        en: 'Permission Denied: Internal customs clearance queues and hold records are not accessible in Public Portal mode.',
        ar: 'تم رفض الوصول: سجلات التخليص الجمركي والقيود الداخلية غير متاحة في وضع البوابة العامة.',
      };
    }
    if (!isPublicSafe && !hasCapability(role, 'canViewClearance')) {
      return {
        en: 'Permission Denied: Customs clearance workflows are outside the operational scope of your active role.',
        ar: 'تم رفض الوصول: مسارات التخليص الجمركي خارج النطاق التشغيلي لصلاحيات دورك النشط.',
      };
    }
  }

  // 7. Cross-Organization Tenant Isolation for Merchant / Importer
  if (role === UserRole.TRADER_IMPORTER && !isPublicSafe) {
    const asksOtherTraders =
      parsed.asksTraders &&
      /(all traders|other traders|competitor|directory|جميع التجار|التجار الاخرين|دليل التجار)/i.test(
        qLower
      );
    if (asksOtherTraders) {
      return {
        en: 'Permission Denied: Merchant / Importer accounts are isolated to their own company profile and cannot browse other traders or competitors.',
        ar: 'تم رفض الوصول: حساب «التاجر / المستورد» معزول لبيانات مؤسسته فقط ولا يمكنه استعراض دليل التجار أو المنافسين الآخرين.',
      };
    }

    if (cargoMatchCount === 0 && !hasMatchedOrg) {
      const hasSpecificTarget = Boolean(
        normalizedIso || normalizedBl || normalizedShp || normalizedClr || normalizedMnf
      );
      // Boolean-only cross-tenant existence check (never exposes any field of foreign org records)
      const store = readSimulationStore();
      const existsInOtherOrg = (() => {
        if (hasSpecificTarget) {
          const hitContainer = store.containers.some(
            (c) =>
              c.consigneeOrgId !== organizationId &&
              ((normalizedIso && c.containerNumber.toUpperCase() === normalizedIso) ||
                (normalizedBl && c.billOfLadingNumber?.toUpperCase() === normalizedBl))
          );
          if (hitContainer) return true;
          const hitShipment = store.shipments.some(
            (s) =>
              s.consigneeOrgId !== organizationId &&
              s.shipperOrgId !== organizationId &&
              ((normalizedBl && s.billOfLadingNumber.toUpperCase() === normalizedBl) ||
                (normalizedShp && s.shipmentRef?.toUpperCase() === normalizedShp) ||
                (normalizedMnf && s.manifestNumber.toUpperCase() === normalizedMnf))
          );
          if (hitShipment) return true;
          const hitClr = store.clearanceWorkflows.some(
            (w) =>
              w.consigneeOrgId !== organizationId &&
              ((normalizedClr && w.referenceCode.toUpperCase() === normalizedClr) ||
                (normalizedBl && w.billOfLadingNumber.toUpperCase() === normalizedBl))
          );
          if (hitClr) return true;
        }
        // Check if query explicitly names another registered importer/exporter organization
        return store.organizations.some((org) => {
          if (org.id === organizationId) return false;
          if (org.type !== 'importer' && org.type !== 'exporter') return false;
          const orgEn = normalizeQueryText(org.nameEn);
          const orgAr = normalizeQueryText(org.nameAr);
          if (qLower.includes(orgEn) || (orgAr && qLower.includes(orgAr))) return true;
          const distinctiveTokens = orgEn
            .split(/\s+/)
            .filter(
              (tok) =>
                tok.length >= 5 &&
                ![
                  'trading',
                  'maritime',
                  'shipping',
                  'logistics',
                  'company',
                  'services',
                  'group',
                  'yemen',
                  'foods',
                ].includes(tok)
            );
          return distinctiveTokens.some((tok) => qLower.includes(tok));
        });
      })();

      if (existsInOtherOrg) {
        return {
          en: 'Permission Denied: The queried container, Bill of Lading, or company record belongs to another organization. Under Merchant / Importer tenant isolation, you can only access your own organization’s records.',
          ar: 'تم رفض الوصول: الحاوية أو البوليصة أو الجهة التجارية المطلوبة تتبع لمؤسسة أخرى. بموجب عزل بيانات «التاجر / المستورد»، يمكنك الوصول فقط إلى سجلات مؤسستك المسجلة.',
        };
      }
    }
  }

  // 8. Public Portal Blocked Commercial / Internal Modules (Traders, Warehouses, Analytics, Reports)
  if (
    isPublicSafe &&
    (parsed.asksTraders || parsed.asksWarehouses || parsed.asksAnalytics || parsed.asksReports)
  ) {
    return {
      en: 'Permission Denied: Traders directories, bonded warehouses, and internal port analytics/reports are restricted to authenticated port staff and are not exposed on the Public Portal.',
      ar: 'تم رفض الوصول: دليل التجار والمستودعات الجمركية ولوحات التحليلات والتقارير الداخلية مقيدة ومحصورة على موظفي الميناء المصرح لهم فقط.',
    };
  }

  // 9. Berth Planning & Maritime Vessel Control
  const asksBerthControl =
    /(assign berth|allocate berth|berth planning|berth allocation|schedule berth|تخصيص رصيف|توزيع الارصفه|تخطيط الارصفه|جدوله الرسو)/i.test(
      qLower
    );
  if (asksBerthControl && (isPublicSafe || !hasCapability(role, 'canManageBerths'))) {
    return {
      en: 'Permission Denied: Berth allocation and quay scheduling controls are restricted to Harbor Master / Vessel Operations, Port Administration, and Super Admin.',
      ar: 'تم رفض الوصول: تخصيص الأرصفة وجدولة الرسو مقصورة على عمليات السفن وإدارة الميناء ومدير النظام فقط.',
    };
  }
  if (
    parsed.asksBerths &&
    !parsed.asksFleet &&
    !isPublicSafe &&
    !hasCapability(role, 'canViewBerths')
  ) {
    return {
      en: 'Permission Denied: Berth planning desks and quay occupancy controls are outside your active role permissions.',
      ar: 'تم رفض الوصول: جداول الأرصفة والتحكم بالرسو خارج نطاق صلاحيات دورك النشط.',
    };
  }
  if (
    parsed.asksFleet &&
    !isPublicSafe &&
    !hasCapability(role, 'canViewVessels') &&
    !hasCapability(role, 'canViewTrackingMap')
  ) {
    return {
      en: 'Permission Denied: Maritime vessel operations and fleet dispatch records are outside your active role permissions.',
      ar: 'تم رفض الوصول: سجلات عمليات السفن والملاحة البحرية خارج نطاق صلاحيات دورك النشط.',
    };
  }

  // 10. Warehouses & Yard Storage Operations
  if (parsed.asksWarehouses && !isPublicSafe && !hasCapability(role, 'canViewWarehouses')) {
    return {
      en: 'Permission Denied: Warehouse occupancy and yard storage operations are restricted to Cargo / Yard Operations, Port Administration, and Super Admin.',
      ar: 'تم رفض الوصول: عمليات المستودعات وساحات التخزين مقصورة على عمليات البضائع وإدارة الميناء ومدير النظام فقط.',
    };
  }

  // 11. Executive Analytics & Operational Reports
  if (
    (parsed.asksAnalytics || parsed.asksReports) &&
    !isPublicSafe &&
    !hasCapability(role, 'canViewExecutiveAnalytics') &&
    !hasCapability(role, 'canViewOperationalReports')
  ) {
    return {
      en: 'Permission Denied: Port-wide analytics dashboards and operational reports are restricted to authorized internal port staff.',
      ar: 'تم رفض الوصول: لوحات التحليلات الشاملة والتقارير التشغيلية مقصورة على موظفي هيئة الميناء المصرح لهم فقط.',
    };
  }

  return undefined;
}

export async function runGroundedCopilotQuery(
  rawQuery: string,
  options: CopilotQueryOptions
): Promise<CopilotGroundedResult> {
  const {
    session,
    locale = 'en',
    prevContext,
    isPublicPortalRoute = false,
    preferLocal = false,
  } = options;
  const roleDef = getRoleDefinition(session.role);
  const isPublicSafe = session.role === UserRole.PUBLIC_VISITOR || isPublicPortalRoute;

  const listOpts = { session, pageSize: 100, preferLocal };

  const canReadVessels =
    isPublicSafe ||
    hasCapability(session.role, 'canViewVessels') ||
    hasCapability(session.role, 'canViewTrackingMap');
  const canReadBerths = !isPublicSafe && hasCapability(session.role, 'canViewBerths');
  const canReadTerminals =
    isPublicSafe ||
    hasCapability(session.role, 'canViewTerminals') ||
    hasCapability(session.role, 'canViewTrackingMap');
  const canReadManifests = !isPublicSafe && hasCapability(session.role, 'canViewManifests');
  const canReadShipments = !isPublicSafe && hasCapability(session.role, 'canViewShipments');
  const canReadContainers = !isPublicSafe && hasCapability(session.role, 'canViewContainers');
  const canReadCargoItems = !isPublicSafe && hasCapability(session.role, 'canViewCargoItems');
  const canReadClearance = !isPublicSafe && hasCapability(session.role, 'canViewClearance');
  const canReadOrgs =
    !isPublicSafe &&
    (hasCapability(session.role, 'canViewTradersDirectory') ||
      hasCapability(session.role, 'canViewCarriersAndAgents'));
  const canReadWarehouses = !isPublicSafe && hasCapability(session.role, 'canViewWarehouses');
  const canReadAudit = !isPublicSafe && hasCapability(session.role, 'canViewAuditLogs');

  // Strict zero-trust data hydration: each collection is fetched ONLY if the active role holds its capability
  const [
    vesselsRes,
    voyagesRes,
    portCallsRes,
    terminalsRes,
    berthsRes,
    publicTrackRes,
    manifestsRes,
    shipmentsRes,
    containersRes,
    cargoItemsRes,
    clearanceRes,
    orgsRes,
    warehousesRes,
    auditRes,
  ] = await Promise.all([
    canReadVessels ? vesselsService.list(listOpts) : Promise.resolve({ items: [] as Vessel[] }),
    canReadVessels ? voyagesService.list(listOpts) : Promise.resolve({ items: [] as Voyage[] }),
    canReadVessels ? portCallsService.list(listOpts) : Promise.resolve({ items: [] as PortCall[] }),
    canReadTerminals
      ? terminalsService.list(listOpts)
      : Promise.resolve({ items: [] as Terminal[] }),
    canReadBerths ? berthsService.list(listOpts) : Promise.resolve({ items: [] as Berth[] }),
    publicTrackingService.list(listOpts),
    canReadManifests
      ? manifestsService.list(listOpts)
      : Promise.resolve({ items: [] as Manifest[] }),
    canReadShipments
      ? shipmentsService.list(listOpts)
      : Promise.resolve({ items: [] as Shipment[] }),
    canReadContainers
      ? containersService.list(listOpts)
      : Promise.resolve({ items: [] as Container[] }),
    canReadCargoItems
      ? cargoItemsService.list(listOpts)
      : Promise.resolve({ items: [] as CargoItem[] }),
    canReadClearance
      ? clearanceWorkflowsService.list(listOpts)
      : Promise.resolve({ items: [] as ClearanceWorkflow[] }),
    canReadOrgs
      ? organizationsService.list(listOpts)
      : Promise.resolve({ items: [] as Organization[] }),
    canReadWarehouses
      ? warehousesService.list(listOpts)
      : Promise.resolve({ items: [] as Warehouse[] }),
    canReadAudit
      ? auditService.list({ ...listOpts, sortBy: 'timestamp', sortOrder: 'desc' })
      : Promise.resolve({ items: [] as AuditLog[] }),
  ]);

  const vessels = vesselsRes.items;
  const voyages = voyagesRes.items;
  const portCalls = portCallsRes.items;
  const terminals = terminalsRes.items;
  const berths = berthsRes.items;
  const publicTracking = publicTrackRes.items;
  const manifests = manifestsRes.items;
  const shipments = shipmentsRes.items;
  const containers = containersRes.items;
  const cargoItems = cargoItemsRes.items;
  const clearanceWorkflows = clearanceRes.items;
  const organizations = orgsRes.items;
  const warehouses = warehousesRes.items;
  const auditLogs = auditRes.items;

  // 1. Parse natural-language EN/AR query & inherit follow-up entities when applicable
  const parsed = parseSmartQuery(rawQuery, prevContext);
  const query = parsed.raw;
  const qLower = parsed.normalized;

  const normalizedIso =
    parsed.containerNumber ?? (parsed.isFollowUp ? prevContext?.lastContainerNumber : undefined);
  const normalizedBl =
    parsed.billOfLading ?? (parsed.isFollowUp ? prevContext?.lastBillOfLading : undefined);
  const normalizedShp = parsed.shipmentRef;
  const normalizedClr = parsed.clearanceRef;
  const normalizedMnf = parsed.manifestNumber;

  const matchedVessel =
    vessels.find((v) => {
      const nameEn = normalizeQueryText(v.name.replace(/\s*\(Sim\)\s*/gi, ' '));
      const nameAr = normalizeQueryText((v.nameAr ?? '').replace(/\s*\(محاكاة\)\s*/g, ' '));
      if (parsed.imoNumber && v.imoNumber.includes(parsed.imoNumber)) return true;
      if (nameEn && qLower.includes(nameEn)) return true;
      if (nameAr && qLower.includes(nameAr)) return true;
      const distinctiveEn = nameEn.replace(/^(mv|mt|ms)\s+/i, '').trim();
      if (distinctiveEn.length >= 5 && qLower.includes(distinctiveEn)) return true;
      const distinctiveAr = nameAr.replace(/^(?:ال)?(?:سفينه|ناقله|عباره|قاطره)\s+/, '').trim();
      return distinctiveAr.length >= 4 && qLower.includes(distinctiveAr);
    }) ??
    (parsed.berthCode
      ? (() => {
          const pc = portCalls.find((p) => p.berthCode?.toUpperCase() === parsed.berthCode);
          return pc ? vessels.find((v) => v.id === pc.vesselId) : undefined;
        })()
      : undefined) ??
    (parsed.isFollowUp && !normalizedIso && !normalizedBl && prevContext?.lastVesselId
      ? vessels.find((v) => v.id === prevContext.lastVesselId)
      : undefined);

  const matchedOrg = isPublicSafe
    ? undefined
    : organizations.find((org) => {
        const orgEn = normalizeQueryText(org.nameEn);
        const orgAr = normalizeQueryText(org.nameAr);
        if (qLower.includes(orgEn) || (orgAr && qLower.includes(orgAr))) return true;
        const distinctiveEn = orgEn
          .split(/\s+/)
          .filter(
            (tok) =>
              tok.length >= 5 &&
              !['trading', 'maritime', 'shipping', 'logistics', 'company', 'services', 'group', 'yemen'].includes(
                tok
              )
          );
        return distinctiveEn.some((tok) => qLower.includes(tok));
      });

  const matchedCategory = parsed.cargoCategory;
  const detectedDestination = parsed.destinationId;
  const detectedSize = parsed.containerSize;
  const detectedWeight = parsed.weightMt;

  // 2. Match Containers / Shipments / Public Tracking records under strict RBAC
  const cargoMatches: ContainerCargoSummary[] = [];

  if (isPublicSafe) {
    const matchedPubRecords = publicTracking.filter((rec) => {
      if (!rec.publicTrackingApproved) return false;
      const codeUpper = rec.trackingCode.toUpperCase();
      if (normalizedIso && codeUpper === normalizedIso) return true;
      if (normalizedBl && codeUpper === normalizedBl) return true;
      if (qLower.includes(codeUpper.toLowerCase())) return true;
      if (
        matchedVessel &&
        rec.vesselName &&
        rec.vesselName.toLowerCase() === matchedVessel.name.toLowerCase()
      ) {
        return true;
      }
      return false;
    });

    for (const pub of matchedPubRecords.slice(0, 4)) {
      const vessel = pub.vesselName
        ? vessels.find((v) => v.name.toLowerCase() === pub.vesselName!.toLowerCase())
        : undefined;
      const terminal = pub.terminalCode
        ? terminals.find((t) => t.code === pub.terminalCode)
        : undefined;
      const isoType = detectedSize === '20ft' ? '20GP' : '40HC';
      const containerSize = inferContainerSizeFromIso(isoType);
      const guidance = buildProactiveGuidance(pub.milestoneStatusEn.toLowerCase(), true, false, false);

      cargoMatches.push({
        id: pub.id,
        containerNumber: pub.kind === 'container' ? pub.trackingCode : undefined,
        isoType,
        billOfLadingNumber: pub.trackingCode,
        vesselId: vessel?.id,
        vesselName: pub.vesselName,
        terminalCode: pub.terminalCode,
        locationLabelEn: terminal?.nameEn ?? `Terminal ${pub.terminalCode ?? 'YEADE'}`,
        locationLabelAr: terminal?.nameAr ?? `محطة ${pub.terminalCode ?? 'YEADE'}`,
        grossWeightMt: containerSize === '20ft' ? 16 : 24,
        containerSize,
        isReefer: false,
        isHazmat: false,
        cargoCategory: matchedCategory ?? 'general_merchandise',
        cargoDescriptionEn: 'Public-safe milestone record (commercial manifest masked)',
        cargoDescriptionAr: 'سجل تتبع عام آمن (تفاصيل البيان التجاري محجوبة)',
        clearanceStageEn: pub.milestoneStatusEn,
        clearanceStageAr: pub.milestoneStatusAr,
        clearanceStatusKey: 'public_milestone',
        traderNameEn: 'Restricted (Public Portal)',
        traderNameAr: 'محجوب (بوابة الزوار العامة)',
        isTraderMasked: true,
        proactiveGuidanceEn: guidance.en,
        proactiveGuidanceAr: guidance.ar,
      });
    }
  } else {
    // Authorized Staff or Owner Trader (already RLS-scoped by service layer)
    const matchedContainers = containers.filter((c) => {
      if (normalizedIso && c.containerNumber.toUpperCase() === normalizedIso) return true;
      if (normalizedBl && c.billOfLadingNumber?.toUpperCase() === normalizedBl) return true;
      if (qLower.includes(c.containerNumber.toLowerCase())) return true;
      if (c.billOfLadingNumber && qLower.includes(c.billOfLadingNumber.toLowerCase())) return true;
      return false;
    });

    const matchedWorkflows = clearanceWorkflows.filter((w) => {
      if (normalizedClr && w.referenceCode.toUpperCase() === normalizedClr) return true;
      if (normalizedBl && w.billOfLadingNumber.toUpperCase() === normalizedBl) return true;
      return false;
    });

    const matchedShipments = shipments.filter((s) => {
      if (normalizedBl && s.billOfLadingNumber.toUpperCase() === normalizedBl) return true;
      if (normalizedShp && s.shipmentRef?.toUpperCase() === normalizedShp) return true;
      if (normalizedMnf && s.manifestNumber.toUpperCase() === normalizedMnf) return true;
      if (qLower.includes(s.billOfLadingNumber.toLowerCase())) return true;
      if (s.shipmentRef && qLower.includes(s.shipmentRef.toLowerCase())) return true;
      if (matchedContainers.some((c) => c.shipmentId === s.id)) return true;
      if (matchedWorkflows.some((w) => w.shipmentId === s.id)) return true;
      // Match by trader / consignee name when authorized
      const orgEn = normalizeQueryText(s.consigneeNameEn);
      const orgAr = normalizeQueryText(s.consigneeNameAr);
      if (
        qLower.length >= 4 &&
        (orgEn.includes(qLower) ||
          orgAr.includes(qLower) ||
          orgEn.split(/\s+/).some((tok) => tok.length >= 5 && qLower.includes(tok)))
      ) {
        return true;
      }
      return false;
    });

    // If user asked by cargo category or reefer/hazmat flag
    const categoryItems = matchedCategory
      ? cargoItems.filter((item) => item.category === matchedCategory)
      : [];
    const categoryShipments =
      matchedShipments.length === 0
        ? shipments.filter((s) => {
            if (categoryItems.some((ci) => ci.shipmentId === s.id)) return true;
            if (parsed.isReeferMentioned && s.hasReefer) return true;
            if (parsed.isHazmatMentioned && s.hasHazmat) return true;
            return false;
          })
        : [];

    // If user asked about specific clearance status (holds, inspections, unpaid, ready for DO)
    const clearanceFallbackShipments =
      matchedShipments.length === 0 && categoryShipments.length === 0 && parsed.asksClearance
        ? shipments.filter((s) => {
            const wf = clearanceWorkflows.find((w) => w.shipmentId === s.id);
            const effStatus = wf?.status ?? s.status;
            if (parsed.clearanceStatusFilter === 'on_hold') {
              return effStatus === 'on_hold' || s.status === 'on_hold' || s.status === 'customs_hold';
            }
            if (parsed.clearanceStatusFilter === 'under_inspection') {
              return (
                effStatus === 'inspection_required' ||
                effStatus === 'document_review' ||
                s.status === 'under_inspection'
              );
            }
            if (parsed.clearanceStatusFilter === 'awaiting_payment') {
              return effStatus === 'awaiting_payment' || Boolean(wf && !wf.isPaid);
            }
            if (parsed.clearanceStatusFilter === 'approved') {
              return effStatus === 'approved' || s.status === 'cleared';
            }
            if (parsed.clearanceStatusFilter === 'released') {
              return effStatus === 'released' || s.status === 'released' || s.status === 'delivered';
            }
            return [
              'under_inspection',
              'on_hold',
              'customs_hold',
              'pending_clearance',
              'cleared',
              'released',
            ].includes(s.status);
          })
        : [];

    const targetShipments =
      matchedShipments.length > 0
        ? matchedShipments
        : categoryShipments.length > 0
          ? categoryShipments
          : clearanceFallbackShipments;

    const seenKeys = new Set<string>();

    for (const shp of targetShipments.slice(0, 5)) {
      const linkedContainers = containers.filter((c) => c.shipmentId === shp.id);
      const primaryContainer =
        matchedContainers.find((c) => c.shipmentId === shp.id) ?? linkedContainers[0];
      const linkedItems = cargoItems.filter((ci) => ci.shipmentId === shp.id);
      const primaryItem = linkedItems[0];
      const wf = clearanceWorkflows.find((w) => w.shipmentId === shp.id);
      const pc = portCalls.find((p) => p.id === shp.portCallId);
      const vessel = vessels.find((v) => v.id === pc?.vesselId);
      const terminal = terminals.find((t) => t.id === (primaryContainer?.terminalId ?? pc?.terminalId));
      const org = organizations.find((o) => o.id === shp.consigneeOrgId);

      const dedupeKey = `${shp.id}-${primaryContainer?.id ?? 'bulk'}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      const statusKey = wf?.status ?? primaryContainer?.status ?? shp.status;
      const stageLabels = getClearanceStageLabels(statusKey);

      let stowageOrYardCoords: string | undefined;
      if (primaryContainer?.yardLocation) {
        const y = primaryContainer.yardLocation;
        stowageOrYardCoords = `Block ${y.block} · Bay ${y.bay} · Row ${y.row} · Tier ${y.tier}`;
      } else {
        stowageOrYardCoords = resolveVesselStowageCoord(
          vessel,
          primaryContainer?.containerNumber,
          voyages,
          portCalls,
          manifests,
          shipments,
          containers,
          cargoItems,
          clearanceWorkflows
        );
      }

      const locationLabelEn = primaryContainer?.yardLocation
        ? `${terminal?.nameEn ?? pc?.terminalCode ?? 'Aden Terminal'} Yard (${primaryContainer.yardLocation.block}-${primaryContainer.yardLocation.bay})`
        : pc?.berthCode
          ? `Aboard ${vessel?.name ?? pc.vesselName} at Berth ${pc.berthCode}`
          : `Aboard ${vessel?.name ?? pc?.vesselName ?? 'Assigned Vessel'} (${pc?.terminalCode ?? 'YEADE'})`;

      const cleanVesselAr = formatArabicVesselLabel(
        vessel?.nameAr,
        vessel?.name ?? pc?.vesselName ?? 'السفينة',
        { withPrefix: false, stripSimTag: true }
      );
      const locationLabelAr = primaryContainer?.yardLocation
        ? `ساحة ${terminal?.nameAr ?? pc?.terminalCode ?? 'محطة عدن'} (${primaryContainer.yardLocation.block}-${primaryContainer.yardLocation.bay})`
        : pc?.berthCode
          ? `على متن ${cleanVesselAr} في الرصيف ${pc.berthCode}`
          : `على متن ${cleanVesselAr} (${pc?.terminalCode ?? 'YEADE'})`;

      const containerSize = inferContainerSizeFromIso(primaryContainer?.isoType);
      const grossWeightMt = primaryContainer
        ? Math.round((primaryContainer.grossWeightKg / 1000) * 10) / 10
        : shp.grossWeightMt;
      const cargoCategory: CargoCategory =
        primaryItem?.category ?? (shp.hasHazmat ? 'chemicals' : shp.hasReefer ? 'foodstuffs' : 'general_merchandise');
      const guidance = buildProactiveGuidance(statusKey, false, shp.hasReefer, shp.hasHazmat);

      const canViewFinancials = !isPublicSafe && hasCapability(session.role, 'canViewFinancialData');
      const canViewCustomsNotes = !isPublicSafe && hasCapability(session.role, 'canViewCustomsNotes');
      const canViewSensitive =
        !isPublicSafe && hasCapability(session.role, 'canViewSensitiveManifest');

      cargoMatches.push({
        id: primaryContainer?.id ?? shp.id,
        containerNumber: primaryContainer?.containerNumber,
        isoType: primaryContainer?.isoType,
        billOfLadingNumber: canViewSensitive ? shp.billOfLadingNumber : 'Restricted (RBAC)',
        shipmentId: shp.id,
        shipmentRef: shp.shipmentRef,
        vesselId: vessel?.id,
        vesselName: vessel?.name ?? pc?.vesselName,
        terminalCode: terminal?.code ?? pc?.terminalCode,
        berthCode: pc?.berthCode,
        locationLabelEn,
        locationLabelAr,
        stowageOrYardCoords,
        grossWeightMt,
        containerSize,
        isReefer: Boolean(primaryContainer?.isReefer || shp.hasReefer),
        isHazmat: Boolean(primaryContainer?.isHazmat || shp.hasHazmat),
        cargoCategory,
        cargoDescriptionEn: canViewSensitive
          ? primaryItem?.descriptionEn ?? `${shp.totalPackages} ${shp.packageType}`
          : 'Sealed Cargo Unit (Commercial Contents Restricted)',
        cargoDescriptionAr: canViewSensitive
          ? primaryItem?.descriptionAr ?? `${shp.totalPackages} ${shp.packageType}`
          : 'وحدة شحن مختومة (المحتوى التجاري محجوب)',
        clearanceStageEn: stageLabels.en,
        clearanceStageAr: stageLabels.ar,
        clearanceStatusKey: statusKey,
        traderNameEn: canViewSensitive ? org?.nameEn ?? shp.consigneeNameEn : 'Restricted (RBAC)',
        traderNameAr: canViewSensitive ? org?.nameAr ?? shp.consigneeNameAr : 'محجوب (الصلاحيات)',
        isTraderMasked: !canViewSensitive,
        dwellDays: primaryContainer?.dwellDays,
        financialSummary: canViewFinancials
          ? {
              declaredValueUsd: shp.declaredValueUsd,
              assessedDutiesUsd: wf?.assessedDutiesUsd,
              portChargesUsd: wf?.portChargesUsd,
              demurrageUsd: wf?.demurrageUsd ?? shp.estimatedDemurrageUsd,
              totalPayableUsd: wf?.totalPayableUsd,
              isPaid: wf?.isPaid,
            }
          : undefined,
        internalHoldReasonEn: canViewCustomsNotes ? wf?.holdReasonEn : undefined,
        internalHoldReasonAr: canViewCustomsNotes ? wf?.holdReasonAr : undefined,
        proactiveGuidanceEn: guidance.en,
        proactiveGuidanceAr: guidance.ar,
      });
    }

    // Exterior-only container match for roles with Yard/Container ops (e.g. CARGO_OPS) who do not read Shipments/Manifests
    if (cargoMatches.length === 0 && matchedContainers.length > 0) {
      for (const c of matchedContainers.slice(0, 5)) {
        const terminal = terminals.find((t) => t.id === c.terminalId);
        const stageLabels = getClearanceStageLabels(c.status);
        const stowageOrYardCoords = c.yardLocation
          ? `Block ${c.yardLocation.block} · Bay ${c.yardLocation.bay} · Row ${c.yardLocation.row} · Tier ${c.yardLocation.tier}`
          : undefined;
        const locationLabelEn = c.yardLocation
          ? `${terminal?.nameEn ?? 'Aden Terminal'} Yard (${c.yardLocation.block}-${c.yardLocation.bay})`
          : `${terminal?.nameEn ?? 'Aden Container Terminal'} (Exterior Yard Tracking)`;
        const locationLabelAr = c.yardLocation
          ? `ساحة ${terminal?.nameAr ?? 'محطة عدن'} (${c.yardLocation.block}-${c.yardLocation.bay})`
          : `${terminal?.nameAr ?? 'محطة عدن للحاويات'} (تتبع الساحة الخارجي)`;
        const containerSize = inferContainerSizeFromIso(c.isoType);
        const grossWeightMt = Math.round((c.grossWeightKg / 1000) * 10) / 10;

        cargoMatches.push({
          id: c.id,
          containerNumber: c.containerNumber,
          isoType: c.isoType,
          billOfLadingNumber: 'Restricted (RBAC)',
          terminalCode: terminal?.code,
          locationLabelEn,
          locationLabelAr,
          stowageOrYardCoords,
          grossWeightMt,
          containerSize,
          isReefer: c.isReefer,
          isHazmat: c.isHazmat,
          cargoCategory: c.isHazmat ? 'chemicals' : c.isReefer ? 'foodstuffs' : 'general_merchandise',
          cargoDescriptionEn: 'Sealed Cargo Unit (Commercial Contents Restricted)',
          cargoDescriptionAr: 'وحدة شحن مختومة (المحتوى التجاري محجوب)',
          clearanceStageEn: stageLabels.en,
          clearanceStageAr: stageLabels.ar,
          clearanceStatusKey: c.status,
          traderNameEn: 'Restricted (RBAC)',
          traderNameAr: 'محجوب (الصلاحيات)',
          isTraderMasked: true,
          dwellDays: c.dwellDays,
          financialSummary: undefined,
          internalHoldReasonEn: undefined,
          internalHoldReasonAr: undefined,
          proactiveGuidanceEn:
            'Exterior yard telemetry available. Commercial manifest, financial dues, and interior contents remain sealed for Yard Operations.',
          proactiveGuidanceAr:
            'تتوفر إحداثيات الساحة والبيانات الخارجية فقط؛ البيانات التجارية والمالية ومحتوى الحاوية الداخلي محجوب لدور عمليات الساحات.',
        });
      }
    }
  }

  // Collect 2-3 live RBAC-scoped Container / B/L references for quick-select tracking chips
  const sampleTrackingRefs: Array<{
    code: string;
    kind: 'container' | 'bl';
    hintEn: string;
    hintAr: string;
  }> = [];
  const seenSampleCodes = new Set<string>();

  if (isPublicSafe) {
    for (const pub of publicTracking) {
      if (!pub.publicTrackingApproved) continue;
      if (seenSampleCodes.has(pub.trackingCode)) continue;
      seenSampleCodes.add(pub.trackingCode);
      sampleTrackingRefs.push({
        code: pub.trackingCode,
        kind: pub.kind === 'container' ? 'container' : 'bl',
        hintEn: pub.milestoneStatusEn,
        hintAr: pub.milestoneStatusAr,
      });
      if (sampleTrackingRefs.length >= 3) break;
    }
  } else {
    for (const c of containers) {
      if (seenSampleCodes.has(c.containerNumber)) continue;
      seenSampleCodes.add(c.containerNumber);
      sampleTrackingRefs.push({
        code: c.containerNumber,
        kind: 'container',
        hintEn: c.isoType,
        hintAr: c.isoType,
      });
      if (sampleTrackingRefs.length >= 2) break;
    }
    for (const s of shipments) {
      if (!hasCapability(session.role, 'canViewSensitiveManifest')) break;
      if (seenSampleCodes.has(s.billOfLadingNumber)) continue;
      seenSampleCodes.add(s.billOfLadingNumber);
      sampleTrackingRefs.push({
        code: s.billOfLadingNumber,
        kind: 'bl',
        hintEn: s.originPortCode,
        hintAr: s.originPortCode,
      });
      if (sampleTrackingRefs.length >= 3) break;
    }
  }

  // 2.5 Zero-Trust Role & Tenant Isolation Guard (politely refuses out-of-scope queries with zero leaked data)
  const permissionDeniedReason = detectCopilotPermissionDenial({
    role: session.role,
    organizationId: session.organizationId,
    isPublicSafe,
    parsed,
    qLower,
    normalizedIso,
    normalizedBl,
    normalizedShp,
    normalizedClr,
    normalizedMnf,
    cargoMatchCount: cargoMatches.length,
    hasMatchedOrg: Boolean(matchedOrg),
  });

  // 3. Classify intent using the smart parser signals
  const intent = permissionDeniedReason
    ? 'permission_denied'
    : classifySmartIntent(parsed, Boolean(matchedVessel), cargoMatches.length);

  // Short-circuit immediately on permission_denied so ZERO restricted cards, summaries, or links are ever emitted
  if (intent === 'permission_denied' && permissionDeniedReason) {
    const emptyFleet = buildFleetSummary([], [], [], []);
    const structured = synthesizeLocalCopilotBrief({
      locale,
      intent: 'permission_denied',
      parsed,
      isPublicSafe,
      roleDefinition: roleDef,
      fleetSummary: emptyFleet,
      cargoMatches: [],
      freightEstimates: [],
      organizations: [],
      warehouses: [],
      auditLogs: [],
      sampleTrackingRefs,
      actions: [],
      canAssignBerth: false,
      canAccessClearance: false,
      canAccessDeliveryOrders: false,
      permissionDeniedReason,
    });

    return {
      intent: 'permission_denied',
      isPublicSafe,
      roleLabelEn: roleDef.labelEn,
      roleLabelAr: roleDef.labelAr,
      structured,
      nextContext: prevContext ?? {},
      fleetSummary: undefined,
      cargoMatches: [],
      freightEstimates: [],
      actions: [],
      permissionDeniedReason,
      aiContextPayload: {
        rbacMode: isPublicSafe ? 'PUBLIC_PORTAL_MASKED' : session.role,
        permissionDenied: true,
        reason: permissionDeniedReason.en,
      },
    };
  }

  // 4. Build Fleet Summary (applying optional vessel type/status/terminal filters consistently to both totals and breakdowns)
  const fullFleetSummary = buildFleetSummary(vessels, voyages, portCalls, berths);
  const hasFleetFilter = Boolean(
    parsed.vesselTypeFilter || parsed.vesselStatusFilter || parsed.terminalCode
  );
  const filteredRawVessels = hasFleetFilter
    ? vessels.filter((v) => {
        if (parsed.vesselTypeFilter && v.type !== parsed.vesselTypeFilter) return false;
        if (parsed.vesselStatusFilter && v.status !== parsed.vesselStatusFilter) return false;
        if (parsed.terminalCode) {
          const activeCall =
            portCalls.find((pc) => pc.vesselId === v.id && pc.status !== 'departed' && pc.status !== 'cancelled') ??
            portCalls.find((pc) => pc.vesselId === v.id);
          if (activeCall?.terminalCode && activeCall.terminalCode !== parsed.terminalCode) {
            return false;
          }
        }
        return true;
      })
    : [];

  const fleetSummary =
    hasFleetFilter && filteredRawVessels.length > 0
      ? buildFleetSummary(filteredRawVessels, voyages, portCalls, berths)
      : fullFleetSummary;

  const displayVessels = fleetSummary.vessels;

  const focusedFleetSummary: VesselBreakdownSummary | undefined =
    intent === 'fleet_status' ||
    intent === 'berth_availability' ||
    intent === 'vessel_lookup' ||
    intent === 'general'
      ? {
          ...fleetSummary,
          vessels: matchedVessel
            ? [
                ...displayVessels.filter((v) => v.id === matchedVessel.id),
                ...displayVessels.filter((v) => v.id !== matchedVessel.id),
              ]
            : displayVessels,
        }
      : undefined;

  // 5. Compute Dynamic Freight, Clearance & Inland Transport Estimates when cargo or freight is queried
  const primaryCargo = cargoMatches[0];
  const shouldComputeFreight =
    intent === 'freight_estimate' ||
    (intent === 'cargo_tracking' && cargoMatches.length > 0) ||
    (intent === 'container_cargo_lookup' && cargoMatches.length > 0) ||
    intent === 'cargo_category_lookup' ||
    Boolean(detectedDestination);

  const effectiveSize =
    detectedSize ??
    primaryCargo?.containerSize ??
    (parsed.isFollowUp ? prevContext?.lastContainerSize : undefined) ??
    '40ft';
  const effectiveWeight =
    detectedWeight ??
    primaryCargo?.grossWeightMt ??
    (parsed.isFollowUp ? prevContext?.lastWeightMt : undefined) ??
    (effectiveSize === '20ft' ? 16 : 24);
  const effectiveCategory =
    matchedCategory ??
    primaryCargo?.cargoCategory ??
    (parsed.isFollowUp ? prevContext?.lastCargoCategory : undefined) ??
    'general_merchandise';
  const effectiveReefer =
    parsed.isReeferMentioned ||
    Boolean(primaryCargo?.isReefer) ||
    Boolean(parsed.isFollowUp && prevContext?.lastIsReefer);
  const effectiveHazmat =
    parsed.isHazmatMentioned ||
    Boolean(primaryCargo?.isHazmat) ||
    Boolean(parsed.isFollowUp && prevContext?.lastIsHazmat);
  const effectiveTerminal =
    parsed.terminalCode ??
    primaryCargo?.terminalCode ??
    (parsed.isFollowUp ? prevContext?.lastOriginTerminalCode : undefined) ??
    'ACT';

  const freightEstimates = shouldComputeFreight
    ? estimateAllCorridors(
        {
          containerSize: effectiveSize,
          isoType: primaryCargo?.isoType,
          weightMt: effectiveWeight,
          cargoCategory: effectiveCategory,
          isReefer: effectiveReefer,
          isHazmat: effectiveHazmat,
          originTerminalCode: effectiveTerminal,
        },
        detectedDestination
      )
    : [];

  // 6. Build Dynamic RBAC-Filtered Deep-Link Action Triggers Across ALL Platform Modules
  const canAssignBerth = !isPublicSafe && hasCapability(session.role, 'canManageBerths');
  const canAccessClearance = !isPublicSafe && hasCapability(session.role, 'canViewClearance');
  const canAccessDeliveryOrders =
    !isPublicSafe && hasCapability(session.role, 'canViewDeliveryOrders');

  const matchedVesselSummary = matchedVessel
    ? fleetSummary.vessels.find((v) => v.id === matchedVessel.id) ??
      fullFleetSummary.vessels.find((v) => v.id === matchedVessel.id)
    : undefined;

  const targetVesselSummary =
    matchedVesselSummary ??
    (primaryCargo?.vesselId
      ? fullFleetSummary.vessels.find((v) => v.id === primaryCargo.vesselId)
      : undefined) ??
    displayVessels.find((v) => v.needsBerthAssignment) ??
    displayVessels[0];

  const actions: CopilotActionTrigger[] = buildDynamicCopilotActions({
    role: session.role,
    isPublicSafe,
    intent,
    parsed,
    fleetSummary,
    matchedVessel: matchedVesselSummary,
    targetVessel: targetVesselSummary,
    primaryCargo,
    matchedOrg,
    freightEstimates,
    canAssignBerth,
  });

  // 7. Build Strictly RBAC-Sanitized AI Grounding Context
  const aiContextPayload: Record<string, unknown> = {
    rbacMode: isPublicSafe ? 'PUBLIC_PORTAL_MASKED' : session.role,
    fleetOverview: {
      totalVesselsInPort: fleetSummary.totalInPort,
      totalTrackedVessels: fleetSummary.totalTracked,
      statusBreakdown: fleetSummary.statusBreakdown,
      vesselTypes: fleetSummary.byType,
      originPorts: fleetSummary.originPorts,
      flagStates: fleetSummary.flagStates,
      availableBerths: fleetSummary.availableBerths.map((b) => ({
        code: b.code,
        terminal: b.terminalCode,
        maxLoaMeters: b.maxLoaMeters,
        maxDraftMeters: b.maxDraftMeters,
      })),
      vessels: fleetSummary.vessels.map((v) => ({
        name: v.name,
        imo: v.imoNumber,
        type: v.typeLabelEn,
        flag: v.flagCountryEn,
        status: v.statusLabelEn,
        originPort: v.originPortEn ?? 'Unknown',
        berth: v.berthCode ?? 'Unassigned / Anchorage',
        terminal: v.terminalCode ?? 'N/A',
        containersToDischarge: v.containersToDischarge,
        cargoMt: v.cargoToDischargeMt,
      })),
    },
    matchedCargoRecords: cargoMatches.map((c) => ({
      containerNumber: c.containerNumber,
      isoType: c.isoType,
      billOfLading: c.billOfLadingNumber,
      vessel: c.vesselName,
      location: c.locationLabelEn,
      stowageOrYardCoords: c.stowageOrYardCoords,
      weightMt: c.grossWeightMt,
      cargoCategory: c.cargoCategory,
      cargoDescription: c.cargoDescriptionEn,
      clearanceStage: c.clearanceStageEn,
      trader: c.isTraderMasked ? '[MASKED_BY_RBAC]' : c.traderNameEn,
      financials: c.financialSummary ?? '[MASKED_BY_RBAC]',
      internalHoldReason: c.internalHoldReasonEn ?? (isPublicSafe ? '[MASKED_BY_RBAC]' : undefined),
      proactiveNextStep: c.proactiveGuidanceEn,
    })),
    freightAndClearanceEstimatesUsd: freightEstimates.map((f) => ({
      destination: f.destinationEn,
      corridor: f.corridorEn,
      distanceKm: f.distanceKm,
      transitHours: f.transitHoursRange,
      containerSize: f.containerSize,
      isoType: f.isoType,
      weightMt: f.weightMt,
      cargoCategory: f.cargoCategory,
      inlandHaulageUsd: f.inlandHaulageUsd,
      terminalHandlingUsd: f.terminalHandlingUsd,
      customsClearanceEstimateUsd: f.customsClearanceEstimateUsd,
      reeferSurchargeUsd: f.reeferSurchargeUsd,
      hazmatEscortUsd: f.hazmatEscortUsd,
      heavyAxleSurchargeUsd: f.heavyAxleSurchargeUsd,
      totalEstimatedUsd: f.totalEstimatedUsd,
    })),
    availableUiActions: actions.map((a) => a.labelEn),
  };

  // 8. Synthesize crisp bilingual 3-part narrative directly from live local RLS data (no external API key required)
  const structured = synthesizeLocalCopilotBrief({
    locale,
    intent,
    parsed,
    isPublicSafe,
    roleDefinition: roleDef,
    fleetSummary,
    focusedVesselId: matchedVessel?.id ?? targetVesselSummary?.id,
    cargoMatches,
    freightEstimates,
    organizations,
    matchedOrg,
    warehouses,
    auditLogs,
    sampleTrackingRefs,
    actions,
    canAssignBerth,
    canAccessClearance,
    canAccessDeliveryOrders,
  });

  const nextContext: CopilotConversationContext = {
    lastVesselId: matchedVessel?.id ?? primaryCargo?.vesselId ?? prevContext?.lastVesselId,
    lastContainerNumber:
      primaryCargo?.containerNumber ?? parsed.containerNumber ?? prevContext?.lastContainerNumber,
    lastBillOfLading:
      primaryCargo?.billOfLadingNumber ?? parsed.billOfLading ?? prevContext?.lastBillOfLading,
    lastCargoCategory: effectiveCategory,
    lastContainerSize: effectiveSize,
    lastWeightMt: effectiveWeight,
    lastIsReefer: effectiveReefer,
    lastIsHazmat: effectiveHazmat,
    lastOriginTerminalCode: effectiveTerminal,
  };

  return {
    intent,
    isPublicSafe,
    roleLabelEn: roleDef.labelEn,
    roleLabelAr: roleDef.labelAr,
    structured,
    nextContext,
    fleetSummary: focusedFleetSummary,
    cargoMatches,
    freightEstimates,
    actions,
    aiContextPayload,
  };
}
