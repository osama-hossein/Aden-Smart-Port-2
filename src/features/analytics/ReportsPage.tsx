import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileBarChart,
  FileJson,
  FileSpreadsheet,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import {
  auditService,
  clearanceWorkflowsService,
  containersService,
  portCallsService,
  shipmentsService,
  vesselsService,
} from '../../services';
import type { RoleCapability } from '../../security/permissions';
import {
  type AuditLog,
  type ClearanceWorkflow,
  type Container,
  type PortCall,
  type Shipment,
  type Vessel,
} from '../../types/database';
import type { DashboardDateRange } from '../dashboard/dashboardAnalytics';
import {
  buildOperationalReport,
  serializeReportToCsv,
  serializeReportToJson,
  type ReportDatasetKey,
} from './reportsLogic';

const REPORT_CATALOG: Array<{
  key: ReportDatasetKey;
  labelEn: string;
  labelAr: string;
  descEn: string;
  descAr: string;
  requiredCapabilities: RoleCapability[];
  sensitiveExport: boolean;
}> = [
  {
    key: 'vessel_calls',
    labelEn: 'Vessel Calls & Berth Digest',
    labelAr: 'تقرير رحلات السفن والأرصفة',
    descEn: 'ETA/ETD windows, berth allocation, draft, and cargo tonnage.',
    descAr: 'نوافذ الوصول والمغادرة وتخصيص الأرصفة والغاطس وحمولة التفريغ.',
    requiredCapabilities: ['canViewVessels', 'canViewBerths'],
    sensitiveExport: false,
  },
  {
    key: 'shipments_cargo',
    labelEn: 'Shipments & Trade Parties',
    labelAr: 'تقرير الشحنات والأطراف التجارية',
    descEn: 'Bills of Lading, importers, agents, final buyers, and declared values.',
    descAr: 'بوالص الشحن والمستوردون والوكلاء والمشترون النهائيون والقيم المصرحة.',
    requiredCapabilities: ['canViewSensitiveManifest'],
    sensitiveExport: true,
  },
  {
    key: 'container_dwell',
    labelEn: 'Container Yard & Dwell Report',
    labelAr: 'تقرير مكوث الحاويات والساحات',
    descEn: 'ISO inventory, yard slots, reefer temperatures, and dwell duration.',
    descAr: 'جرد الحاويات ومواقع الساحات وحرارة المبردات وأيام المكوث.',
    requiredCapabilities: ['canViewContainers'],
    sensitiveExport: false,
  },
  {
    key: 'clearance_finance',
    labelEn: 'Clearance & Port Dues Ledger',
    labelAr: 'تقرير التخليص والرسوم والأرضيات',
    descEn: 'Assessed customs duties, port charges, demurrage, and payment settlement.',
    descAr: 'الرسوم الجمركية وعوائد الميناء والأرضيات وحالة السداد.',
    requiredCapabilities: ['canViewFinancialData'],
    sensitiveExport: true,
  },
  {
    key: 'audit_governance',
    labelEn: 'Governance & Audit Trail',
    labelAr: 'سجل الحوكمة والتدقيق الأمني',
    descEn: 'Immutable chronological ledger of approvals, holds, and role actions.',
    descAr: 'سجل زمني غير قابل للتعديل للاعتمادات والقيود وإجراءات الصلاحيات.',
    requiredCapabilities: ['canViewAuditLogs'],
    sensitiveExport: true,
  },
];

function triggerBlobDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function ReportsPage() {
  const { localize, locale } = useLocale();
  const { role, user, hasCap } = useAuth();

  const canReadVessels = hasCap('canViewVessels') || hasCap('canViewBerths');
  const canReadShipments = hasCap('canViewShipments');
  const canReadContainers = hasCap('canViewContainers');
  const canReadClearance = hasCap('canViewClearance');
  const canReadAudit = hasCap('canViewAuditLogs');

  const availableDatasets = useMemo(
    () =>
      REPORT_CATALOG.filter((item) =>
        item.requiredCapabilities.some((cap) => hasCap(cap))
      ),
    [hasCap]
  );

  const [datasetKey, setDatasetKey] = useState<ReportDatasetKey>('vessel_calls');
  const [dateRange, setDateRange] = useState<DashboardDateRange>('all');

  useEffect(() => {
    if (
      availableDatasets.length > 0 &&
      !availableDatasets.some((item) => item.key === datasetKey)
    ) {
      setDatasetKey(availableDatasets[0].key);
    }
  }, [availableDatasets, datasetKey]);

  const activeDatasetMeta = useMemo(
    () => availableDatasets.find((item) => item.key === datasetKey) ?? availableDatasets[0],
    [availableDatasets, datasetKey]
  );

  const canExportCurrentDataset = activeDatasetMeta
    ? activeDatasetMeta.sensitiveExport
      ? hasCap('canExportSensitiveData')
      : hasCap('canExportOperationalData') || hasCap('canExportSensitiveData')
    : false;

  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [portCalls, setPortCalls] = useState<PortCall[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);
  const [clearances, setClearances] = useState<ClearanceWorkflow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);

  const session: RlsSessionContext = useMemo(
    () => ({ role, userId: user.uid, organizationId: user.organizationId }),
    [role, user.uid, user.organizationId]
  );

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [vslRes, pcRes, shpRes, cntRes, clrRes, audRes] = await Promise.all([
        canReadVessels
          ? vesselsService.list({ session, pageSize: 100 })
          : Promise.resolve({ items: [] as Vessel[] }),
        canReadVessels
          ? portCallsService.list({ session, pageSize: 100 })
          : Promise.resolve({ items: [] as PortCall[] }),
        canReadShipments
          ? shipmentsService.list({ session, pageSize: 200 })
          : Promise.resolve({ items: [] as Shipment[] }),
        canReadContainers
          ? containersService.list({ session, pageSize: 200 })
          : Promise.resolve({ items: [] as Container[] }),
        canReadClearance
          ? clearanceWorkflowsService.list({ session, pageSize: 100 })
          : Promise.resolve({ items: [] as ClearanceWorkflow[] }),
        canReadAudit
          ? auditService.list({ session, pageSize: 200 })
          : Promise.resolve({ items: [] as AuditLog[] }),
      ]);
      setVessels(vslRes.items);
      setPortCalls(pcRes.items);
      setShipments(shpRes.items);
      setContainers(cntRes.items);
      setClearances(clrRes.items);
      setAuditLogs(audRes.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to compile report datasets.', 'تعذر تجميع بيانات التقارير.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [
    session,
    canReadVessels,
    canReadShipments,
    canReadContainers,
    canReadClearance,
    canReadAudit,
    localize,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const effectiveDatasetKey = activeDatasetMeta?.key ?? datasetKey;

  const report = useMemo(
    () =>
      buildOperationalReport(
        effectiveDatasetKey,
        {
          vessels,
          portCalls,
          shipments,
          containers,
          clearanceWorkflows: clearances,
          auditLogs,
        },
        session,
        dateRange
      ),
    [
      effectiveDatasetKey,
      vessels,
      portCalls,
      shipments,
      containers,
      clearances,
      auditLogs,
      session,
      dateRange,
    ]
  );

  const handleExport = async (format: 'csv' | 'json') => {
    if (!canExportCurrentDataset) {
      setError(
        localize(
          'Access Restricted: Your active role does not have permission to export this dataset.',
          'الوصول مقيد: دورك الحالي لا يملك صلاحية تصدير هذا التقرير.'
        )
      );
      return;
    }

    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `aden-port-${report.datasetKey}-${stamp}.${format}`;
    if (format === 'csv') {
      const csv = serializeReportToCsv(report, locale);
      triggerBlobDownload(filename, csv, 'text/csv;charset=utf-8;');
    } else {
      const json = serializeReportToJson(report);
      triggerBlobDownload(filename, json, 'application/json;charset=utf-8;');
    }

    setExportSuccess(
      localize(`Downloaded ${filename} (${report.rows.length} rows).`, `تم تنزيل الملف ${filename} (${report.rows.length} صفاً).`)
    );

    try {
      await auditService.logActivity(
        {
          actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
          action: 'export_data',
          entityType: 'shipment',
          entityId: report.datasetKey,
          entityReference: filename,
          summaryEn: `Exported ${format.toUpperCase()} operational report (${report.datasetKey}, ${report.rows.length} rows).`,
          summaryAr: `تصدير تقرير تشغيلي بصيغة ${format.toUpperCase()} (${report.rows.length} صفاً).`,
        },
        session
      );
    } catch {
      // Non-blocking audit write
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            {localize('Operational Exports & Compliance Digests', 'التقارير التشغيلية وتصدير البيانات')}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {localize('Operational Reports Builder', 'منشئ التقارير التشغيلية')}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {localize(
              'Generate and export live simulation digests scoped strictly to your role permissions.',
              'إنشاء وتصدير التقارير التشغيلية المقيدة بصلاحيات دورك الوظيفي فقط.'
            )}
          </p>
        </div>

        {canExportCurrentDataset && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExport('csv')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
              {localize('Export CSV', 'تصدير CSV')}
            </button>
            <button
              type="button"
              onClick={() => handleExport('json')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-secondary"
            >
              <FileJson className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              {localize('Export JSON', 'تصدير JSON')}
            </button>
          </div>
        )}
      </header>

      {error && (
        <div className="rounded-xl border border-status-critical/40 bg-status-critical/10 px-4 py-3 text-xs text-status-critical">
          {error}
        </div>
      )}

      {exportSuccess && (
        <div className="flex items-center gap-2 rounded-xl border border-status-nominal/40 bg-status-nominal/10 px-4 py-3 text-xs text-status-nominal">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{exportSuccess}</span>
        </div>
      )}

      {/* Dataset Selector Cards */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {availableDatasets.map((item) => {
          const active = datasetKey === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setDatasetKey(item.key);
                setExportSuccess(null);
              }}
              className={cn(
                'rounded-xl border p-4 text-start transition-colors',
                active
                  ? 'border-primary bg-primary/10'
                  : 'border-border bg-card hover:bg-secondary/40'
              )}
            >
              <div className="flex items-center justify-between">
                <FileBarChart
                  className={cn('h-4 w-4', active ? 'text-primary' : 'text-muted-foreground')}
                />
                {active && (
                  <span className="font-mono text-[10px] font-semibold uppercase text-primary">
                    {localize('Active', 'محدد')}
                  </span>
                )}
              </div>
              <h2 className="mt-2.5 text-xs font-semibold text-foreground">
                {localize(item.labelEn, item.labelAr)}
              </h2>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {localize(item.descEn, item.descAr)}
              </p>
            </button>
          );
        })}
      </section>

      {/* Date Range + Summary Metrics */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center gap-6">
          {report.summaryMetrics.map((m, idx) => (
            <div key={idx}>
              <p className="text-[11px] text-muted-foreground">{localize(m.labelEn, m.labelAr)}</p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-foreground" dir="ltr">
                {typeof m.value === 'number' ? m.value.toLocaleString('en-US') : m.value}
              </p>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-muted-foreground">{localize('Window:', 'الفترة:')}</span>
          {(['7d', '30d', '90d', 'all'] as DashboardDateRange[]).map((rng) => (
            <button
              key={rng}
              type="button"
              onClick={() => setDateRange(rng)}
              className={cn(
                'rounded-md border px-2.5 py-1 font-mono font-medium transition-colors',
                dateRange === rng
                  ? 'border-primary bg-primary/15 text-primary'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground'
              )}
            >
              {rng.toUpperCase()}
            </button>
          ))}
        </div>
      </section>

      {/* Live Tabular Preview */}
      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-3 text-xs">
          <h2 className="font-semibold text-foreground">
            {localize(report.titleEn, report.titleAr)}
          </h2>
          <span className="inline-flex items-center gap-1.5 font-mono text-muted-foreground" dir="ltr">
            <Download className="h-3.5 w-3.5" />
            {report.rows.length} {localize('rows ready', 'صف جاهز')}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-border bg-secondary/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                {report.columns.map((col) => (
                  <th key={col.key} className="whitespace-nowrap px-4 py-3 text-start">
                    {localize(col.labelEn, col.labelAr)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {isLoading ? (
                <tr>
                  <td colSpan={report.columns.length} className="px-4 py-10 text-center text-muted-foreground">
                    {localize('Compiling operational report...', 'جاري تجميع التقرير...')}
                  </td>
                </tr>
              ) : report.rows.length === 0 ? (
                <tr>
                  <td colSpan={report.columns.length} className="px-4 py-10 text-center text-muted-foreground">
                    {localize('No records within selected date range.', 'لا توجد سجلات ضمن النطاق الزمني المحدد.')}
                  </td>
                </tr>
              ) : (
                report.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-secondary/40">
                    {report.columns.map((col) => {
                      const val = row[col.key];
                      const isNumeric = typeof val === 'number';
                      return (
                        <td
                          key={col.key}
                          className={cn(
                            'whitespace-nowrap px-4 py-2.5 text-foreground',
                            isNumeric && 'font-mono tabular-nums'
                          )}
                          dir={isNumeric ? 'ltr' : undefined}
                        >
                          {typeof val === 'boolean'
                            ? val
                              ? localize('Yes', 'نعم')
                              : localize('No', 'لا')
                            : String(val ?? '—')}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
