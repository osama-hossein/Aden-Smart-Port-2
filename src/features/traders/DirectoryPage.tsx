import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Anchor,
  Bell,
  Boxes,
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Container as ContainerIcon,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  GitBranch,
  Globe2,
  Package,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Ship,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { getRoleDefinition } from '../../lib/rbac/permissions';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import {
  auditService,
  cargoItemsService,
  clearanceWorkflowsService,
  containersService,
  documentsService,
  manifestsService,
  organizationsService,
  portCallsService,
  shipmentsService,
  vesselsService,
  voyagesService,
} from '../../services';
import {
  UserRole,
  type CargoItem,
  type ClearanceWorkflow,
  type Container,
  type DocumentRecord,
  type DocumentType,
  type Manifest,
  type Organization,
  type OrganizationStatus,
  type OrganizationType,
  type PortCall,
  type Shipment,
  type Vessel,
  type Voyage,
} from '../../types/database';
import { formatCurrencyUsd, getShipmentStatusMeta } from '../cargo/cargoFormatters';
import {
  buildTradeRelationshipTree,
  computeTraderPortalSummary,
  DIRECTORY_CATEGORY_TYPES,
  validateOrganizationInput,
  type DirectoryCategoryPreset,
  type TradeTreeVesselNode,
} from './directoryLogic';
import { validateDocumentUpload } from '../documents/documentsLogic';

interface DirectoryPageProps {
  preset: DirectoryCategoryPreset;
}

function getOrgTypeLabel(type: OrganizationType, localize: (en: string, ar: string) => string): string {
  switch (type) {
    case 'importer':
      return localize('Importer', 'مستورد');
    case 'exporter':
      return localize('Exporter', 'مصدر');
    case 'carrier':
      return localize('Shipping Line', 'خط ملاحي');
    case 'terminal_operator':
      return localize('Terminal Operator', 'مشغل محطة');
    case 'shipping_agent':
      return localize('Shipping Agent', 'وكيل ملاحي');
    case 'customs_broker':
      return localize('Customs Broker', 'مخلص جمركي');
    case 'freight_forwarder':
      return localize('Freight Forwarder', 'وكيل شحن');
    case 'government_agency':
      return localize('Government Agency', 'جهة حكومية');
  }
}

function getOrgStatusMeta(status: OrganizationStatus, localize: (en: string, ar: string) => string) {
  if (status === 'active') {
    return {
      label: localize('Active KYC', 'نشط ومعتمد'),
      tone: 'text-status-nominal',
      Icon: CheckCircle2,
    };
  }
  if (status === 'pending_verification') {
    return {
      label: localize('Pending Review', 'قيد المراجعة'),
      tone: 'text-status-warning',
      Icon: AlertTriangle,
    };
  }
  return {
    label: localize('Suspended', 'موقوف'),
    tone: 'text-status-critical',
    Icon: ShieldAlert,
  };
}

export function DirectoryPage({ preset }: DirectoryPageProps) {
  const { localize, locale, isRtl } = useLocale();
  const { role, user, can } = useAuth();
  const roleDef = getRoleDefinition(role);

  const isTraderRole = role === UserRole.TRADER_IMPORTER;

  const [searchParams] = useSearchParams();
  const [activeCategory, setActiveCategory] = useState<DirectoryCategoryPreset | 'all'>(preset);
  const [viewMode, setViewMode] = useState<'directory' | 'tree'>('directory');
  const [search, setSearch] = useState(
    () => searchParams.get('search') ?? searchParams.get('q') ?? ''
  );
  const [statusFilter, setStatusFilter] = useState<'all' | OrganizationStatus>('all');
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [treeOrgFilter, setTreeOrgFilter] = useState<string>('all');

  useEffect(() => {
    const param = searchParams.get('search') ?? searchParams.get('q');
    if (param !== null) {
      setSearch(param);
    }
  }, [searchParams]);

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [voyages, setVoyages] = useState<Voyage[]>([]);
  const [portCalls, setPortCalls] = useState<PortCall[]>([]);
  const [manifests, setManifests] = useState<Manifest[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [cargoItems, setCargoItems] = useState<CargoItem[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [clearances, setClearances] = useState<ClearanceWorkflow[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create/Edit Organization modal
  const [isOrgModalOpen, setIsOrgModalOpen] = useState(false);
  const [editingOrg, setEditingOrg] = useState<Organization | null>(null);
  const [regNumber, setRegNumber] = useState('');
  const [taxId, setTaxId] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [orgType, setOrgType] = useState<OrganizationType>('importer');
  const [orgStatus, setOrgStatus] = useState<OrganizationStatus>('active');
  const [countryCode, setCountryCode] = useState('YE');
  const [cityEn, setCityEn] = useState('Aden');
  const [cityAr, setCityAr] = useState('عدن');
  const [addressEn, setAddressEn] = useState('');
  const [addressAr, setAddressAr] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [creditLimitUsd, setCreditLimitUsd] = useState('250000');
  const [orgFormError, setOrgFormError] = useState<string | null>(null);
  const [isSavingOrg, setIsSavingOrg] = useState(false);

  // Trader Portal quick document upload modal
  const [isDocUploadOpen, setIsDocUploadOpen] = useState(false);
  const [docNumber, setDocNumber] = useState('');
  const [docTitleEn, setDocTitleEn] = useState('');
  const [docTitleAr, setDocTitleAr] = useState('');
  const [docType, setDocType] = useState<DocumentType>('commercial_invoice');
  const [docShipmentId, setDocShipmentId] = useState('');
  const [docFileName, setDocFileName] = useState('');
  const [docError, setDocError] = useState<string | null>(null);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);

  useEffect(() => {
    setActiveCategory(preset);
    setSelectedOrgId(null);
  }, [preset]);

  const session: RlsSessionContext = useMemo(
    () => ({
      role,
      userId: user.uid,
      organizationId: user.organizationId,
    }),
    [role, user.uid, user.organizationId]
  );

  const canCreateOrg =
    roleDef.isInternalStaff &&
    (role === UserRole.SUPER_ADMIN ||
      role === UserRole.PORT_ADMIN ||
      role === UserRole.DOCUMENTATION_OFFICER) &&
    can('traders', 'create');

  const canUpdateOrg =
    roleDef.isInternalStaff &&
    (role === UserRole.SUPER_ADMIN ||
      role === UserRole.PORT_ADMIN ||
      role === UserRole.DOCUMENTATION_OFFICER ||
      role === UserRole.FINANCE_OFFICER);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [orgRes, shpRes, crgRes, cntRes, docRes, clrRes, vslRes, voyRes, pcRes, mnfRes] =
        await Promise.all([
          organizationsService.list({ session, pageSize: 100 }),
          shipmentsService.list({ session, pageSize: 200 }),
          cargoItemsService.list({ session, pageSize: 200 }),
          containersService.list({ session, pageSize: 200 }),
          documentsService.list({ session, pageSize: 200 }),
          clearanceWorkflowsService.list({ session, pageSize: 100 }),
          vesselsService.list({ session, pageSize: 100 }),
          voyagesService.list({ session, pageSize: 100 }),
          portCallsService.list({ session, pageSize: 100 }),
          roleDef.isInternalStaff
            ? manifestsService.list({ session, pageSize: 100 })
            : Promise.resolve({ items: [] as Manifest[] }),
        ]);

      setOrganizations(orgRes.items);
      setShipments(shpRes.items);
      setCargoItems(crgRes.items);
      setContainers(cntRes.items);
      setDocuments(docRes.items);
      setClearances(clrRes.items);
      setVessels(vslRes.items);
      setVoyages(voyRes.items);
      setPortCalls(pcRes.items);
      setManifests(mnfRes.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load directory data.', 'تعذر تحميل بيانات الدليل التجاري.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [session, roleDef.isInternalStaff, localize]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Isolated Trader Portal summary
  const traderSummary = useMemo(() => {
    if (!isTraderRole || !user.organizationId) return null;
    return computeTraderPortalSummary(user.organizationId, {
      organizations,
      shipments,
      documents,
      clearanceWorkflows: clearances,
      containers,
    });
  }, [isTraderRole, user.organizationId, organizations, shipments, documents, clearances, containers]);

  const filteredOrgs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return organizations.filter((org) => {
      if (activeCategory !== 'all') {
        const allowed = DIRECTORY_CATEGORY_TYPES[activeCategory];
        if (!allowed.includes(org.type)) return false;
      }
      if (statusFilter !== 'all' && org.status !== statusFilter) return false;
      if (q) {
        const hay = [
          org.registrationNumber,
          org.nameEn,
          org.nameAr,
          org.cityEn,
          org.cityAr,
          org.primaryContactName,
          org.primaryContactEmail,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [organizations, activeCategory, statusFilter, search]);

  const selectedOrg = useMemo(
    () => organizations.find((o) => o.id === selectedOrgId) ?? null,
    [organizations, selectedOrgId]
  );

  const networkTree = useMemo(
    () =>
      buildTradeRelationshipTree(
        {
          vessels,
          voyages,
          portCalls,
          manifests,
          shipments,
          cargoItems,
          containers,
        },
        {
          organizationId: treeOrgFilter === 'all' ? undefined : treeOrgFilter,
        }
      ),
    [vessels, voyages, portCalls, manifests, shipments, cargoItems, containers, treeOrgFilter]
  );

  const selectedOrgTree = useMemo(() => {
    if (!selectedOrg) return [];
    return buildTradeRelationshipTree(
      {
        vessels,
        voyages,
        portCalls,
        manifests,
        shipments,
        cargoItems,
        containers,
      },
      { organizationId: selectedOrg.id }
    );
  }, [selectedOrg, vessels, voyages, portCalls, manifests, shipments, cargoItems, containers]);

  const openCreateModal = () => {
    setEditingOrg(null);
    const defaultType: OrganizationType =
      activeCategory === 'shipping_companies'
        ? 'carrier'
        : activeCategory === 'agents'
          ? 'shipping_agent'
          : 'importer';
    setRegNumber(`ADN-CR-${Math.floor(40000 + Math.random() * 50000)}`);
    setTaxId('');
    setNameEn('');
    setNameAr('');
    setOrgType(defaultType);
    setOrgStatus('active');
    setCountryCode('YE');
    setCityEn('Aden');
    setCityAr('عدن');
    setAddressEn('');
    setAddressAr('');
    setContactName('');
    setContactEmail('');
    setContactPhone('+967 2 24');
    setCreditLimitUsd('250000');
    setOrgFormError(null);
    setIsOrgModalOpen(true);
  };

  const openEditModal = (org: Organization) => {
    setEditingOrg(org);
    setRegNumber(org.registrationNumber);
    setTaxId(org.taxId ?? '');
    setNameEn(org.nameEn);
    setNameAr(org.nameAr);
    setOrgType(org.type);
    setOrgStatus(org.status);
    setCountryCode(org.countryCode);
    setCityEn(org.cityEn);
    setCityAr(org.cityAr);
    setAddressEn(org.addressEn);
    setAddressAr(org.addressAr);
    setContactName(org.primaryContactName);
    setContactEmail(org.primaryContactEmail);
    setContactPhone(org.primaryContactPhone);
    setCreditLimitUsd(String(org.creditLimitUsd ?? 0));
    setOrgFormError(null);
    setIsOrgModalOpen(true);
  };

  const handleSaveOrg = async (e: FormEvent) => {
    e.preventDefault();
    setOrgFormError(null);
    const creditNum = Number(creditLimitUsd || '0');
    const validation = validateOrganizationInput(
      {
        registrationNumber: regNumber,
        nameEn,
        nameAr,
        countryCode,
        primaryContactName: contactName,
        primaryContactEmail: contactEmail,
        creditLimitUsd: creditNum,
      },
      organizations,
      editingOrg?.id
    );

    if (!validation.valid) {
      setOrgFormError(
        validation.errors.map((err) => (locale === 'ar' ? err.ar : err.en)).join(' ')
      );
      return;
    }

    setIsSavingOrg(true);
    try {
      const now = new Date().toISOString();
      if (editingOrg) {
        await organizationsService.update(
          editingOrg.id,
          {
            registrationNumber: regNumber.trim().toUpperCase(),
            taxId: taxId.trim() || undefined,
            nameEn: nameEn.trim(),
            nameAr: nameAr.trim(),
            type: orgType,
            status: orgStatus,
            countryCode: countryCode.trim().toUpperCase(),
            cityEn: cityEn.trim(),
            cityAr: cityAr.trim(),
            addressEn: addressEn.trim(),
            addressAr: addressAr.trim(),
            primaryContactName: contactName.trim(),
            primaryContactEmail: contactEmail.trim(),
            primaryContactPhone: contactPhone.trim(),
            creditLimitUsd: creditNum,
          },
          session
        );
        await auditService.logActivity(
          {
            actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
            action: 'update',
            entityType: 'organization',
            entityId: editingOrg.id,
            entityReference: regNumber.trim().toUpperCase(),
            summaryEn: `Updated directory profile for ${nameEn.trim()} (${regNumber.trim().toUpperCase()}).`,
            summaryAr: `تحديث بيانات المؤسسة ${nameAr.trim()} (${regNumber.trim().toUpperCase()}).`,
          },
          session
        );
      } else {
        const newId = `org-${Date.now().toString(36)}`;
        await organizationsService.create(
          {
            id: newId,
            registrationNumber: regNumber.trim().toUpperCase(),
            taxId: taxId.trim() || undefined,
            nameEn: nameEn.trim(),
            nameAr: nameAr.trim(),
            type: orgType,
            status: orgStatus,
            countryCode: countryCode.trim().toUpperCase(),
            cityEn: cityEn.trim(),
            cityAr: cityAr.trim(),
            addressEn: addressEn.trim() || 'Aden Maritime Zone',
            addressAr: addressAr.trim() || 'المنطقة البحرية عدن',
            primaryContactName: contactName.trim(),
            primaryContactEmail: contactEmail.trim(),
            primaryContactPhone: contactPhone.trim() || '+967 2 200 000',
            creditLimitUsd: creditNum,
            outstandingBalanceUsd: 0,
            activeShipmentsCount: 0,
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
            actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
            action: 'create',
            entityType: 'organization',
            entityId: newId,
            entityReference: regNumber.trim().toUpperCase(),
            summaryEn: `Registered new partner ${nameEn.trim()} (${orgType}).`,
            summaryAr: `تسجيل شريك تجاري جديد ${nameAr.trim()}.`,
          },
          session
        );
      }
      setIsOrgModalOpen(false);
      await loadData();
    } catch (err) {
      setOrgFormError(
        err instanceof Error ? err.message : localize('Failed to save organization.', 'فشل حفظ بيانات المؤسسة.')
      );
    } finally {
      setIsSavingOrg(false);
    }
  };

  const openTraderDocUpload = () => {
    const firstShp = shipments[0];
    setDocNumber(`DOC-TRD-${Math.floor(10000 + Math.random() * 89999)}`);
    setDocTitleEn('');
    setDocTitleAr('');
    setDocType('commercial_invoice');
    setDocShipmentId(firstShp?.id ?? '');
    setDocFileName('shipment-document.pdf');
    setDocError(null);
    setIsDocUploadOpen(true);
  };

  const handleTraderDocUpload = async (e: FormEvent) => {
    e.preventDefault();
    setDocError(null);
    if (!user.organizationId) return;
    const linkedShipment = shipments.find((s) => s.id === docShipmentId);
    const validation = validateDocumentUpload(
      {
        documentNumber: docNumber,
        titleEn: docTitleEn,
        titleAr: docTitleAr,
        type: docType,
        entityType: 'shipment',
        entityId: docShipmentId,
        organizationId: user.organizationId,
        fileName: docFileName,
        fileSizeBytes: 342000,
      },
      documents
    );
    if (!validation.valid) {
      setDocError(
        validation.errors.map((err) => (locale === 'ar' ? err.ar : err.en)).join(' ')
      );
      return;
    }

    setIsUploadingDoc(true);
    try {
      const now = new Date().toISOString();
      const id = `doc-${Date.now().toString(36)}`;
      await documentsService.create(
        {
          id,
          documentNumber: docNumber.trim().toUpperCase(),
          titleEn: docTitleEn.trim(),
          titleAr: docTitleAr.trim(),
          type: docType,
          status: 'uploaded',
          entityType: 'shipment',
          entityId: docShipmentId,
          entityReference: linkedShipment?.billOfLadingNumber ?? docShipmentId,
          organizationId: user.organizationId,
          fileName: docFileName.trim(),
          mimeType: 'application/pdf',
          fileSizeBytes: 342000,
          version: 1,
          uploadedByUserId: user.uid,
          uploadedByName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
          createdAt: now,
          updatedAt: now,
          createdBy: user.uid,
          updatedBy: user.uid,
          isSimulated: true,
        },
        session
      );
      setIsDocUploadOpen(false);
      await loadData();
    } catch (err) {
      setDocError(
        err instanceof Error ? err.message : localize('Document upload failed.', 'تعذر رفع المستند.')
      );
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const pageMeta = {
    traders: {
      titleEn: 'Traders, Importers & Final Buyers',
      titleAr: 'التجار والمستوردون والمشترون النهائيون',
      descEn: 'KYC status, credit exposure, active consignments, and supply-chain ownership across Aden.',
      descAr: 'بيانات التحقق والائتمان والشحنات النشطة وسلاسل الملكية التجارية عبر ميناء عدن.',
    },
    shipping_companies: {
      titleEn: 'Shipping Lines & Ocean Carriers',
      titleAr: 'شركات الملاحة والخطوط البحرية',
      descEn: 'Global and regional ocean carriers operating scheduled services to Aden terminals.',
      descAr: 'الخطوط الملاحية العالمية والإقليمية العاملة في محطات ميناء عدن.',
    },
    agents: {
      titleEn: 'Shipping Agents, Brokers & Forwarders',
      titleAr: 'الوكلاء الملاحيون والمخلصون الجمركيون',
      descEn: 'Licensed port agencies, customs brokerage desks, and freight forwarders.',
      descAr: 'الوكالات الملاحية المرخصة ومكاتب التخليص الجمركي ووكلاء الشحن.',
    },
  }[preset];

  // =========================================================================
  // Isolated Trader Portal View (TRADER_IMPORTER)
  // =========================================================================
  if (isTraderRole) {
    return (
      <div className="space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              {localize('Isolated Trader Self-Service Portal', 'بوابة التاجر المستقل للخدمة الذاتية')}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
              {traderSummary?.organization
                ? localize(traderSummary.organization.nameEn, traderSummary.organization.nameAr)
                : localize(user.departmentEn, user.departmentAr)}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              {localize(
                'Row-level isolation active: displaying only shipments, documents, and notifications belonging to your organization.',
                'عزل الصفوف مفعل: يتم عرض الشحنات والوثائق والإشعارات الخاصة بمؤسستكم فقط.'
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openTraderDocUpload}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {localize('Submit Shipment Document', 'رفع مستند شحنة')}
            </button>
          </div>
        </header>

        {error && (
          <div className="rounded-xl border border-status-critical/40 bg-status-critical/10 px-4 py-3 text-xs text-status-critical">
            {error}
          </div>
        )}

        {/* Trader KPI Strip */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">
              {localize('Own Active Shipments', 'الشحنات النشطة للمؤسسة')}
            </p>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground" dir="ltr">
              {traderSummary?.activeShipmentsCount ?? 0}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {localize('Total registered:', 'الإجمالي المسجل:')}{' '}
              <span className="font-mono tabular-nums" dir="ltr">
                {traderSummary?.shipments.length ?? 0}
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">
              {localize('Verified / Pending Documents', 'الوثائق المعتمدة / قيد المراجعة')}
            </p>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground" dir="ltr">
              {traderSummary?.verifiedDocsCount ?? 0} / {traderSummary?.pendingDocsCount ?? 0}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {localize('Scoped to your organization', 'مقتصرة على مؤسستكم')}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">
              {localize('Pending Port & Duty Payables', 'الرسوم المستحقة للسداد')}
            </p>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-primary" dir="ltr">
              {formatCurrencyUsd(traderSummary?.totalPayableUsd ?? 0)}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {localize('Clearance settlement balance', 'رصيد رسوم التخليص')}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">
              {localize('Declared Consignment Value', 'إجمالي قيمة البضائع المصرحة')}
            </p>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground" dir="ltr">
              {formatCurrencyUsd(traderSummary?.totalDeclaredValueUsd ?? 0)}
            </p>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
              {traderSummary?.organization?.registrationNumber ?? 'KYC-ACTIVE'}
            </p>
          </div>
        </section>

        {/* Notifications + Shipments */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-border bg-card p-5 lg:col-span-1">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Bell className="h-4 w-4 text-primary" aria-hidden="true" />
                {localize('Trader Alerts & Notices', 'تنبيهات وإشعارات التاجر')}
              </h2>
              <span className="font-mono text-xs tabular-nums text-muted-foreground" dir="ltr">
                {traderSummary?.notifications.length ?? 0}
              </span>
            </div>
            <div className="mt-3 space-y-2.5">
              {(traderSummary?.notifications ?? []).length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  {localize('No pending clearance or document alerts.', 'لا توجد تنبيهات معلقة حالياً.')}
                </p>
              ) : (
                traderSummary!.notifications.map((ntf) => (
                  <div
                    key={ntf.id}
                    className="rounded-lg border border-border bg-background/60 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          'font-semibold',
                          ntf.severity === 'critical'
                            ? 'text-status-critical'
                            : ntf.severity === 'warning'
                              ? 'text-status-warning'
                              : 'text-status-info'
                        )}
                      >
                        {localize(ntf.titleEn, ntf.titleAr)}
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                        {ntf.reference}
                      </span>
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      {localize(ntf.detailEn, ntf.detailAr)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Package className="h-4 w-4 text-primary" aria-hidden="true" />
                {localize('Your Shipments & Clearance', 'شحنات المؤسسة وحالة التخليص')}
              </h2>
              <Link to="/shipments" className="text-xs font-medium text-primary hover:underline">
                {localize('Open Shipments View', 'عرض كل الشحنات')}
              </Link>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="py-2.5 pe-3 text-start">{localize('B/L & Ref', 'البوليصة والمرجع')}</th>
                    <th className="py-2.5 pe-3 text-start">{localize('Final Buyer', 'المشتري النهائي')}</th>
                    <th className="py-2.5 pe-3 text-end">{localize('Weight (MT)', 'الوزن')}</th>
                    <th className="py-2.5 pe-3 text-start">{localize('Status', 'الحالة')}</th>
                    <th className="py-2.5 text-end">{localize('Track', 'تتبع')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {(traderSummary?.shipments ?? []).map((shp) => {
                    const statusMeta = getShipmentStatusMeta(shp.status, localize);
                    return (
                      <tr key={shp.id} className="hover:bg-secondary/40">
                        <td className="py-2.5 pe-3">
                          <div className="font-mono font-medium text-foreground" dir="ltr">
                            {shp.billOfLadingNumber}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                            {shp.shipmentRef ?? shp.id}
                          </div>
                        </td>
                        <td className="py-2.5 pe-3 text-foreground">
                          {localize(
                            shp.finalBuyerNameEn ?? shp.consigneeNameEn,
                            shp.finalBuyerNameAr ?? shp.consigneeNameAr
                          )}
                        </td>
                        <td className="py-2.5 pe-3 text-end font-mono tabular-nums text-foreground" dir="ltr">
                          {shp.grossWeightMt.toLocaleString('en-US')} MT
                        </td>
                        <td className="py-2.5 pe-3">
                          <span className={cn('font-medium', statusMeta.colorClass)}>
                            {statusMeta.label}
                          </span>
                        </td>
                        <td className="py-2.5 text-end">
                          <Link
                            to={`/tracking?q=${encodeURIComponent(shp.billOfLadingNumber)}`}
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            {localize('Track', 'تتبع')}
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Trader Documents */}
        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
              {localize('Your Submitted Documents', 'وثائق المؤسسة المرفوعة')}
            </h2>
            <Link to="/documents" className="text-xs font-medium text-primary hover:underline">
              {localize('Manage All Documents', 'إدارة جميع الوثائق')}
            </Link>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="py-2.5 pe-3 text-start">{localize('Doc #', 'رقم المستند')}</th>
                  <th className="py-2.5 pe-3 text-start">{localize('Title', 'العنوان')}</th>
                  <th className="py-2.5 pe-3 text-start">{localize('B/L Link', 'البوليصة')}</th>
                  <th className="py-2.5 pe-3 text-start">{localize('File', 'الملف')}</th>
                  <th className="py-2.5 text-start">{localize('Verification', 'الاعتماد')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {(traderSummary?.documents ?? []).map((doc) => (
                  <tr key={doc.id} className="hover:bg-secondary/40">
                    <td className="py-2.5 pe-3 font-mono text-foreground" dir="ltr">
                      {doc.documentNumber}
                    </td>
                    <td className="py-2.5 pe-3 font-medium text-foreground">
                      {localize(doc.titleEn, doc.titleAr)}
                    </td>
                    <td className="py-2.5 pe-3 font-mono text-muted-foreground" dir="ltr">
                      {doc.entityReference}
                    </td>
                    <td className="py-2.5 pe-3 font-mono text-muted-foreground" dir="ltr">
                      {doc.fileName}
                    </td>
                    <td className="py-2.5">
                      <span
                        className={cn(
                          'font-medium',
                          doc.status === 'verified'
                            ? 'text-status-nominal'
                            : doc.status === 'rejected'
                              ? 'text-status-critical'
                              : 'text-status-warning'
                        )}
                      >
                        {doc.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Trader Document Upload Modal */}
        {isDocUploadOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div
              role="dialog"
              aria-modal="true"
              className="w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-border pb-3">
                <h3 className="text-sm font-semibold text-foreground">
                  {localize('Upload Commercial / Clearance Document', 'رفع مستند تجاري أو جمركي')}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsDocUploadOpen(false)}
                  className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form onSubmit={handleTraderDocUpload} className="mt-4 space-y-3 text-xs">
                {docError && (
                  <div className="rounded-lg border border-status-critical/40 bg-status-critical/10 px-3 py-2 text-status-critical">
                    {docError}
                  </div>
                )}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-medium text-muted-foreground">
                      {localize('Document Number', 'رقم المستند')}
                    </label>
                    <input
                      value={docNumber}
                      onChange={(e) => setDocNumber(e.target.value)}
                      dir="ltr"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-foreground"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-muted-foreground">
                      {localize('Document Type', 'نوع المستند')}
                    </label>
                    <select
                      value={docType}
                      onChange={(e) => setDocType(e.target.value as DocumentType)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                    >
                      <option value="commercial_invoice">{localize('Commercial Invoice', 'فاتورة تجارية')}</option>
                      <option value="packing_list">{localize('Packing List', 'قائمة تعبئة')}</option>
                      <option value="certificate_of_origin">{localize('Certificate of Origin', 'شهادة منشأ')}</option>
                      <option value="bill_of_lading">{localize('Bill of Lading', 'بوليصة شحن')}</option>
                      <option value="customs_declaration">{localize('Customs Declaration', 'بيان جمركي')}</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Linked Shipment (B/L)', 'الشحنة المرتبطة')}
                  </label>
                  <select
                    value={docShipmentId}
                    onChange={(e) => setDocShipmentId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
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
                      {localize('Title (English)', 'العنوان (إنجليزي)')}
                    </label>
                    <input
                      value={docTitleEn}
                      onChange={(e) => setDocTitleEn(e.target.value)}
                      placeholder="Signed Commercial Invoice"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-muted-foreground">
                      {localize('Title (Arabic)', 'العنوان (عربي)')}
                    </label>
                    <input
                      value={docTitleAr}
                      onChange={(e) => setDocTitleAr(e.target.value)}
                      placeholder="فاتورة تجارية معتمدة"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Attachment Filename (Simulated PDF)', 'اسم الملف المرفق')}
                  </label>
                  <input
                    value={docFileName}
                    onChange={(e) => setDocFileName(e.target.value)}
                    dir="ltr"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-foreground"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsDocUploadOpen(false)}
                    className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium text-foreground hover:bg-secondary"
                  >
                    {localize('Cancel', 'إلغاء')}
                  </button>
                  <button
                    type="submit"
                    disabled={isUploadingDoc}
                    className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                  >
                    {isUploadingDoc ? localize('Uploading...', 'جاري الرفع...') : localize('Submit Document', 'إرسال المستند')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // Internal Port Staff Directory + Trade Relationship Tree View
  // =========================================================================
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            {localize('Aden Port Partner Registry', 'سجل الشركاء التجاريين والخطوط الملاحية')}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {localize(pageMeta.titleEn, pageMeta.titleAr)}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {localize(pageMeta.descEn, pageMeta.descAr)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-card p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('directory')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors',
                viewMode === 'directory'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
              {localize('Directory Table', 'جدول الدليل')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors',
                viewMode === 'tree'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
              {localize('Trade Relationship Tree', 'شجرة العلاقات التجارية')}
            </button>
          </div>

          {canCreateOrg && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {localize('Register Partner', 'تسجيل شريك جديد')}
            </button>
          )}
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-status-critical/40 bg-status-critical/10 px-4 py-3 text-xs text-status-critical">
          {error}
        </div>
      )}

      {viewMode === 'directory' ? (
        <>
          {/* Category Segment + Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-card p-1 text-xs">
              {(
                [
                  { key: 'traders', en: 'Traders & Importers', ar: 'التجار والمستوردون', Icon: Briefcase },
                  { key: 'shipping_companies', en: 'Shipping Lines', ar: 'شركات الملاحة', Icon: Globe2 },
                  { key: 'agents', en: 'Agents & Brokers', ar: 'الوكلاء والمخلصون', Icon: UserCheck },
                  { key: 'all', en: 'All Partners', ar: 'جميع الشركاء', Icon: Building2 },
                ] as const
              ).map(({ key, en, ar, Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveCategory(key)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors',
                    activeCategory === key
                      ? 'bg-secondary text-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {localize(en, ar)}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={localize('Search name, CR #, contact...', 'بحث بالاسم أو السجل التجاري...')}
                  className="w-64 rounded-lg border border-border bg-card py-2 pe-3 ps-8 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | OrganizationStatus)}
                className="rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground"
              >
                <option value="all">{localize('All Statuses', 'كل الحالات')}</option>
                <option value="active">{localize('Active KYC', 'نشط')}</option>
                <option value="pending_verification">{localize('Pending Verification', 'قيد المراجعة')}</option>
                <option value="suspended">{localize('Suspended', 'موقوف')}</option>
              </select>
            </div>
          </div>

          {/* Organizations Table */}
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-border bg-secondary/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-4 py-3 text-start">{localize('Organization', 'المؤسسة')}</th>
                    <th className="px-4 py-3 text-start">{localize('CR / Reg #', 'رقم السجل')}</th>
                    <th className="px-4 py-3 text-start">{localize('Category', 'التصنيف')}</th>
                    <th className="px-4 py-3 text-start">{localize('Location', 'المقر')}</th>
                    <th className="px-4 py-3 text-start">{localize('Primary Contact', 'جهة الاتصال')}</th>
                    <th className="px-4 py-3 text-end">{localize('Shipments', 'الشحنات')}</th>
                    <th className="px-4 py-3 text-end">{localize('Balance Due', 'الرصيد')}</th>
                    <th className="px-4 py-3 text-start">{localize('Status', 'الحالة')}</th>
                    <th className="px-4 py-3 text-end">{localize('Actions', 'إجراءات')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {isLoading ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-muted-foreground">
                        {localize('Loading directory records...', 'جاري تحميل السجلات...')}
                      </td>
                    </tr>
                  ) : filteredOrgs.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-muted-foreground">
                        {localize('No partners match your active filters.', 'لا توجد مؤسسات مطابقة للبحث.')}
                      </td>
                    </tr>
                  ) : (
                    filteredOrgs.map((org) => {
                      const statusMeta = getOrgStatusMeta(org.status, localize);
                      const StatusIcon = statusMeta.Icon;
                      return (
                        <tr
                          key={org.id}
                          onClick={() => setSelectedOrgId(org.id)}
                          className="cursor-pointer transition-colors hover:bg-secondary/40"
                        >
                          <td className="px-4 py-3">
                            <div className="font-semibold text-foreground">
                              {localize(org.nameEn, org.nameAr)}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {localize(org.addressEn, org.addressAr)}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-foreground" dir="ltr">
                            {org.registrationNumber}
                          </td>
                          <td className="px-4 py-3 text-foreground">
                            {getOrgTypeLabel(org.type, localize)}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            <span>{localize(org.cityEn, org.cityAr)}</span>
                            <span className="mx-1.5">·</span>
                            <span className="font-mono" dir="ltr">{org.countryCode}</span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-foreground">{org.primaryContactName}</div>
                            <div className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                              {org.primaryContactEmail}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-end font-mono tabular-nums text-foreground" dir="ltr">
                            {org.activeShipmentsCount}
                          </td>
                          <td className="px-4 py-3 text-end font-mono tabular-nums text-foreground" dir="ltr">
                            {org.outstandingBalanceUsd !== undefined
                              ? formatCurrencyUsd(org.outstandingBalanceUsd)
                              : '—'}
                          </td>
                          <td className="px-4 py-3">
                            <span className={cn('inline-flex items-center gap-1.5 font-medium', statusMeta.tone)}>
                              <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                              {statusMeta.label}
                            </span>
                          </td>
                          <td
                            className="px-4 py-3 text-end"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedOrgId(org.id)}
                                className="rounded border border-border px-2 py-1 text-[11px] font-medium text-foreground hover:bg-secondary"
                              >
                                {localize('Tree', 'الشجرة')}
                              </button>
                              {canUpdateOrg && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(org)}
                                  aria-label={localize('Edit partner', 'تعديل')}
                                  className="rounded border border-border p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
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
        </>
      ) : (
        /* Interactive 6-Level Trade Relationship Tree View */
        <section className="space-y-4 rounded-xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <GitBranch className="h-4 w-4 text-primary" aria-hidden="true" />
                {localize(
                  'Trade Relationship Tree: Vessel → Voyage → Manifest → Shipment → Importer → Cargo',
                  'شجرة العلاقات التجارية: السفينة ← الرحلة ← المنافيست ← الشحنة ← المستورد ← البضاعة'
                )}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {localize(
                  'Click any level to trace end-to-end maritime chain of custody across Aden terminals.',
                  'انقر على أي مستوى لتتبع سلسلة التوريد البحرية عبر محطات ميناء عدن.'
                )}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-muted-foreground">
                {localize('Scope Partner:', 'تصفية الشريك:')}
              </label>
              <select
                value={treeOrgFilter}
                onChange={(e) => setTreeOrgFilter(e.target.value)}
                className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground"
              >
                <option value="all">{localize('All Active Trade Flows', 'جميع التدفقات النشطة')}</option>
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {localize(org.nameEn, org.nameAr)} ({getOrgTypeLabel(org.type, localize)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <TradeRelationshipTreeView
            nodes={networkTree}
            localize={localize}
            locale={locale}
            isRtl={isRtl}
          />
        </section>
      )}

      {/* Organization Detail Slide-Over Drawer with Scoped Trade Tree */}
      {selectedOrg && (
        <div className="fixed inset-0 z-50">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={() => setSelectedOrgId(null)}
          />
          <aside className="fixed inset-y-0 end-0 z-50 flex w-full max-w-2xl flex-col border-s border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div>
                <p className="font-mono text-[11px] text-primary" dir="ltr">
                  {selectedOrg.registrationNumber}
                </p>
                <h2 className="text-base font-bold text-foreground">
                  {localize(selectedOrg.nameEn, selectedOrg.nameAr)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrgId(null)}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-background/60 p-4 sm:grid-cols-3">
                <div>
                  <span className="text-muted-foreground">{localize('Type', 'النوع')}</span>
                  <p className="mt-0.5 font-semibold text-foreground">
                    {getOrgTypeLabel(selectedOrg.type, localize)}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">{localize('Contact', 'جهة الاتصال')}</span>
                  <p className="mt-0.5 font-semibold text-foreground">{selectedOrg.primaryContactName}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">{localize('Phone', 'الهاتف')}</span>
                  <p className="mt-0.5 font-mono text-foreground" dir="ltr">
                    {selectedOrg.primaryContactPhone}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">{localize('Credit Limit', 'حد الائتمان')}</span>
                  <p className="mt-0.5 font-mono tabular-nums text-foreground" dir="ltr">
                    {selectedOrg.creditLimitUsd !== undefined
                      ? formatCurrencyUsd(selectedOrg.creditLimitUsd)
                      : '—'}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">{localize('Balance Due', 'الرصيد المستحق')}</span>
                  <p className="mt-0.5 font-mono tabular-nums text-primary" dir="ltr">
                    {selectedOrg.outstandingBalanceUsd !== undefined
                      ? formatCurrencyUsd(selectedOrg.outstandingBalanceUsd)
                      : '—'}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">{localize('Tax ID', 'الرقم الضريبي')}</span>
                  <p className="mt-0.5 font-mono text-foreground" dir="ltr">
                    {selectedOrg.taxId ?? '—'}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                  <GitBranch className="h-4 w-4 text-primary" aria-hidden="true" />
                  {localize('Scoped Supply-Chain Hierarchy', 'الهيكل التتابعي المرتبط بالشريك')}
                </h3>
                <TradeRelationshipTreeView
                  nodes={selectedOrgTree}
                  localize={localize}
                  locale={locale}
                  isRtl={isRtl}
                />
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Create / Edit Organization Modal */}
      {isOrgModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-sm font-semibold text-foreground">
                {editingOrg
                  ? localize('Edit Organization Profile', 'تعديل بيانات الشريك التجاري')
                  : localize('Register New Directory Partner', 'تسجيل شريك تجاري جديد')}
              </h3>
              <button
                type="button"
                onClick={() => setIsOrgModalOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveOrg} className="mt-4 space-y-3 text-xs">
              {orgFormError && (
                <div className="rounded-lg border border-status-critical/40 bg-status-critical/10 px-3 py-2 text-status-critical">
                  {orgFormError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('CR / Reg #', 'رقم السجل التجاري')}
                  </label>
                  <input
                    value={regNumber}
                    onChange={(e) => setRegNumber(e.target.value)}
                    dir="ltr"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Partner Type', 'نوع الشريك')}
                  </label>
                  <select
                    value={orgType}
                    onChange={(e) => setOrgType(e.target.value as OrganizationType)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                  >
                    <option value="importer">{localize('Importer', 'مستورد')}</option>
                    <option value="exporter">{localize('Exporter', 'مصدر')}</option>
                    <option value="carrier">{localize('Shipping Line', 'خط ملاحي')}</option>
                    <option value="shipping_agent">{localize('Shipping Agent', 'وكيل ملاحي')}</option>
                    <option value="customs_broker">{localize('Customs Broker', 'مخلص جمركي')}</option>
                    <option value="freight_forwarder">{localize('Freight Forwarder', 'وكيل شحن')}</option>
                    <option value="terminal_operator">{localize('Terminal Operator', 'مشغل محطة')}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('KYC Status', 'حالة الاعتماد')}
                  </label>
                  <select
                    value={orgStatus}
                    onChange={(e) => setOrgStatus(e.target.value as OrganizationStatus)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                  >
                    <option value="active">{localize('Active', 'نشط')}</option>
                    <option value="pending_verification">{localize('Pending', 'قيد المراجعة')}</option>
                    <option value="suspended">{localize('Suspended', 'موقوف')}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Name (English)', 'الاسم بالإنجليزية')}
                  </label>
                  <input
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Name (Arabic)', 'الاسم بالعربية')}
                  </label>
                  <input
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Country Code', 'رمز الدولة')}
                  </label>
                  <input
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
                    maxLength={3}
                    dir="ltr"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('City (EN)', 'المدينة (EN)')}
                  </label>
                  <input
                    value={cityEn}
                    onChange={(e) => setCityEn(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('City (AR)', 'المدينة (AR)')}
                  </label>
                  <input
                    value={cityAr}
                    onChange={(e) => setCityAr(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Primary Contact', 'اسم المسؤول')}
                  </label>
                  <input
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Email', 'البريد الإلكتروني')}
                  </label>
                  <input
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    dir="ltr"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Credit Limit (USD)', 'حد الائتمان ($)')}
                  </label>
                  <input
                    type="number"
                    value={creditLimitUsd}
                    onChange={(e) => setCreditLimitUsd(e.target.value)}
                    dir="ltr"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-foreground"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setIsOrgModalOpen(false)}
                  className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium text-foreground hover:bg-secondary"
                >
                  {localize('Cancel', 'إلغاء')}
                </button>
                <button
                  type="submit"
                  disabled={isSavingOrg}
                  className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                >
                  {isSavingOrg ? localize('Saving...', 'جاري الحفظ...') : localize('Save Organization', 'حفظ المؤسسة')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Interactive 6-Level Trade Relationship Visual Tree Component
// ============================================================================

function TradeRelationshipTreeView({
  nodes,
  localize,
  locale,
  isRtl,
}: {
  nodes: TradeTreeVesselNode[];
  localize: (en: string, ar: string) => string;
  locale: 'en' | 'ar';
  isRtl: boolean;
}) {
  const [collapsedKeys, setCollapsedKeys] = useState<Set<string>>(new Set());

  const toggleKey = (key: string) => {
    setCollapsedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  if (nodes.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border py-10 text-center text-xs text-muted-foreground">
        {localize(
          'No linked shipments or trade flows found for this selection.',
          'لا توجد تدفقات شحن مرتبطة بهذا الخيار.'
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3 text-xs">
      {nodes.map((vNode, vIdx) => {
        const vKey = `v-${vNode.vessel?.id ?? vIdx}`;
        const vOpen = !collapsedKeys.has(vKey);
        return (
          <div key={vKey} className="rounded-xl border border-border bg-background/50 p-3">
            <button
              type="button"
              onClick={() => toggleKey(vKey)}
              className="flex w-full items-center justify-between gap-2 text-start"
            >
              <div className="flex items-center gap-2">
                {vOpen ? (
                  <ChevronDown className="h-4 w-4 text-primary" />
                ) : (
                  <ChevronRight className={cn('h-4 w-4 text-primary', isRtl && 'rotate-180')} />
                )}
                <Ship className="h-4 w-4 text-primary" aria-hidden="true" />
                <span className="font-semibold text-foreground">{vNode.vesselName}</span>
                {vNode.imoNumber && (
                  <span className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                    IMO {vNode.imoNumber}
                  </span>
                )}
              </div>
              <span className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                {vNode.voyages.length} {localize('voyage(s)', 'رحلة')}
              </span>
            </button>

            {vOpen && (
              <div className="mt-2.5 space-y-2 border-s border-border ps-5">
                {vNode.voyages.map((voyNode, voyIdx) => {
                  const voyKey = `${vKey}-voy-${voyNode.voyage?.id ?? voyIdx}`;
                  const voyOpen = !collapsedKeys.has(voyKey);
                  return (
                    <div key={voyKey} className="rounded-lg border border-border/80 bg-card/60 p-2.5">
                      <button
                        type="button"
                        onClick={() => toggleKey(voyKey)}
                        className="flex w-full items-center justify-between gap-2 text-start"
                      >
                        <div className="flex items-center gap-2">
                          {voyOpen ? (
                            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                          ) : (
                            <ChevronRight
                              className={cn('h-3.5 w-3.5 text-muted-foreground', isRtl && 'rotate-180')}
                            />
                          )}
                          <Anchor className="h-3.5 w-3.5 text-status-info" aria-hidden="true" />
                          <span className="font-medium text-foreground" dir="ltr">
                            {localize(voyNode.labelEn, voyNode.labelAr)}
                          </span>
                          {voyNode.portCall && (
                            <span className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                              · {voyNode.portCall.callReference}
                            </span>
                          )}
                        </div>
                      </button>

                      {voyOpen && (
                        <div className="mt-2 space-y-2 border-s border-border ps-4">
                          {voyNode.manifests.map((mnfNode, mIdx) => {
                            const mKey = `${voyKey}-m-${mnfNode.manifest?.id ?? mIdx}`;
                            return (
                              <div key={mKey} className="space-y-2 rounded-lg border border-border/70 bg-background/60 p-2.5">
                                <div className="flex items-center gap-2 font-medium text-foreground">
                                  <FileSpreadsheet className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                                  <span className="font-mono" dir="ltr">
                                    {localize(mnfNode.labelEn, mnfNode.labelAr)}
                                  </span>
                                  {mnfNode.manifest && (
                                    <span className="text-[11px] text-muted-foreground">
                                      · {mnfNode.manifest.direction.toUpperCase()}
                                    </span>
                                  )}
                                </div>

                                <div className="space-y-2 border-s border-border ps-4">
                                  {mnfNode.shipments.map((sNode) => {
                                    const stMeta = getShipmentStatusMeta(sNode.shipment.status, localize);
                                    return (
                                      <div
                                        key={sNode.shipment.id}
                                        className="rounded-lg border border-border/60 bg-card p-2.5"
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <div className="flex items-center gap-2">
                                            <Package className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                                            <span className="font-mono font-semibold text-foreground" dir="ltr">
                                              {sNode.shipment.billOfLadingNumber}
                                            </span>
                                            <span className={cn('text-[11px] font-medium', stMeta.colorClass)}>
                                              · {stMeta.label}
                                            </span>
                                          </div>
                                          <Link
                                            to={`/tracking?q=${encodeURIComponent(sNode.shipment.billOfLadingNumber)}`}
                                            className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                                          >
                                            {localize('Track', 'تتبع')}
                                            <ExternalLink className="h-3 w-3" />
                                          </Link>
                                        </div>

                                        {/* Importer / Consignee / Final Buyer Branch */}
                                        <div className="mt-2 border-s border-border ps-3 text-[11px]">
                                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-foreground">
                                            <Briefcase className="h-3 w-3 text-status-nominal" aria-hidden="true" />
                                            <span className="font-semibold">
                                              {localize('Importer:', 'المستورد:')}{' '}
                                              {localize(sNode.importerNameEn, sNode.importerNameAr)}
                                            </span>
                                            {sNode.finalBuyerNameEn && (
                                              <span className="text-muted-foreground">
                                                → {localize('Final Buyer:', 'المشتري النهائي:')}{' '}
                                                {localize(
                                                  sNode.finalBuyerNameEn,
                                                  sNode.finalBuyerNameAr ?? sNode.finalBuyerNameEn
                                                )}
                                              </span>
                                            )}
                                          </div>

                                          {/* Cargo Items & Containers Leaf */}
                                          <div className="mt-1.5 space-y-1 border-s border-border/70 ps-3 text-muted-foreground">
                                            {sNode.cargoBranch.cargoItems.map((ci) => (
                                              <div key={ci.id} className="flex flex-wrap items-center gap-2">
                                                <Boxes className="h-3 w-3 text-primary" aria-hidden="true" />
                                                <span className="font-mono text-foreground" dir="ltr">
                                                  HS {ci.hsCode}
                                                </span>
                                                <span>{localize(ci.descriptionEn, ci.descriptionAr)}</span>
                                                <span className="font-mono" dir="ltr">
                                                  ({ci.quantity.toLocaleString('en-US')} {ci.unit})
                                                </span>
                                              </div>
                                            ))}
                                            {sNode.cargoBranch.containers.length > 0 && (
                                              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                                <ContainerIcon className="h-3 w-3 text-status-info" aria-hidden="true" />
                                                {sNode.cargoBranch.containers.map((c) => (
                                                  <span
                                                    key={c.id}
                                                    className="font-mono text-foreground"
                                                    dir="ltr"
                                                  >
                                                    {c.containerNumber} ({c.isoType})
                                                  </span>
                                                ))}
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
