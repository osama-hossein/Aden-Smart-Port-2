import { getRoleDefinition } from '../../lib/rbac/permissions';
import { canReadRecord, type RlsSessionContext } from '../../lib/rbac/rls';
import {
  UserRole,
  type AuditLog,
  type ClearanceWorkflow,
  type Container,
  type Locale,
  type PortCall,
  type Shipment,
  type Vessel,
} from '../../types/database';
import type { DashboardDateRange } from '../dashboard/dashboardAnalytics';

export type ReportDatasetKey =
  | 'vessel_calls'
  | 'shipments_cargo'
  | 'container_dwell'
  | 'clearance_finance'
  | 'audit_governance';

export interface ReportColumn {
  key: string;
  labelEn: string;
  labelAr: string;
}

export interface OperationalReport {
  datasetKey: ReportDatasetKey;
  titleEn: string;
  titleAr: string;
  generatedAt: string;
  dateRange: DashboardDateRange;
  columns: ReportColumn[];
  rows: Array<Record<string, string | number | boolean>>;
  summaryMetrics: Array<{
    labelEn: string;
    labelAr: string;
    value: string | number;
  }>;
  isSimulated: true;
}

export interface ReportsDatasetInput {
  vessels: Vessel[];
  portCalls: PortCall[];
  shipments: Shipment[];
  containers: Container[];
  clearanceWorkflows: ClearanceWorkflow[];
  auditLogs: AuditLog[];
}

function getCutoffMs(dateRange: DashboardDateRange, referenceMs: number): number | null {
  if (dateRange === 'all') return null;
  const days = dateRange === '7d' ? 7 : dateRange === '30d' ? 30 : 90;
  return referenceMs - days * 86_400_000;
}

function isWithinRange(iso: string | undefined, cutoffMs: number | null): boolean {
  if (cutoffMs === null || !iso) return true;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return true;
  return ms >= cutoffMs;
}

export function buildOperationalReport(
  datasetKey: ReportDatasetKey,
  data: ReportsDatasetInput,
  session: RlsSessionContext,
  dateRange: DashboardDateRange = 'all',
  referenceNowIso: string = new Date().toISOString()
): OperationalReport {
  const refMs = Date.parse(referenceNowIso) || Date.now();
  const cutoffMs = getCutoffMs(dateRange, refMs);
  const roleDef = getRoleDefinition(session.role);

  const visiblePortCalls = data.portCalls.filter(
    (pc) =>
      canReadRecord('portCalls', pc as unknown as Record<string, unknown>, session) &&
      isWithinRange(pc.eta, cutoffMs)
  );
  const visibleShipments = data.shipments.filter(
    (s) =>
      canReadRecord('shipments', s as unknown as Record<string, unknown>, session) &&
      isWithinRange(s.createdAt, cutoffMs)
  );
  const visibleContainers = data.containers.filter(
    (c) =>
      canReadRecord('containers', c as unknown as Record<string, unknown>, session) &&
      isWithinRange(c.createdAt, cutoffMs)
  );
  const visibleClearances = data.clearanceWorkflows.filter(
    (c) =>
      canReadRecord('clearanceWorkflows', c as unknown as Record<string, unknown>, session) &&
      isWithinRange(c.createdAt, cutoffMs)
  );
  const visibleAudits =
    session.role === UserRole.SUPER_ADMIN || session.role === UserRole.PORT_ADMIN
      ? data.auditLogs.filter((a) => isWithinRange(a.timestamp, cutoffMs))
      : [];

  if (datasetKey === 'vessel_calls') {
    const rows = visiblePortCalls.map((pc) => ({
      callReference: pc.callReference,
      vesselName: pc.vesselName,
      imoNumber: pc.imoNumber,
      terminalCode: pc.terminalCode,
      berthCode: pc.berthCode ?? '-',
      status: pc.status,
      eta: pc.eta,
      etd: pc.etd,
      arrivalDraftMeters: pc.arrivalDraftMeters,
      dischargeMt: pc.cargoToDischargeMt,
      loadMt: pc.cargoToLoadMt,
    }));

    return {
      datasetKey,
      titleEn: 'Vessel Calls & Berth Schedule Digest',
      titleAr: 'تقرير رحلات السفن وجدول الأرصفة',
      generatedAt: referenceNowIso,
      dateRange,
      columns: [
        { key: 'callReference', labelEn: 'Call Ref', labelAr: 'مرجع الزيارة' },
        { key: 'vesselName', labelEn: 'Vessel', labelAr: 'السفينة' },
        { key: 'imoNumber', labelEn: 'IMO', labelAr: 'IMO' },
        { key: 'terminalCode', labelEn: 'Terminal', labelAr: 'المحطة' },
        { key: 'berthCode', labelEn: 'Berth', labelAr: 'الرصيف' },
        { key: 'status', labelEn: 'Status', labelAr: 'الحالة' },
        { key: 'eta', labelEn: 'ETA', labelAr: 'الوصول المتوقع' },
        { key: 'etd', labelEn: 'ETD', labelAr: 'المغادرة المتوقعة' },
        { key: 'arrivalDraftMeters', labelEn: 'Draft (m)', labelAr: 'الغاطس (م)' },
        { key: 'dischargeMt', labelEn: 'Discharge (MT)', labelAr: 'التفريغ (طن)' },
        { key: 'loadMt', labelEn: 'Load (MT)', labelAr: 'التحميل (طن)' },
      ],
      rows,
      summaryMetrics: [
        { labelEn: 'Port Calls', labelAr: 'زيارات السفن', value: rows.length },
        {
          labelEn: 'Discharge Tonnage (MT)',
          labelAr: 'إجمالي التفريغ (طن)',
          value: rows.reduce((s, r) => s + Number(r.dischargeMt), 0),
        },
        {
          labelEn: 'Berths Assigned',
          labelAr: 'الأرصفة المخصصة',
          value: rows.filter((r) => r.berthCode !== '-').length,
        },
      ],
      isSimulated: true,
    };
  }

  if (datasetKey === 'shipments_cargo') {
    const rows = visibleShipments.map((s) => ({
      shipmentRef: s.shipmentRef ?? s.id,
      billOfLadingNumber: s.billOfLadingNumber,
      manifestNumber: s.manifestNumber,
      importerName: roleDef.isInternalStaff ? (s.importerNameEn ?? s.consigneeNameEn) : s.consigneeNameEn,
      shippingAgent: s.shippingAgentNameEn ?? '-',
      finalBuyer: s.finalBuyerNameEn ?? '-',
      originPortCode: s.originPortCode,
      status: s.status,
      grossWeightMt: s.grossWeightMt,
      declaredValueUsd: s.declaredValueUsd,
      containerCount: s.containerCount,
    }));

    return {
      datasetKey,
      titleEn: 'Cargo Shipments & Trade Parties Ledger',
      titleAr: 'تقرير الشحنات والأطراف التجارية',
      generatedAt: referenceNowIso,
      dateRange,
      columns: [
        { key: 'shipmentRef', labelEn: 'Shipment Ref', labelAr: 'مرجع الشحنة' },
        { key: 'billOfLadingNumber', labelEn: 'B/L Number', labelAr: 'رقم البوليصة' },
        { key: 'manifestNumber', labelEn: 'Manifest', labelAr: 'المنافيست' },
        { key: 'importerName', labelEn: 'Importer', labelAr: 'المستورد' },
        { key: 'shippingAgent', labelEn: 'Shipping Agent', labelAr: 'الوكيل الملاحي' },
        { key: 'finalBuyer', labelEn: 'Final Buyer', labelAr: 'المشتري النهائي' },
        { key: 'originPortCode', labelEn: 'Origin', labelAr: 'المنشأ' },
        { key: 'status', labelEn: 'Status', labelAr: 'الحالة' },
        { key: 'grossWeightMt', labelEn: 'Weight (MT)', labelAr: 'الوزن (طن)' },
        { key: 'declaredValueUsd', labelEn: 'Value (USD)', labelAr: 'القيمة ($)' },
        { key: 'containerCount', labelEn: 'Containers', labelAr: 'الحاويات' },
      ],
      rows,
      summaryMetrics: [
        { labelEn: 'Shipments', labelAr: 'عدد الشحنات', value: rows.length },
        {
          labelEn: 'Total Weight (MT)',
          labelAr: 'الوزن الإجمالي (طن)',
          value: Math.round(rows.reduce((s, r) => s + Number(r.grossWeightMt), 0) * 10) / 10,
        },
        {
          labelEn: 'Declared Value ($)',
          labelAr: 'القيمة الإجمالية ($)',
          value: rows.reduce((s, r) => s + Number(r.declaredValueUsd), 0),
        },
      ],
      isSimulated: true,
    };
  }

  if (datasetKey === 'container_dwell') {
    const rows = visibleContainers.map((c) => ({
      containerNumber: c.containerNumber,
      isoType: c.isoType,
      loadStatus: c.loadStatus,
      status: c.status,
      vesselName: c.vesselName ?? '-',
      yardSlot: c.yardLocation
        ? `${c.yardLocation.block}-${c.yardLocation.bay}-${c.yardLocation.row}-T${c.yardLocation.tier}`
        : '-',
      isReefer: c.isReefer,
      currentTempC: c.isReefer ? (c.currentTemperatureC ?? '-') : '-',
      dwellDays: c.dwellDays,
      grossWeightKg: c.grossWeightKg,
    }));

    const avgDwell =
      rows.length > 0
        ? Math.round((rows.reduce((s, r) => s + Number(r.dwellDays), 0) / rows.length) * 10) / 10
        : 0;

    return {
      datasetKey,
      titleEn: 'Container Yard Dwell & Reefer Inventory',
      titleAr: 'تقرير مكوث الحاويات والمخزون المبرد',
      generatedAt: referenceNowIso,
      dateRange,
      columns: [
        { key: 'containerNumber', labelEn: 'Container ISO', labelAr: 'رقم الحاوية' },
        { key: 'isoType', labelEn: 'Type', labelAr: 'النوع' },
        { key: 'loadStatus', labelEn: 'Load', labelAr: 'الحمولة' },
        { key: 'status', labelEn: 'Status', labelAr: 'الحالة' },
        { key: 'vesselName', labelEn: 'Vessel', labelAr: 'السفينة' },
        { key: 'yardSlot', labelEn: 'Yard Slot', labelAr: 'موقع الساحة' },
        { key: 'isReefer', labelEn: 'Reefer', labelAr: 'مبردة' },
        { key: 'currentTempC', labelEn: 'Temp (°C)', labelAr: 'الحرارة (°C)' },
        { key: 'dwellDays', labelEn: 'Dwell (d)', labelAr: 'أيام المكوث' },
        { key: 'grossWeightKg', labelEn: 'Gross (kg)', labelAr: 'الوزن (كجم)' },
      ],
      rows,
      summaryMetrics: [
        { labelEn: 'Containers', labelAr: 'إجمالي الحاويات', value: rows.length },
        { labelEn: 'Avg Dwell (Days)', labelAr: 'متوسط المكوث (يوم)', value: avgDwell },
        {
          labelEn: 'Active Reefers',
          labelAr: 'الحاويات المبردة',
          value: rows.filter((r) => r.isReefer === true).length,
        },
      ],
      isSimulated: true,
    };
  }

  if (datasetKey === 'clearance_finance') {
    const rows = visibleClearances.map((c) => ({
      referenceCode: c.referenceCode,
      billOfLadingNumber: c.billOfLadingNumber,
      consignee: c.consigneeNameEn,
      priority: c.priority,
      status: c.status,
      assessedDutiesUsd: c.assessedDutiesUsd,
      portChargesUsd: c.portChargesUsd,
      demurrageUsd: c.demurrageUsd,
      totalPayableUsd: c.totalPayableUsd,
      isPaid: c.isPaid,
    }));

    return {
      datasetKey,
      titleEn: 'Customs Clearance, Port Dues & Demurrage Ledger',
      titleAr: 'تقرير التخليص الجمركي ورسوم الميناء والأرضيات',
      generatedAt: referenceNowIso,
      dateRange,
      columns: [
        { key: 'referenceCode', labelEn: 'Clearance Ref', labelAr: 'مرجع التخليص' },
        { key: 'billOfLadingNumber', labelEn: 'B/L Number', labelAr: 'رقم البوليصة' },
        { key: 'consignee', labelEn: 'Consignee', labelAr: 'المرسل إليه' },
        { key: 'priority', labelEn: 'Priority', labelAr: 'الأولوية' },
        { key: 'status', labelEn: 'Status', labelAr: 'الحالة' },
        { key: 'assessedDutiesUsd', labelEn: 'Duties ($)', labelAr: 'الرسوم الجمركية ($)' },
        { key: 'portChargesUsd', labelEn: 'Port Charges ($)', labelAr: 'عوائد الميناء ($)' },
        { key: 'demurrageUsd', labelEn: 'Demurrage ($)', labelAr: 'الأرضيات ($)' },
        { key: 'totalPayableUsd', labelEn: 'Total Payable ($)', labelAr: 'الإجمالي ($)' },
        { key: 'isPaid', labelEn: 'Settled', labelAr: 'مسدد' },
      ],
      rows,
      summaryMetrics: [
        { labelEn: 'Clearance Files', labelAr: 'ملفات التخليص', value: rows.length },
        {
          labelEn: 'Total Assessed ($)',
          labelAr: 'إجمالي الرسوم ($)',
          value: rows.reduce((s, r) => s + Number(r.totalPayableUsd), 0),
        },
        {
          labelEn: 'Pending Settlement ($)',
          labelAr: 'مبالغ غير مسددة ($)',
          value: rows
            .filter((r) => r.isPaid === false)
            .reduce((s, r) => s + Number(r.totalPayableUsd), 0),
        },
      ],
      isSimulated: true,
    };
  }

  // audit_governance
  const rows = visibleAudits.map((a) => ({
    timestamp: a.timestamp,
    actorName: a.actorName,
    actorRole: a.actorRole,
    action: a.action,
    severity: a.severity,
    entityType: a.entityType,
    entityReference: a.entityReference,
    summaryEn: a.summaryEn,
  }));

  return {
    datasetKey: 'audit_governance',
    titleEn: 'RBAC & Governance Audit Trail',
    titleAr: 'سجل الحوكمة والتدقيق الأمني',
    generatedAt: referenceNowIso,
    dateRange,
    columns: [
      { key: 'timestamp', labelEn: 'Timestamp', labelAr: 'التوقيت' },
      { key: 'actorName', labelEn: 'Actor', labelAr: 'المستخدم' },
      { key: 'actorRole', labelEn: 'Role', labelAr: 'الدور' },
      { key: 'action', labelEn: 'Action', labelAr: 'الإجراء' },
      { key: 'severity', labelEn: 'Severity', labelAr: 'الأهمية' },
      { key: 'entityType', labelEn: 'Entity Type', labelAr: 'الكيان' },
      { key: 'entityReference', labelEn: 'Reference', labelAr: 'المرجع' },
      { key: 'summaryEn', labelEn: 'Summary', labelAr: 'الملخص' },
    ],
    rows,
    summaryMetrics: [
      { labelEn: 'Audit Entries', labelAr: 'سجلات التدقيق', value: rows.length },
      {
        labelEn: 'Warnings & Critical',
        labelAr: 'تحذيرات وأحداث حرجة',
        value: rows.filter((r) => r.severity !== 'info').length,
      },
    ],
    isSimulated: true,
  };
}

function escapeCsvCell(value: unknown): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeReportToCsv(report: OperationalReport, locale: Locale): string {
  const header = report.columns
    .map((col) => escapeCsvCell(locale === 'ar' ? col.labelAr : col.labelEn))
    .join(',');
  const lines = report.rows.map((row) =>
    report.columns.map((col) => escapeCsvCell(row[col.key])).join(',')
  );
  // Prepend UTF-8 BOM so bilingual Arabic/English exports open cleanly in Excel
  return `\uFEFF${[header, ...lines].join('\r\n')}`;
}

export function serializeReportToJson(report: OperationalReport): string {
  return JSON.stringify(
    {
      dataset: report.datasetKey,
      title: { en: report.titleEn, ar: report.titleAr },
      generatedAt: report.generatedAt,
      dateRange: report.dateRange,
      isSimulated: report.isSimulated,
      summaryMetrics: report.summaryMetrics,
      rowCount: report.rows.length,
      rows: report.rows,
    },
    null,
    2
  );
}
