import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  FileText,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { useToast } from '../../app/providers/ToastProvider';
import { DeleteConfirmModal } from '../../components/common/DeleteConfirmModal';
import { getRoleDefinition } from '../../lib/rbac/permissions';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import {
  auditService,
  deleteService,
  documentsService,
  organizationsService,
  shipmentsService,
} from '../../services';
import {
  UserRole,
  type DocumentRecord,
  type DocumentType,
  type DocumentVerificationStatus,
  type Organization,
  type Shipment,
} from '../../types/database';
import { formatAstDateTime } from '../maritime/maritimeFormatters';
import { applyDocumentReview, validateDocumentUpload } from './documentsLogic';

function getDocTypeLabel(type: DocumentType, localize: (en: string, ar: string) => string): string {
  switch (type) {
    case 'bill_of_lading':
      return localize('Bill of Lading', 'بوليصة شحن');
    case 'manifest_summary':
      return localize('Manifest Summary', 'ملخص المنافيست');
    case 'commercial_invoice':
      return localize('Commercial Invoice', 'فاتورة تجارية');
    case 'packing_list':
      return localize('Packing List', 'قائمة تعبئة');
    case 'certificate_of_origin':
      return localize('Certificate of Origin', 'شهادة منشأ');
    case 'customs_declaration':
      return localize('Customs Declaration', 'بيان جمركي');
    case 'health_certificate':
      return localize('Health Certificate', 'شهادة صحية');
    case 'inspection_report':
      return localize('Inspection Report', 'تقرير معاينة');
    case 'dangerous_goods_declaration':
      return localize('Dangerous Goods Decl.', 'إقرار مواد خطرة');
    case 'delivery_order':
      return localize('Delivery Order', 'إذن تسليم');
    case 'payment_receipt':
      return localize('Payment Receipt', 'إيصال سداد');
    case 'port_clearance_certificate':
      return localize('Port Clearance Cert.', 'شهادة إخلاء طرف');
  }
}

function getDocStatusMeta(
  status: DocumentVerificationStatus,
  localize: (en: string, ar: string) => string
) {
  switch (status) {
    case 'verified':
      return { label: localize('Verified', 'معتمد'), tone: 'text-status-nominal', Icon: CheckCircle2 };
    case 'rejected':
      return { label: localize('Rejected', 'مرفوض'), tone: 'text-status-critical', Icon: XCircle };
    case 'under_review':
      return { label: localize('Under Review', 'قيد المراجعة'), tone: 'text-status-warning', Icon: Clock };
    case 'uploaded':
      return { label: localize('Uploaded', 'تم الرفع'), tone: 'text-status-info', Icon: FileText };
    case 'expired':
      return { label: localize('Expired', 'منتهي الصلاحية'), tone: 'text-status-critical', Icon: AlertTriangle };
    default:
      return { label: localize('Draft', 'مسودة'), tone: 'text-muted-foreground', Icon: FileText };
  }
}

export function DocumentsPage() {
  const { localize, locale } = useLocale();
  const { role, user, can } = useAuth();
  const { showToast } = useToast();
  const roleDef = getRoleDefinition(role);

  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | DocumentType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | DocumentVerificationStatus>('all');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [deletingDoc, setDeletingDoc] = useState<DocumentRecord | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Upload modal state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [docNumber, setDocNumber] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [docType, setDocType] = useState<DocumentType>('bill_of_lading');
  const [shipmentId, setShipmentId] = useState('');
  const [fileName, setFileName] = useState('document-scan.pdf');
  const [fileSizeBytes, setFileSizeBytes] = useState(284500);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  // Review / reject state
  const [rejectReason, setRejectReason] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [isReviewing, setIsReviewing] = useState(false);

  const session: RlsSessionContext = useMemo(
    () => ({ role, userId: user.uid, organizationId: user.organizationId }),
    [role, user.uid, user.organizationId]
  );

  const canUpload =
    can('documents', 'create') &&
    (roleDef.isInternalStaff || role === UserRole.TRADER_IMPORTER);
  const canVerify = roleDef.isInternalStaff && can('documents', 'verify');
  const isSuperAdmin = role === UserRole.SUPER_ADMIN;

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [docRes, shpRes, orgRes] = await Promise.all([
        documentsService.list({ session, pageSize: 200 }),
        shipmentsService.list({ session, pageSize: 200 }),
        organizationsService.list({ session, pageSize: 100 }),
      ]);
      setDocuments(docRes.items);
      setShipments(shpRes.items);
      setOrganizations(orgRes.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load documents.', 'تعذر تحميل سجل الوثائق.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [session, localize]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (typeFilter !== 'all' && d.type !== typeFilter) return false;
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;
      if (q) {
        const hay = [
          d.documentNumber,
          d.titleEn,
          d.titleAr,
          d.entityReference,
          d.fileName,
          d.uploadedByName,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [documents, typeFilter, statusFilter, search]);

  const selectedDoc = useMemo(
    () => documents.find((d) => d.id === selectedDocId) ?? null,
    [documents, selectedDocId]
  );

  const openUploadModal = () => {
    setDocNumber(`DOC-${Math.floor(100000 + Math.random() * 899999)}`);
    setTitleEn('');
    setTitleAr('');
    setDocType('commercial_invoice');
    setShipmentId(shipments[0]?.id ?? '');
    setFileName('commercial-invoice-signed.pdf');
    setFileSizeBytes(325000);
    setUploadError(null);
    setIsUploadOpen(true);
  };

  const handleUploadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    const linkedShipment = shipments.find((s) => s.id === shipmentId);
    const resolvedOrgId =
      role === UserRole.TRADER_IMPORTER
        ? user.organizationId ?? ''
        : linkedShipment?.consigneeOrgId ?? organizations[0]?.id ?? '';

    const validation = validateDocumentUpload(
      {
        documentNumber: docNumber,
        titleEn,
        titleAr,
        type: docType,
        entityType: 'shipment',
        entityId: shipmentId,
        organizationId: resolvedOrgId,
        fileName,
        fileSizeBytes,
      },
      documents
    );

    if (!validation.valid) {
      setUploadError(
        validation.errors.map((err) => (locale === 'ar' ? err.ar : err.en)).join(' ')
      );
      return;
    }

    setIsUploading(true);
    try {
      const now = new Date().toISOString();
      const id = `doc-${Date.now().toString(36)}`;
      await documentsService.create(
        {
          id,
          documentNumber: docNumber.trim().toUpperCase(),
          titleEn: titleEn.trim(),
          titleAr: titleAr.trim(),
          type: docType,
          status: 'uploaded',
          entityType: 'shipment',
          entityId: shipmentId,
          entityReference: linkedShipment?.billOfLadingNumber ?? shipmentId,
          organizationId: resolvedOrgId,
          fileName: fileName.trim(),
          mimeType: 'application/pdf',
          fileSizeBytes,
          version: 1,
          uploadedByUserId: user.uid,
          uploadedByName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
          checksumSha256: `sim-sha256-${Date.now().toString(16)}`,
          createdAt: now,
          updatedAt: now,
          createdBy: user.uid,
          updatedBy: user.uid,
          isSimulated: true,
        },
        session
      );

      if (roleDef.isInternalStaff) {
        await auditService.logActivity(
          {
            actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
            action: 'create',
            entityType: 'document',
            entityId: id,
            entityReference: docNumber.trim().toUpperCase(),
            summaryEn: `Uploaded ${docType} (${docNumber.trim().toUpperCase()}) for ${linkedShipment?.billOfLadingNumber ?? shipmentId}.`,
            summaryAr: `تم رفع مستند (${docNumber.trim().toUpperCase()}) للشحنة ${linkedShipment?.billOfLadingNumber ?? shipmentId}.`,
          },
          session
        );
      }
      setIsUploadOpen(false);
      await loadData();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : localize('Upload failed.', 'فشل رفع المستند.')
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleReview = async (decision: 'verify' | 'reject') => {
    if (!selectedDoc) return;
    setReviewError(null);
    const result = applyDocumentReview(selectedDoc, decision, user.uid, rejectReason);
    if (result.error) {
      setReviewError(localize(result.error.en, result.error.ar));
      return;
    }

    setIsReviewing(true);
    try {
      await documentsService.update(selectedDoc.id, result.patch, session);
      await auditService.logActivity(
        {
          actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
          action: decision === 'verify' ? 'verify_document' : 'reject_document',
          severity: decision === 'reject' ? 'warning' : 'info',
          entityType: 'document',
          entityId: selectedDoc.id,
          entityReference: selectedDoc.documentNumber,
          summaryEn:
            decision === 'verify'
              ? `Verified ${selectedDoc.documentNumber} (${selectedDoc.entityReference}).`
              : `Rejected ${selectedDoc.documentNumber}: ${rejectReason.trim()}`,
          summaryAr:
            decision === 'verify'
              ? `اعتماد المستند ${selectedDoc.documentNumber} (${selectedDoc.entityReference}).`
              : `رفض المستند ${selectedDoc.documentNumber}: ${rejectReason.trim()}`,
        },
        session
      );
      setRejectReason('');
      await loadData();
    } catch (err) {
      setReviewError(
        err instanceof Error ? err.message : localize('Review action failed.', 'تعذر تنفيذ المراجعة.')
      );
    } finally {
      setIsReviewing(false);
    }
  };

  const counts = useMemo(
    () => ({
      total: documents.length,
      verified: documents.filter((d) => d.status === 'verified').length,
      pending: documents.filter((d) => d.status === 'uploaded' || d.status === 'under_review').length,
      rejected: documents.filter((d) => d.status === 'rejected').length,
    }),
    [documents]
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            {localize('Maritime Trade & Customs Documentation', 'وثائق التجارة البحرية والتخليص')}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {localize('Documents & Verification Vault', 'خزينة الوثائق والتحقق الإلكتروني')}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {localize(
              'Manage Bills of Lading, Commercial Invoices, Packing Lists, Certificates of Origin, and Customs Declarations.',
              'إدارة بوالص الشحن والفواتير التجارية وقوائم التعبئة وشهادات المنشأ والبيانات الجمركية.'
            )}
          </p>
        </div>

        {canUpload && (
          <button
            type="button"
            onClick={openUploadModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {localize('Upload Document', 'رفع وثيقة جديدة')}
          </button>
        )}
      </header>

      {error && (
        <div className="rounded-xl border border-status-critical/40 bg-status-critical/10 px-4 py-3 text-xs text-status-critical">
          {error}
        </div>
      )}

      {/* Summary Strip */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">{localize('Total Documents', 'إجمالي الوثائق')}</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-foreground" dir="ltr">
            {counts.total}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">{localize('Verified & Approved', 'معتمدة وسارية')}</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-status-nominal" dir="ltr">
            {counts.verified}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">{localize('Pending Verification', 'بانتظار المراجعة')}</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-status-warning" dir="ltr">
            {counts.pending}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">{localize('Rejected / Action Needed', 'مرفوضة وتحتاج تعديل')}</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-status-critical" dir="ltr">
            {counts.rejected}
          </p>
        </div>
      </section>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={localize('Search doc #, B/L, filename...', 'بحث برقم المستند أو البوليصة...')}
            className="w-72 rounded-lg border border-border bg-card py-2 pe-3 ps-8 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | DocumentType)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-foreground"
          >
            <option value="all">{localize('All Types', 'كل الأنواع')}</option>
            <option value="bill_of_lading">{localize('Bill of Lading', 'بوليصة شحن')}</option>
            <option value="commercial_invoice">{localize('Commercial Invoice', 'فاتورة تجارية')}</option>
            <option value="packing_list">{localize('Packing List', 'قائمة تعبئة')}</option>
            <option value="certificate_of_origin">{localize('Certificate of Origin', 'شهادة منشأ')}</option>
            <option value="customs_declaration">{localize('Customs Declaration', 'بيان جمركي')}</option>
            <option value="health_certificate">{localize('Health Certificate', 'شهادة صحية')}</option>
            <option value="delivery_order">{localize('Delivery Order', 'إذن تسليم')}</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | DocumentVerificationStatus)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-foreground"
          >
            <option value="all">{localize('All Statuses', 'كل الحالات')}</option>
            <option value="uploaded">{localize('Uploaded', 'مرفوع')}</option>
            <option value="under_review">{localize('Under Review', 'قيد المراجعة')}</option>
            <option value="verified">{localize('Verified', 'معتمد')}</option>
            <option value="rejected">{localize('Rejected', 'مرفوض')}</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-border bg-secondary/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 text-start">{localize('Doc #', 'رقم الوثيقة')}</th>
                <th className="px-4 py-3 text-start">{localize('Title & File', 'العنوان والملف')}</th>
                <th className="px-4 py-3 text-start">{localize('Type', 'النوع')}</th>
                <th className="px-4 py-3 text-start">{localize('Linked B/L', 'البوليصة')}</th>
                <th className="px-4 py-3 text-start">{localize('Uploaded By', 'رافع الملف')}</th>
                <th className="px-4 py-3 text-start">{localize('Status', 'الحالة')}</th>
                <th className="px-4 py-3 text-end">{localize('Inspect', 'فحص')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                    {localize('Loading documents...', 'جاري تحميل الوثائق...')}
                  </td>
                </tr>
              ) : filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                    {localize('No matching documents found.', 'لا توجد وثائق مطابقة.')}
                  </td>
                </tr>
              ) : (
                filteredDocs.map((doc) => {
                  const meta = getDocStatusMeta(doc.status, localize);
                  const StatusIcon = meta.Icon;
                  return (
                    <tr
                      key={doc.id}
                      onClick={() => {
                        setSelectedDocId(doc.id);
                        setReviewError(null);
                      }}
                      className="cursor-pointer transition-colors hover:bg-secondary/40"
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-primary" dir="ltr">
                        {doc.documentNumber}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">
                          {localize(doc.titleEn, doc.titleAr)}
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                          {doc.fileName} · {Math.round(doc.fileSizeBytes / 1024)} KB · v{doc.version}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-foreground">{getDocTypeLabel(doc.type, localize)}</td>
                      <td className="px-4 py-3 font-mono text-foreground" dir="ltr">
                        {doc.entityReference}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{doc.uploadedByName}</td>
                      <td className="px-4 py-3">
                        <span className={cn('inline-flex items-center gap-1.5 font-medium', meta.tone)}>
                          <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDocId(doc.id);
                              setReviewError(null);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-border px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-secondary"
                          >
                            <Eye className="h-3 w-3" />
                            {localize('Review', 'مراجعة')}
                          </button>
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeletingDoc(doc);
                              }}
                              aria-label={localize(`Delete document ${doc.documentNumber}`, `حذف الوثيقة ${doc.documentNumber}`)}
                              title={localize('Delete Document (Super Admin)', 'حذف الوثيقة (مدير النظام الأعلى)')}
                              className="rounded border border-status-critical/35 bg-status-critical/10 p-1 text-status-critical hover:bg-status-critical/20"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Document Review Drawer */}
      {selectedDoc && (
        <div className="fixed inset-0 z-50">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={() => setSelectedDocId(null)}
          />
          <aside className="fixed inset-y-0 end-0 z-50 flex w-full max-w-lg flex-col border-s border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div>
                <p className="font-mono text-[11px] text-primary" dir="ltr">
                  {selectedDoc.documentNumber}
                </p>
                <h2 className="text-base font-bold text-foreground">
                  {localize(selectedDoc.titleEn, selectedDoc.titleAr)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDocId(null)}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6 text-xs">
              <div className="space-y-2 rounded-xl border border-border bg-background/60 p-4">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{localize('Document Type', 'نوع الوثيقة')}</span>
                  <span className="font-medium text-foreground">{getDocTypeLabel(selectedDoc.type, localize)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{localize('Linked Reference', 'المرجع المرتبط')}</span>
                  <span className="font-mono text-foreground" dir="ltr">{selectedDoc.entityReference}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{localize('Attachment', 'الملف')}</span>
                  <span className="font-mono text-foreground" dir="ltr">{selectedDoc.fileName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{localize('Uploaded', 'تاريخ الرفع')}</span>
                  <span className="font-mono text-foreground" dir="ltr">
                    {formatAstDateTime(selectedDoc.createdAt)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{localize('Current Status', 'الحالة الحالية')}</span>
                  <span className={cn('font-semibold', getDocStatusMeta(selectedDoc.status, localize).tone)}>
                    {getDocStatusMeta(selectedDoc.status, localize).label}
                  </span>
                </div>
              </div>

              {selectedDoc.rejectionReason && (
                <div className="rounded-xl border border-status-critical/40 bg-status-critical/10 p-4 text-status-critical">
                  <p className="font-semibold">{localize('Rejection Note', 'سبب الرفض')}</p>
                  <p className="mt-1">{selectedDoc.rejectionReason}</p>
                </div>
              )}

              {/* Simulated PDF Preview Panel */}
              <div className="rounded-xl border border-dashed border-border bg-background/40 p-6 text-center">
                <FileCheck2 className="mx-auto h-8 w-8 text-primary" aria-hidden="true" />
                <p className="mt-2 font-mono text-xs font-semibold text-foreground" dir="ltr">
                  {selectedDoc.fileName}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {localize(
                    'Simulated digital maritime document preview (PDF/A · Verified checksum metadata).',
                    'معاينة رقمية محاكية للوثيقة البحرية.'
                  )}
                </p>
                {selectedDoc.checksumSha256 && (
                  <p className="mt-2 font-mono text-[10px] text-muted-foreground" dir="ltr">
                    SHA256: {selectedDoc.checksumSha256}
                  </p>
                )}
              </div>

              {canVerify && (
                <div className="space-y-3 rounded-xl border border-border bg-background/60 p-4">
                  <h3 className="font-semibold text-foreground">
                    {localize('Documentation Verification Decision', 'قرار اعتماد الوثيقة')}
                  </h3>
                  {reviewError && (
                    <div className="rounded-lg border border-status-critical/40 bg-status-critical/10 px-3 py-2 text-status-critical">
                      {reviewError}
                    </div>
                  )}
                  <textarea
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    rows={2}
                    placeholder={localize(
                      'Required only when rejecting (e.g., missing exporter stamp or weight mismatch)...',
                      'مطلوب فقط في حال الرفض (مثال: عدم تطابق الوزن أو نقص الختم)...'
                    )}
                    className="w-full rounded-lg border border-border bg-card p-2.5 text-xs text-foreground"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isReviewing}
                      onClick={() => handleReview('verify')}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-status-nominal px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {localize('Verify & Approve', 'اعتماد الوثيقة')}
                    </button>
                    <button
                      type="button"
                      disabled={isReviewing}
                      onClick={() => handleReview('reject')}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-status-critical bg-status-critical/10 px-3.5 py-2 text-xs font-semibold text-status-critical hover:bg-status-critical/20 disabled:opacity-60"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {localize('Reject Document', 'رفض مع السبب')}
                    </button>
                  </div>
                </div>
              )}
              {isSuperAdmin && (
                <div className="border-t border-border pt-4">
                  <button
                    type="button"
                    onClick={() => setDeletingDoc(selectedDoc)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-status-critical/40 bg-status-critical/10 px-3.5 py-2 text-xs font-semibold text-status-critical hover:bg-status-critical/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{localize('Delete Document Permanently', 'حذف الوثيقة نهائياً')}</span>
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Upload Document Modal */}
      {isUploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Upload className="h-4 w-4 text-primary" />
                {localize('Upload Maritime Document', 'رفع وثيقة بحرية')}
              </h3>
              <button
                type="button"
                onClick={() => setIsUploadOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleUploadSubmit} className="mt-4 space-y-3 text-xs">
              {uploadError && (
                <div className="rounded-lg border border-status-critical/40 bg-status-critical/10 px-3 py-2 text-status-critical">
                  {uploadError}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Document Number', 'رقم الوثيقة')}
                  </label>
                  <input
                    value={docNumber}
                    onChange={(e) => setDocNumber(e.target.value)}
                    dir="ltr"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Document Type', 'نوع الوثيقة')}
                  </label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as DocumentType)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
                  >
                    <option value="bill_of_lading">{localize('Bill of Lading', 'بوليصة شحن')}</option>
                    <option value="commercial_invoice">{localize('Commercial Invoice', 'فاتورة تجارية')}</option>
                    <option value="packing_list">{localize('Packing List', 'قائمة تعبئة')}</option>
                    <option value="certificate_of_origin">{localize('Certificate of Origin', 'شهادة منشأ')}</option>
                    <option value="customs_declaration">{localize('Customs Declaration', 'بيان جمركي')}</option>
                    <option value="health_certificate">{localize('Health Certificate', 'شهادة صحية')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-medium text-muted-foreground">
                  {localize('Linked Shipment', 'الشحنة المرتبطة')}
                </label>
                <select
                  value={shipmentId}
                  onChange={(e) => setShipmentId(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
                >
                  {shipments.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.billOfLadingNumber} — {localize(s.consigneeNameEn, s.consigneeNameAr)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Title (EN)', 'العنوان (EN)')}
                  </label>
                  <input
                    value={titleEn}
                    onChange={(e) => setTitleEn(e.target.value)}
                    placeholder="Packing List · Shipment 260881"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Title (AR)', 'العنوان (AR)')}
                  </label>
                  <input
                    value={titleAr}
                    onChange={(e) => setTitleAr(e.target.value)}
                    placeholder="قائمة التعبئة · الشحنة 260881"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-medium text-muted-foreground">
                  {localize('Select File or Enter Filename', 'اختيار ملف أو إدخال اسم الملف')}
                </label>
                <div className="flex flex-col gap-2">
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.csv,.xlsx"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setFileName(f.name);
                        setFileSizeBytes(Math.max(1024, f.size));
                      }
                    }}
                    className="text-xs text-muted-foreground"
                  />
                  <input
                    value={fileName}
                    onChange={(e) => setFileName(e.target.value)}
                    dir="ltr"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsUploadOpen(false)}
                  className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium text-foreground hover:bg-secondary"
                >
                  {localize('Cancel', 'إلغاء')}
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                >
                  {isUploading ? localize('Uploading...', 'جاري الرفع...') : localize('Upload Document', 'رفع الوثيقة')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isSuperAdmin && (
        <DeleteConfirmModal
          isOpen={Boolean(deletingDoc)}
          titleEn="Delete Document Record"
          titleAr="حذف سجل الوثيقة"
          itemLabel={
            deletingDoc
              ? localize(deletingDoc.titleEn, deletingDoc.titleAr)
              : ''
          }
          itemReference={
            deletingDoc
              ? `${deletingDoc.documentNumber} · ${deletingDoc.entityReference}`
              : undefined
          }
          consequenceEn="This document metadata and verification record will be permanently removed from the vault without affecting the linked shipment."
          consequenceAr="سيتم حذف سجل هذه الوثيقة وبيانات التحقق الخاصة بها نهائياً من الخزينة دون التأثير على الشحنة المرتبطة."
          onClose={() => setDeletingDoc(null)}
          onConfirm={async () => {
            if (!deletingDoc) return;
            const actorName = locale === 'ar' ? user.fullNameAr : user.fullNameEn;
            const res = await deleteService.deleteDocument(deletingDoc, session, actorName);
            setDocuments((prev) => prev.filter((item) => item.id !== deletingDoc.id));
            if (selectedDocId === deletingDoc.id) {
              setSelectedDocId(null);
            }
            showToast({
              title: localize('Document Deleted', 'تم حذف الوثيقة'),
              description: localize(res.summaryEn, res.summaryAr),
              variant: 'success',
            });
          }}
        />
      )}
    </div>
  );
}
