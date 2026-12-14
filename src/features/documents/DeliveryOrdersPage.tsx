import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Container as ContainerIcon,
  FileCheck2,
  Printer,
  Search,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { getRoleDefinition } from '../../lib/rbac/permissions';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import {
  auditService,
  clearanceWorkflowsService,
  containersService,
  documentsService,
  shipmentsService,
} from '../../services';
import {
  UserRole,
  type ClearanceWorkflow,
  type Container,
  type DocumentRecord,
  type Shipment,
} from '../../types/database';
import { formatCurrencyUsd } from '../cargo/cargoFormatters';
import { formatAstDateTime } from '../maritime/maritimeFormatters';
import { evaluateDeliveryOrderEligibility, mergeStepApproval } from './documentsLogic';

export function DeliveryOrdersPage() {
  const { localize, locale } = useLocale();
  const { role, user } = useAuth();
  const roleDef = getRoleDefinition(role);

  const [searchParams] = useSearchParams();
  const [workflows, setWorkflows] = useState<ClearanceWorkflow[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [search, setSearch] = useState(
    () => searchParams.get('search') ?? searchParams.get('q') ?? ''
  );

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [passPreviewWorkflowId, setPassPreviewWorkflowId] = useState<string | null>(null);

  const session: RlsSessionContext = useMemo(
    () => ({ role, userId: user.uid, organizationId: user.organizationId }),
    [role, user.uid, user.organizationId]
  );

  const canIssueDo =
    roleDef.isInternalStaff &&
    (role === UserRole.SUPER_ADMIN ||
      role === UserRole.PORT_ADMIN ||
      role === UserRole.CLEARANCE_OFFICER);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [clrRes, shpRes, cntRes, docRes] = await Promise.all([
        clearanceWorkflowsService.list({ session, pageSize: 100 }),
        shipmentsService.list({ session, pageSize: 200 }),
        containersService.list({ session, pageSize: 200 }),
        documentsService.list({ session, pageSize: 200 }),
      ]);
      setWorkflows(clrRes.items);
      setShipments(shpRes.items);
      setContainers(cntRes.items);
      setDocuments(docRes.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load delivery orders.', 'تعذر تحميل أذونات التسليم.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [session, localize]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const qParam = searchParams.get('search') ?? searchParams.get('q');
    if (qParam !== null) {
      setSearch(qParam);
    }
  }, [searchParams]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workflows
      .map((wf) => {
        const shipment = shipments.find((s) => s.id === wf.shipmentId);
        const linkedContainers = containers.filter((c) => c.shipmentId === wf.shipmentId);
        const linkedDocs = documents.filter((d) => d.entityId === wf.shipmentId);
        const eligibility = evaluateDeliveryOrderEligibility(wf, shipment, linkedDocs);
        return { wf, shipment, linkedContainers, linkedDocs, eligibility };
      })
      .filter((row) => {
        if (!q) return true;
        const haystack = [
          row.eligibility.deliveryOrderCode,
          row.wf.referenceCode,
          row.wf.billOfLadingNumber,
          row.wf.consigneeNameEn,
          row.wf.consigneeNameAr,
          ...row.linkedContainers.map((c) => c.containerNumber),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      });
  }, [workflows, shipments, containers, documents, search]);

  const handleIssueDeliveryOrder = async (row: (typeof rows)[number]) => {
    if (!canIssueDo || !row.eligibility.eligible || row.eligibility.alreadyIssued) return;
    setBusyId(row.wf.id);
    setError(null);
    try {
      const now = new Date().toISOString();
      const actorName = locale === 'ar' ? user.fullNameAr : user.fullNameEn;
      const nextSteps = mergeStepApproval(
        row.wf,
        'gate_out_pass',
        'Delivery Order Issued',
        'إصدار إذن التسليم',
        UserRole.CLEARANCE_OFFICER,
        user.uid,
        actorName
      );

      await clearanceWorkflowsService.update(
        row.wf.id,
        {
          status: 'released',
          currentStepKey: 'gate_out_pass',
          steps: nextSteps,
          releasedAt: now,
        },
        session
      );

      await shipmentsService.update(row.wf.shipmentId, { status: 'delivered' }, session);

      for (const cnt of row.linkedContainers) {
        await containersService.update(
          cnt.id,
          { status: 'gate_out', releasedAt: now },
          session
        );
      }

      const doDocId = `doc-do-${row.wf.id}`;
      await documentsService.create(
        {
          id: doDocId,
          documentNumber: row.eligibility.deliveryOrderCode,
          titleEn: `Gate-Out Delivery Order · ${row.wf.billOfLadingNumber}`,
          titleAr: `إذن تسليم وبوابة خروج · ${row.wf.billOfLadingNumber}`,
          type: 'delivery_order',
          status: 'verified',
          entityType: 'shipment',
          entityId: row.wf.shipmentId,
          entityReference: row.wf.billOfLadingNumber,
          organizationId: row.wf.consigneeOrgId,
          fileName: `${row.eligibility.deliveryOrderCode}.pdf`,
          mimeType: 'application/pdf',
          fileSizeBytes: 184200,
          version: 1,
          uploadedByUserId: user.uid,
          uploadedByName: actorName,
          reviewedByUserId: user.uid,
          reviewedAt: now,
          createdAt: now,
          updatedAt: now,
          createdBy: user.uid,
          updatedBy: user.uid,
          isSimulated: true,
        },
        session
      );

      await auditService.logActivity(
        {
          actorName,
          action: 'approve_clearance',
          entityType: 'clearance_workflow',
          entityId: row.wf.id,
          entityReference: row.eligibility.deliveryOrderCode,
          summaryEn: `Issued Delivery Order ${row.eligibility.deliveryOrderCode} and gate-out pass for ${row.wf.billOfLadingNumber}.`,
          summaryAr: `إصدار إذن التسليم ${row.eligibility.deliveryOrderCode} وتصريح الخروج للبوليصة ${row.wf.billOfLadingNumber}.`,
        },
        session
      );

      setPassPreviewWorkflowId(row.wf.id);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to issue delivery order.', 'تعذر إصدار إذن التسليم.')
      );
    } finally {
      setBusyId(null);
    }
  };

  const previewRow = rows.find((r) => r.wf.id === passPreviewWorkflowId) ?? null;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            {localize('Terminal Gate Release & Dispatch', 'تصاريح الخروج وبوابات المحطات')}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {localize('Delivery Orders & Gate Passes', 'أذونات التسليم وتصاريح البوابة')}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {localize(
              'Authorize electronic Delivery Orders once documents are verified, dues settled, and customs holds cleared.',
              'إصدار أذونات التسليم الإلكترونية بعد التحقق من الوثائق وسداد الرسوم ورفع القيود الجمركية.'
            )}
          </p>
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-status-critical/40 bg-status-critical/10 px-4 py-3 text-xs text-status-critical">
          {error}
        </div>
      )}

      {/* Summary Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">{localize('Ready for Issuance', 'جاهزة لإصدار الإذن')}</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-primary" dir="ltr">
            {rows.filter((r) => r.eligibility.eligible && !r.eligibility.alreadyIssued).length}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">{localize('Issued & Released', 'أذونات صادرة ومفرجة')}</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-status-nominal" dir="ltr">
            {rows.filter((r) => r.eligibility.alreadyIssued).length}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">{localize('Blocked by Hold / Unpaid', 'معلقة بسبب قيود أو رسوم')}</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-status-warning" dir="ltr">
            {rows.filter((r) => !r.eligibility.eligible && !r.eligibility.alreadyIssued).length}
          </p>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={localize(
              'Filter by B/L, DO code, container, or consignee...',
              'تصفية برقم البوليصة أو إذن التسليم أو الحاوية...'
            )}
            className="w-80 max-w-full rounded-lg border border-border bg-card py-2 pe-3 ps-8 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        {search.trim() && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="text-xs font-medium text-primary hover:underline"
          >
            {localize('Clear filter', 'مسح التصفية')}
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-border bg-secondary/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 text-start">{localize('DO Number', 'رقم إذن التسليم')}</th>
                <th className="px-4 py-3 text-start">{localize('B/L & Consignee', 'البوليصة والمرسل إليه')}</th>
                <th className="px-4 py-3 text-start">{localize('Containers', 'الحاويات')}</th>
                <th className="px-4 py-3 text-end">{localize('Port Dues', 'الرسوم')}</th>
                <th className="px-4 py-3 text-start">{localize('Release Readiness', 'جاهزية الإصدار')}</th>
                <th className="px-4 py-3 text-end">{localize('Action', 'الإجراء')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    {localize('Checking clearance & delivery readiness...', 'جاري فحص جاهزية أذونات التسليم...')}
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    {localize('No clearance files available.', 'لا توجد ملفات متاحة.')}
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const { wf, linkedContainers, eligibility } = row;
                  return (
                    <tr key={wf.id} className="hover:bg-secondary/40">
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-primary" dir="ltr">
                          {eligibility.deliveryOrderCode}
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                          {wf.referenceCode}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono font-medium text-foreground" dir="ltr">
                          {wf.billOfLadingNumber}
                        </div>
                        <div className="text-muted-foreground">
                          {localize(wf.consigneeNameEn, wf.consigneeNameAr)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {linkedContainers.length === 0 ? (
                          <span className="text-muted-foreground">
                            {localize('Bulk / General Cargo', 'بضاعة عامة / صب')}
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {linkedContainers.map((c) => (
                              <span
                                key={c.id}
                                className="inline-flex items-center gap-1 font-mono text-[11px] text-foreground"
                                dir="ltr"
                              >
                                <ContainerIcon className="h-3 w-3 text-primary" />
                                {c.containerNumber}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-end font-mono tabular-nums" dir="ltr">
                        <div className="font-semibold text-foreground">
                          {formatCurrencyUsd(wf.totalPayableUsd)}
                        </div>
                        <div className={wf.isPaid ? 'text-status-nominal' : 'text-status-warning'}>
                          {wf.isPaid ? localize('Settled', 'مسدد') : localize('Unpaid', 'غير مسدد')}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {eligibility.alreadyIssued ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-status-nominal">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {localize('Gate-Out Pass Issued', 'تم إصدار تصريح الخروج')}
                          </span>
                        ) : eligibility.eligible ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            {localize('Eligible · All Checks Passed', 'مؤهل · مستوفٍ لكافة الشروط')}
                          </span>
                        ) : (
                          <div className="space-y-0.5 text-[11px] text-status-warning">
                            {eligibility.reasons.map((r, i) => (
                              <div key={i} className="flex items-center gap-1">
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                                <span>{localize(r.en, r.ar)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-end">
                        {eligibility.alreadyIssued ? (
                          <button
                            type="button"
                            onClick={() => setPassPreviewWorkflowId(wf.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 font-medium text-foreground hover:bg-secondary"
                          >
                            <FileCheck2 className="h-3.5 w-3.5 text-status-nominal" />
                            {localize('View Gate Pass', 'عرض التصريح')}
                          </button>
                        ) : eligibility.eligible && canIssueDo ? (
                          <button
                            type="button"
                            disabled={busyId === wf.id}
                            onClick={() => handleIssueDeliveryOrder(row)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                          >
                            <ClipboardCheck className="h-3.5 w-3.5" />
                            {busyId === wf.id
                              ? localize('Issuing...', 'جاري الإصدار...')
                              : localize('Issue Delivery Order', 'إصدار إذن التسليم')}
                          </button>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">
                            {localize('Pending prerequisites', 'بانتظار استيفاء المتطلبات')}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Electronic Delivery Order Pass Modal */}
      {previewRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-bold text-foreground">
                  {localize('Electronic Gate-Out Delivery Order', 'إذن التسليم وتصريح الخروج الإلكتروني')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPassPreviewWorkflowId(null)}
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 rounded-xl border border-border bg-background/60 p-4 text-xs">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <span className="text-muted-foreground">{localize('Order Code', 'رمز الإذن')}</span>
                <span className="font-mono text-base font-bold text-primary" dir="ltr">
                  {previewRow.eligibility.deliveryOrderCode}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{localize('Bill of Lading', 'بوليصة الشحن')}</span>
                <span className="font-mono text-foreground" dir="ltr">
                  {previewRow.wf.billOfLadingNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{localize('Consignee', 'المرسل إليه')}</span>
                <span className="font-semibold text-foreground">
                  {localize(previewRow.wf.consigneeNameEn, previewRow.wf.consigneeNameAr)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{localize('Issued At (AST)', 'توقيت الإصدار')}</span>
                <span className="font-mono text-foreground" dir="ltr">
                  {formatAstDateTime(previewRow.wf.releasedAt ?? previewRow.wf.updatedAt)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{localize('Fee Settlement', 'سداد الرسوم')}</span>
                <span className="font-mono font-semibold text-status-nominal" dir="ltr">
                  {formatCurrencyUsd(previewRow.wf.totalPayableUsd)} · {localize('SETTLED', 'مسدد')}
                </span>
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3.5 py-2 text-xs font-medium text-foreground hover:bg-secondary"
              >
                <Printer className="h-3.5 w-3.5" />
                {localize('Print Pass', 'طباعة التصريح')}
              </button>
              <button
                type="button"
                onClick={() => setPassPreviewWorkflowId(null)}
                className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
              >
                {localize('Close', 'إغلاق')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
