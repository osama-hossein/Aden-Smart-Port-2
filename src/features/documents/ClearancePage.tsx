import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CreditCard,
  ExternalLink,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { getRoleDefinition } from '../../lib/rbac/permissions';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import {
  auditService,
  clearanceWorkflowsService,
  documentsService,
  shipmentsService,
} from '../../services';
import {
  UserRole,
  type ClearanceWorkflow,
  type ClearanceWorkflowStatus,
  type DocumentRecord,
  type Shipment,
} from '../../types/database';
import { formatCurrencyUsd } from '../cargo/cargoFormatters';
import {
  buildFiveStageClearanceChecklist,
  mergeStepApproval,
} from './documentsLogic';

function getClearanceStatusMeta(
  status: ClearanceWorkflowStatus,
  localize: (en: string, ar: string) => string
) {
  switch (status) {
    case 'released':
      return { label: localize('Delivery Order Issued', 'تم إصدار إذن التسليم'), tone: 'text-status-nominal', Icon: CheckCircle2 };
    case 'approved':
      return { label: localize('Clearance Approved', 'مفرج جمركياً'), tone: 'text-status-nominal', Icon: ShieldCheck };
    case 'on_hold':
    case 'rejected':
      return { label: localize('Customs Hold', 'موقوف جمركياً'), tone: 'text-status-critical', Icon: ShieldAlert };
    case 'awaiting_payment':
      return { label: localize('Awaiting Fee Settlement', 'بانتظار سداد الرسوم'), tone: 'text-status-warning', Icon: CreditCard };
    default:
      return { label: localize('In Review / Inspection', 'قيد المراجعة والمعاينة'), tone: 'text-status-info', Icon: Clock };
  }
}

export function ClearancePage() {
  const { localize, locale } = useLocale();
  const { role, user, hasCap } = useAuth();
  const roleDef = getRoleDefinition(role);

  const [searchParams] = useSearchParams();
  const [workflows, setWorkflows] = useState<ClearanceWorkflow[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [search, setSearch] = useState(
    () => searchParams.get('search') ?? searchParams.get('q') ?? ''
  );
  const [statusFilter, setStatusFilter] = useState<'all' | ClearanceWorkflowStatus>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const session: RlsSessionContext = useMemo(
    () => ({ role, userId: user.uid, organizationId: user.organizationId }),
    [role, user.uid, user.organizationId]
  );

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [clrRes, shpRes, docRes] = await Promise.all([
        clearanceWorkflowsService.list({ session, pageSize: 100 }),
        shipmentsService.list({ session, pageSize: 200 }),
        documentsService.list({ session, pageSize: 200 }),
      ]);
      setWorkflows(clrRes.items);
      setShipments(shpRes.items);
      setDocuments(docRes.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load clearance workflows.', 'تعذر تحميل ملفات التخليص.')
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workflows.filter((w) => {
      if (statusFilter !== 'all' && w.status !== statusFilter) return false;
      if (q) {
        const hay = [
          w.referenceCode,
          w.billOfLadingNumber,
          w.consigneeNameEn,
          w.consigneeNameAr,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [workflows, statusFilter, search]);

  const canDoDocsReview =
    hasCap('canManageClearance') || hasCap('canVerifyDocuments');
  const canClearanceDecision = hasCap('canApproveClearance');
  const canConfirmPayment = hasCap('canConfirmPayments');
  const canViewDeliveryOrders = hasCap('canViewDeliveryOrders');
  const canIssueDO = hasCap('canIssueDeliveryOrders');
  const canViewFinancials = hasCap('canViewFinancialData');
  const canViewCustomsNotes = hasCap('canViewCustomsNotes');

  const actorName = locale === 'ar' ? user.fullNameAr : user.fullNameEn;

  const advanceReviewAndInspection = async (wf: ClearanceWorkflow) => {
    setBusyId(wf.id);
    try {
      let nextSteps = mergeStepApproval(
        wf,
        'manifest_verified',
        'Manifest Verified',
        'التحقق من المنافيست',
        UserRole.DOCUMENTATION_OFFICER,
        user.uid,
        actorName
      );
      nextSteps = mergeStepApproval(
        { ...wf, steps: nextSteps },
        'documents_complete',
        'Customs Review Complete',
        'اكتمال المراجعة الجمركية',
        UserRole.DOCUMENTATION_OFFICER,
        user.uid,
        actorName
      );
      nextSteps = mergeStepApproval(
        { ...wf, steps: nextSteps },
        'physical_inspection',
        'Physical Inspection Passed',
        'اجتياز المعاينة الميدانية',
        UserRole.CLEARANCE_OFFICER,
        user.uid,
        actorName
      );

      const nextStatus: ClearanceWorkflowStatus = wf.isPaid ? 'approved' : 'awaiting_payment';
      await clearanceWorkflowsService.update(
        wf.id,
        {
          steps: nextSteps,
          status: nextStatus,
          currentStepKey: wf.isPaid ? 'customs_release' : 'payment_confirmed',
          holdReasonEn: undefined,
          holdReasonAr: undefined,
        },
        session
      );
      await auditService.logActivity(
        {
          actorName,
          action: 'release_hold',
          entityType: 'clearance_workflow',
          entityId: wf.id,
          entityReference: wf.referenceCode,
          summaryEn: `Completed Customs Review & Physical Inspection for ${wf.referenceCode}.`,
          summaryAr: `استكمال المراجعة الجمركية والمعاينة للملف ${wf.referenceCode}.`,
        },
        session
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusyId(null);
    }
  };

  const confirmDutyPayment = async (wf: ClearanceWorkflow) => {
    setBusyId(wf.id);
    try {
      const now = new Date().toISOString();
      const nextSteps = mergeStepApproval(
        wf,
        'payment_confirmed',
        'Duty & Port Fee Verification',
        'تأكيد سداد الرسوم الجمركية',
        UserRole.FINANCE_OFFICER,
        user.uid,
        actorName
      );
      await clearanceWorkflowsService.update(
        wf.id,
        {
          isPaid: true,
          paidAt: now,
          steps: nextSteps,
          status: wf.status === 'awaiting_payment' ? 'approved' : wf.status,
          currentStepKey: 'customs_release',
        },
        session
      );
      await auditService.logActivity(
        {
          actorName,
          action: 'confirm_payment',
          entityType: 'clearance_workflow',
          entityId: wf.id,
          entityReference: wf.referenceCode,
          summaryEn: `Confirmed settlement of ${formatCurrencyUsd(wf.totalPayableUsd)} for ${wf.referenceCode}.`,
          summaryAr: `تأكيد سداد رسوم بقيمة ${formatCurrencyUsd(wf.totalPayableUsd)} للملف ${wf.referenceCode}.`,
        },
        session
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment confirmation failed.');
    } finally {
      setBusyId(null);
    }
  };

  const approveFinalClearance = async (wf: ClearanceWorkflow) => {
    setBusyId(wf.id);
    try {
      const nextSteps = mergeStepApproval(
        wf,
        'customs_release',
        'Clearance Approved',
        'اعتماد الإفراج الجمركي',
        UserRole.CLEARANCE_OFFICER,
        user.uid,
        actorName
      );
      await clearanceWorkflowsService.update(
        wf.id,
        {
          status: 'approved',
          currentStepKey: 'gate_out_pass',
          steps: nextSteps,
          holdReasonEn: undefined,
          holdReasonAr: undefined,
        },
        session
      );
      await shipmentsService.update(wf.shipmentId, { status: 'released' }, session);
      await auditService.logActivity(
        {
          actorName,
          action: 'approve_clearance',
          entityType: 'clearance_workflow',
          entityId: wf.id,
          entityReference: wf.referenceCode,
          summaryEn: `Approved customs clearance for ${wf.billOfLadingNumber}. Ready for Delivery Order.`,
          summaryAr: `اعتماد الإفراج الجمركي للبوليصة ${wf.billOfLadingNumber}.`,
        },
        session
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setBusyId(null);
    }
  };

  const toggleHold = async (wf: ClearanceWorkflow) => {
    setBusyId(wf.id);
    try {
      const placingHold = wf.status !== 'on_hold';
      await clearanceWorkflowsService.update(
        wf.id,
        placingHold
          ? {
              status: 'on_hold',
              holdReasonEn: 'Customs compliance hold placed pending secondary inspection.',
              holdReasonAr: 'قيد جمركي مؤقت لاستكمال الفحص التكميلي.',
            }
          : {
              status: wf.isPaid ? 'approved' : 'awaiting_payment',
              holdReasonEn: undefined,
              holdReasonAr: undefined,
            },
        session
      );
      await shipmentsService.update(
        wf.shipmentId,
        { status: placingHold ? 'on_hold' : 'under_inspection' },
        session
      );
      await auditService.logActivity(
        {
          actorName,
          action: placingHold ? 'place_hold' : 'release_hold',
          severity: placingHold ? 'warning' : 'info',
          entityType: 'clearance_workflow',
          entityId: wf.id,
          entityReference: wf.referenceCode,
          summaryEn: placingHold
            ? `Placed customs hold on ${wf.referenceCode}.`
            : `Released customs hold on ${wf.referenceCode}.`,
          summaryAr: placingHold
            ? `وضع قيد جمركي على الملف ${wf.referenceCode}.`
            : `رفع القيد الجمركي عن الملف ${wf.referenceCode}.`,
        },
        session
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hold toggle failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            {localize('Customs Inspection & Duty Control', 'التفتيش الجمركي ومراقبة الرسوم')}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {localize('Clearance Workflows', 'مسارات التخليص الجمركي')}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {localize(
              '5-Stage operational checklist: Customs Review → Inspection → Duty/Fee Verification → Clearance Approved → Delivery Order Issued.',
              'قائمة تحقق من 5 مراحل: المراجعة الجمركية ← المعاينة ← تحقق الرسوم ← اعتماد الإفراج ← إصدار إذن التسليم.'
            )}
          </p>
        </div>

        {canViewDeliveryOrders && (
          <Link
            to="/delivery-orders"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-secondary"
          >
            <ClipboardCheck className="h-3.5 w-3.5 text-primary" />
            {localize('Delivery Orders Desk', 'إدارة أذونات التسليم')}
          </Link>
        )}
      </header>

      {error && (
        <div className="rounded-xl border border-status-critical/40 bg-status-critical/10 px-4 py-3 text-xs text-status-critical">
          {error}
        </div>
      )}

      {/* Search & Status Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={localize('Search CLR ref, B/L, consignee...', 'بحث بمرجع التخليص أو البوليصة...')}
            className="w-72 rounded-lg border border-border bg-card py-2 pe-3 ps-8 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ClearanceWorkflowStatus)}
          className="rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground"
        >
          <option value="all">{localize('All Clearance Statuses', 'كل الحالات')}</option>
          <option value="document_review">{localize('Document Review', 'مراجعة الوثائق')}</option>
          <option value="on_hold">{localize('On Hold', 'موقوف')}</option>
          <option value="awaiting_payment">{localize('Awaiting Payment', 'بانتظار السداد')}</option>
          <option value="approved">{localize('Approved', 'مفرج جمركياً')}</option>
          <option value="released">{localize('DO Issued', 'صدر إذن التسليم')}</option>
        </select>
      </div>

      {/* Clearance Cards with 5-Stage Interactive Checklist */}
      {isLoading ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center text-xs text-muted-foreground">
          {localize('Loading clearance checklists...', 'جاري تحميل ملفات التخليص...')}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center text-xs text-muted-foreground">
          {localize('No clearance workflows match your criteria.', 'لا توجد ملفات تخليص مطابقة.')}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((wf) => {
            const shipment = shipments.find((s) => s.id === wf.shipmentId);
            const linkedDocs = documents.filter((d) => d.entityId === wf.shipmentId);
            const checklist = buildFiveStageClearanceChecklist(wf, shipment);
            const statusMeta = getClearanceStatusMeta(wf.status, localize);
            const StatusIcon = statusMeta.Icon;

            return (
              <article
                key={wf.id}
                className="rounded-xl border border-border bg-card p-5 transition-colors hover:border-border/90"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-primary" dir="ltr">
                        {wf.referenceCode}
                      </span>
                      <span className="text-muted-foreground">·</span>
                      <Link
                        to={`/tracking?q=${encodeURIComponent(wf.billOfLadingNumber)}`}
                        className="inline-flex items-center gap-1 font-mono font-semibold text-foreground hover:text-primary"
                        dir="ltr"
                      >
                        {wf.billOfLadingNumber}
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                      <span className="text-muted-foreground">·</span>
                      <span className="uppercase text-[11px] font-semibold text-muted-foreground">
                        {wf.priority}
                      </span>
                    </div>
                    <h2 className="mt-1 text-base font-bold text-foreground">
                      {localize(wf.consigneeNameEn, wf.consigneeNameAr)}
                    </h2>
                    {canViewCustomsNotes && wf.holdReasonEn && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-status-critical">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        {localize(wf.holdReasonEn, wf.holdReasonAr ?? wf.holdReasonEn)}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    {canViewFinancials && (
                      <div className="text-end">
                        <span className="text-[11px] text-muted-foreground">
                          {localize('Duties / Port / Demurrage', 'الرسوم / الميناء / الأرضيات')}
                        </span>
                        <div className="font-mono font-bold tabular-nums text-foreground" dir="ltr">
                          {formatCurrencyUsd(wf.totalPayableUsd)}{' '}
                          <span className={wf.isPaid ? 'text-status-nominal' : 'text-status-warning'}>
                            ({wf.isPaid ? localize('PAID', 'مسدد') : localize('DUE', 'مستحق')})
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                          {formatCurrencyUsd(wf.assessedDutiesUsd)} + {formatCurrencyUsd(wf.portChargesUsd)} +{' '}
                          {formatCurrencyUsd(wf.demurrageUsd)}
                        </div>
                      </div>
                    )}

                    <span className={cn('inline-flex items-center gap-1.5 text-xs font-semibold', statusMeta.tone)}>
                      <StatusIcon className="h-4 w-4" aria-hidden="true" />
                      {statusMeta.label}
                    </span>
                  </div>
                </div>

                {/* 5-Stage Visual Checklist */}
                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                  {checklist.map((stage) => {
                    const isDone = stage.state === 'completed';
                    const isHold = stage.state === 'hold';
                    const isActive = stage.state === 'active';
                    return (
                      <div
                        key={stage.key}
                        className={cn(
                          'rounded-lg border p-3 text-xs',
                          isDone
                            ? 'border-status-nominal/40 bg-status-nominal/10'
                            : isHold
                              ? 'border-status-critical/40 bg-status-critical/10'
                              : isActive
                                ? 'border-primary/50 bg-primary/10'
                                : 'border-border bg-background/50'
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[11px] font-semibold text-muted-foreground" dir="ltr">
                            0{stage.stageNumber}
                          </span>
                          {isDone ? (
                            <CheckCircle2 className="h-4 w-4 text-status-nominal" />
                          ) : isHold ? (
                            <ShieldAlert className="h-4 w-4 text-status-critical" />
                          ) : isActive ? (
                            <Clock className="h-4 w-4 text-primary" />
                          ) : (
                            <Clock className="h-4 w-4 text-muted-foreground/50" />
                          )}
                        </div>
                        <p className="mt-1.5 font-semibold text-foreground">
                          {localize(stage.labelEn, stage.labelAr)}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Footer Metadata & Role-Gated Operational Actions */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3 text-xs">
                  <div className="text-muted-foreground">
                    {localize('Linked Documents:', 'الوثائق المرتبطة:')}{' '}
                    <span className="font-mono font-semibold text-foreground" dir="ltr">
                      {linkedDocs.filter((d) => d.status === 'verified').length}/{linkedDocs.length}{' '}
                      {localize('verified', 'معتمدة')}
                    </span>
                  </div>

                  {roleDef.isInternalStaff && wf.status !== 'released' && (
                    <div className="flex flex-wrap items-center gap-2">
                      {canDoDocsReview && (wf.status === 'document_review' || wf.status === 'on_hold') && (
                        <button
                          type="button"
                          disabled={busyId === wf.id}
                          onClick={() => advanceReviewAndInspection(wf)}
                          className="rounded-lg border border-border bg-background px-3 py-1.5 font-medium text-foreground hover:bg-secondary disabled:opacity-60"
                        >
                          {localize('Complete Review & Inspection', 'اعتماد المراجعة والمعاينة')}
                        </button>
                      )}

                      {canConfirmPayment && !wf.isPaid && (
                        <button
                          type="button"
                          disabled={busyId === wf.id}
                          onClick={() => confirmDutyPayment(wf)}
                          className="rounded-lg border border-primary/50 bg-primary/15 px-3 py-1.5 font-semibold text-primary hover:bg-primary/25 disabled:opacity-60"
                        >
                          {localize('Confirm Fee Payment', 'تأكيد سداد الرسوم')}
                        </button>
                      )}

                      {canClearanceDecision && wf.isPaid && wf.status !== 'approved' && (
                        <button
                          type="button"
                          disabled={busyId === wf.id}
                          onClick={() => approveFinalClearance(wf)}
                          className="rounded-lg bg-status-nominal px-3 py-1.5 font-semibold text-white hover:opacity-90 disabled:opacity-60"
                        >
                          {localize('Approve Final Clearance', 'اعتماد الإفراج النهائي')}
                        </button>
                      )}

                      {canClearanceDecision && (
                        <button
                          type="button"
                          disabled={busyId === wf.id}
                          onClick={() => toggleHold(wf)}
                          className={cn(
                            'rounded-lg border px-3 py-1.5 font-medium disabled:opacity-60',
                            wf.status === 'on_hold'
                              ? 'border-status-nominal text-status-nominal hover:bg-status-nominal/10'
                              : 'border-status-critical/50 text-status-critical hover:bg-status-critical/10'
                          )}
                        >
                          {wf.status === 'on_hold'
                            ? localize('Lift Hold', 'رفع القيد')
                            : localize('Place Hold', 'وضع قيد')}
                        </button>
                      )}

                      {canIssueDO && wf.status === 'approved' && (
                        <Link
                          to="/delivery-orders"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 font-semibold text-primary-foreground hover:bg-primary/90"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" />
                          {localize('Issue Delivery Order', 'إصدار إذن التسليم')}
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
