import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  ExternalLink,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Ship,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { useToast } from '../../app/providers/ToastProvider';
import { DeleteConfirmModal } from '../../components/common/DeleteConfirmModal';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import { deleteService, organizationsService, vesselsService } from '../../services';
import {
  UserRole,
  type Organization,
  type Vessel,
  type VesselOperationalStatus,
  type VesselType,
} from '../../types/database';
import {
  formatAstShortTime,
  getVesselStatusMeta,
  getVesselTypeLabel,
  VESSEL_STATUS_OPTIONS,
  VESSEL_TYPE_OPTIONS,
} from './maritimeFormatters';
import { VesselFormModal } from './VesselFormModal';

type SortField =
  | 'name'
  | 'imoNumber'
  | 'type'
  | 'lengthOverallMeters'
  | 'maxDraftMeters'
  | 'deadweightTonnage'
  | 'status';

export function VesselsDirectoryPage() {
  const { localize, locale, isRtl } = useLocale();
  const { role, user, can } = useAuth();
  const { showToast } = useToast();

  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | VesselType>('all');
  const [flagFilter, setFlagFilter] = useState<string>('all');
  const [carrierFilter, setCarrierFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | VesselOperationalStatus>('all');

  const [sortBy, setSortBy] = useState<SortField>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [drawerVessel, setDrawerVessel] = useState<Vessel | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingVessel, setEditingVessel] = useState<Vessel | null>(null);
  const [deletingVessel, setDeletingVessel] = useState<Vessel | null>(null);

  const session: RlsSessionContext = useMemo(
    () => ({
      role,
      userId: user.uid,
      organizationId: user.organizationId,
    }),
    [role, user.uid, user.organizationId]
  );

  const canCreate = can('vessels', 'create');
  const canUpdate = can('vessels', 'update');
  const isSuperAdmin = role === UserRole.SUPER_ADMIN;

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const isPublic = role === UserRole.PUBLIC_VISITOR;
      const [vRes, orgRes] = await Promise.all([
        vesselsService.list({ session, pageSize: 100 }),
        isPublic
          ? Promise.resolve({ items: [] as Organization[] })
          : organizationsService.list({ session, pageSize: 100 }),
      ]);
      setVessels(vRes.items);
      setOrganizations(orgRes.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Failed to load vessel registry.', 'تعذر تحميل سجل السفن.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [role, session, localize]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!drawerVessel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerVessel(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerVessel]);

  const distinctFlags = useMemo(() => {
    const map = new Map<string, { code: string; en: string; ar: string }>();
    for (const v of vessels) {
      if (!map.has(v.flagCountryCode)) {
        map.set(v.flagCountryCode, {
          code: v.flagCountryCode,
          en: v.flagCountryEn,
          ar: v.flagCountryAr,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.en.localeCompare(b.en));
  }, [vessels]);

  const distinctCarriers = useMemo(() => {
    return Array.from(new Set(vessels.map((v) => v.carrierName))).sort((a, b) =>
      a.localeCompare(b)
    );
  }, [vessels]);

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = vessels.filter((v) => {
      if (typeFilter !== 'all' && v.type !== typeFilter) return false;
      if (flagFilter !== 'all' && v.flagCountryCode !== flagFilter) return false;
      if (carrierFilter !== 'all' && v.carrierName !== carrierFilter) return false;
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;

      if (q) {
        const hay = `${v.name} ${v.nameAr ?? ''} ${v.imoNumber} ${v.mmsi} ${v.callSign} ${v.carrierName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (
        sortBy === 'lengthOverallMeters' ||
        sortBy === 'maxDraftMeters' ||
        sortBy === 'deadweightTonnage'
      ) {
        cmp = a[sortBy] - b[sortBy];
      } else {
        const av =
          sortBy === 'name' && locale === 'ar'
            ? (a.nameAr ?? a.name)
            : String(a[sortBy] ?? '');
        const bv =
          sortBy === 'name' && locale === 'ar'
            ? (b.nameAr ?? b.name)
            : String(b[sortBy] ?? '');
        cmp = av.localeCompare(bv);
      }
      return sortOrder === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [
    vessels,
    search,
    typeFilter,
    flagFilter,
    carrierFilter,
    statusFilter,
    sortBy,
    sortOrder,
    locale,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredAndSorted.slice(start, start + pageSize);
  }, [filteredAndSorted, safePage, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [search, typeFilter, flagFilter, carrierFilter, statusFilter, pageSize]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    typeFilter !== 'all' ||
    flagFilter !== 'all' ||
    carrierFilter !== 'all' ||
    statusFilter !== 'all';

  const handleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortBy !== field) {
      return <ArrowUpDown className="h-3 w-3 text-muted-foreground/60" aria-hidden="true" />;
    }
    return sortOrder === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-primary" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3 w-3 text-primary" aria-hidden="true" />
    );
  };

  const handleSaved = (savedVessel: Vessel, isEdit: boolean) => {
    setVessels((prev) =>
      isEdit
        ? prev.map((v) => (v.id === savedVessel.id ? savedVessel : v))
        : [savedVessel, ...prev]
    );
    if (drawerVessel?.id === savedVessel.id) {
      setDrawerVessel(savedVessel);
    }
  };

  const handleConfirmDeleteVessel = async () => {
    if (!deletingVessel || !isSuperAdmin) return;
    const actorName = locale === 'ar' ? user.fullNameAr : user.fullNameEn;
    const result = await deleteService.deleteVessel(deletingVessel, session, actorName);
    setVessels((prev) => prev.filter((item) => item.id !== deletingVessel.id));
    if (drawerVessel?.id === deletingVessel.id) {
      setDrawerVessel(null);
    }
    showToast({
      title: localize('Vessel Deleted', 'تم حذف السفينة'),
      description: localize(result.summaryEn, result.summaryAr),
      variant: 'success',
    });
  };

  const resetFilters = () => {
    setSearch('');
    setTypeFilter('all');
    setFlagFilter('all');
    setCarrierFilter('all');
    setStatusFilter('all');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {localize('Vessels Registry', 'سجل السفن البحرية')}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {localize(
              'Active commercial fleet, dimensions, IMO identifiers, and simulated harbor telemetry',
              'الأسطول التجاري النشط والأبعاد وأرقام المنظمة البحرية الدولية وبيانات المحاكاة'
            )}
            {' · '}
            <span className="font-mono tabular-nums text-foreground">
              {filteredAndSorted.length}
            </span>{' '}
            {localize('vessels shown', 'سفينة معروضة')}
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setEditingVessel(null);
              setIsFormOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{localize('Register Vessel', 'تسجيل سفينة')}</span>
          </button>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-lg border border-border bg-card p-3.5">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={localize(
                'Search vessel name, IMO, MMSI...',
                'ابحث باسم السفينة أو رقم IMO أو MMSI...'
              )}
              aria-label={localize('Search vessels', 'البحث عن السفن')}
              className="w-full rounded-md border border-input bg-background py-2 ps-9 pe-3 text-xs text-foreground focus:border-primary focus:outline-none"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | VesselType)}
            aria-label={localize('Filter by vessel type', 'تصفية حسب نوع السفينة')}
            className="rounded-md border border-input bg-background px-2.5 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">{localize('All Vessel Types', 'كل أنواع السفن')}</option>
            {VESSEL_TYPE_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {getVesselTypeLabel(t, localize)}
              </option>
            ))}
          </select>

          <select
            value={flagFilter}
            onChange={(e) => setFlagFilter(e.target.value)}
            aria-label={localize('Filter by flag', 'تصفية حسب دولة العلم')}
            className="rounded-md border border-input bg-background px-2.5 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">{localize('All Flags', 'كل الأعلام')}</option>
            {distinctFlags.map((f) => (
              <option key={f.code} value={f.code}>
                {`${f.code} · ${localize(f.en, f.ar)}`}
              </option>
            ))}
          </select>

          <select
            value={carrierFilter}
            onChange={(e) => setCarrierFilter(e.target.value)}
            aria-label={localize('Filter by shipping line', 'تصفية حسب الخط الملاحي')}
            className="rounded-md border border-input bg-background px-2.5 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">{localize('All Shipping Lines', 'كل الخطوط الملاحية')}</option>
            {distinctCarriers.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | VesselOperationalStatus)
              }
              aria-label={localize('Filter by status', 'تصفية حسب الحالة')}
              className="w-full rounded-md border border-input bg-background px-2.5 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
            >
              <option value="all">{localize('All Statuses', 'كل الحالات')}</option>
              {VESSEL_STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {getVesselStatusMeta(s, localize).label}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                title={localize('Reset filters', 'إعادة تعيين المرشحات')}
                className="shrink-0 rounded-md border border-border bg-background p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-foreground"
        >
          {error}
        </div>
      )}

      {/* Registry Data Table */}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-start text-xs">
            <thead>
              <tr className="whitespace-nowrap border-b border-border bg-muted/40 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 text-start">
                  <button
                    type="button"
                    onClick={() => handleSort('name')}
                    className="inline-flex items-center gap-1.5 hover:text-foreground"
                  >
                    <span>{localize('Vessel', 'السفينة')}</span>
                    {renderSortIcon('name')}
                  </button>
                </th>
                <th className="px-3 py-3 text-start">
                  <button
                    type="button"
                    onClick={() => handleSort('imoNumber')}
                    className="inline-flex items-center gap-1.5 hover:text-foreground"
                  >
                    <span>IMO / MMSI</span>
                    {renderSortIcon('imoNumber')}
                  </button>
                </th>
                <th className="px-3 py-3 text-start">
                  <button
                    type="button"
                    onClick={() => handleSort('type')}
                    className="inline-flex items-center gap-1.5 hover:text-foreground"
                  >
                    <span>{localize('Type & Carrier', 'النوع والمشغل')}</span>
                    {renderSortIcon('type')}
                  </button>
                </th>
                <th className="px-3 py-3 text-start">
                  <button
                    type="button"
                    onClick={() => handleSort('lengthOverallMeters')}
                    className="inline-flex items-center gap-1.5 hover:text-foreground"
                  >
                    <span>{localize('LOA × Beam', 'الطول × العرض')}</span>
                    {renderSortIcon('lengthOverallMeters')}
                  </button>
                </th>
                <th className="px-3 py-3 text-start">
                  <button
                    type="button"
                    onClick={() => handleSort('maxDraftMeters')}
                    className="inline-flex items-center gap-1.5 hover:text-foreground"
                  >
                    <span>{localize('Max Draft', 'أقصى غاطس')}</span>
                    {renderSortIcon('maxDraftMeters')}
                  </button>
                </th>
                <th className="px-3 py-3 text-start">
                  <button
                    type="button"
                    onClick={() => handleSort('deadweightTonnage')}
                    className="inline-flex items-center gap-1.5 hover:text-foreground"
                  >
                    <span>{localize('DWT / TEU', 'الحمولة الساكنة')}</span>
                    {renderSortIcon('deadweightTonnage')}
                  </button>
                </th>
                <th className="px-3 py-3 text-start">
                  <button
                    type="button"
                    onClick={() => handleSort('status')}
                    className="inline-flex items-center gap-1.5 hover:text-foreground"
                  >
                    <span>{localize('Status', 'الحالة')}</span>
                    {renderSortIcon('status')}
                  </button>
                </th>
                <th className="px-4 py-3 text-end">{localize('Actions', 'إجراءات')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={8} className="px-4 py-3.5">
                      <div className="h-4 w-full animate-pulse rounded bg-muted/60" />
                    </td>
                  </tr>
                ))
              ) : paginatedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-xs text-muted-foreground"
                  >
                    {localize(
                      'No vessels match the current search or filters.',
                      'لا توجد سفن تطابق معايير البحث أو التصفية الحالية.'
                    )}
                  </td>
                </tr>
              ) : (
                paginatedRows.map((v) => {
                  const statusMeta = getVesselStatusMeta(v.status, localize);
                  const StatusIcon = statusMeta.icon;
                  const isSelected = drawerVessel?.id === v.id;

                  return (
                    <tr
                      key={v.id}
                      onClick={() => setDrawerVessel(v)}
                      className={cn(
                        'cursor-pointer transition-colors hover:bg-muted/35',
                        isSelected && 'bg-accent/40'
                      )}
                    >
                      <td className="min-w-[190px] px-4 py-3">
                        <div className="font-medium text-foreground">
                          {locale === 'ar' ? (v.nameAr ?? v.name) : v.name}
                        </div>
                        <div className="mt-0.5 whitespace-nowrap text-[11px] text-muted-foreground">
                          <span className="font-mono" dir="ltr">
                            {v.flagCountryCode}
                          </span>
                          {' · '}
                          {localize(v.flagCountryEn, v.flagCountryAr)}
                          {' · '}
                          <span className="font-mono" dir="ltr">
                            {v.callSign}
                          </span>
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-3 py-3">
                        <div className="font-mono font-medium tabular-nums text-foreground" dir="ltr">
                          {v.imoNumber}
                        </div>
                        <div className="font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
                          {v.mmsi}
                        </div>
                      </td>

                      <td className="min-w-[160px] px-3 py-3">
                        <div className="text-foreground">
                          {getVesselTypeLabel(v.type, localize)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          {v.carrierName}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-3 py-3 font-mono tabular-nums text-foreground" dir="ltr">
                        {v.lengthOverallMeters.toFixed(1)} × {v.beamMeters.toFixed(1)} m
                      </td>

                      <td className="whitespace-nowrap px-3 py-3 font-mono tabular-nums text-foreground" dir="ltr">
                        {v.maxDraftMeters.toFixed(1)} m
                      </td>

                      <td className="whitespace-nowrap px-3 py-3">
                        <div className="font-mono tabular-nums text-foreground" dir="ltr">
                          {v.deadweightTonnage.toLocaleString('en-US')} MT
                        </div>
                        {v.teuCapacity ? (
                          <div className="font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
                            {v.teuCapacity.toLocaleString('en-US')} TEU
                          </div>
                        ) : null}
                      </td>

                      <td className="whitespace-nowrap px-3 py-3">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 text-xs font-medium',
                            statusMeta.colorClass
                          )}
                        >
                          <StatusIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{statusMeta.label}</span>
                        </span>
                      </td>

                      <td
                        className="whitespace-nowrap px-4 py-3 text-end"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            to={`/vessels/${v.id}?tab=schematic`}
                            className="inline-flex items-center gap-1 rounded-md border border-primary/35 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary transition-colors hover:bg-primary/20"
                          >
                            <Layers className="h-3 w-3" aria-hidden="true" />
                            <span>{localize('Schematic', 'المخطط')}</span>
                          </Link>
                          <Link
                            to={`/vessels/${v.id}`}
                            className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary"
                          >
                            <span>{localize('Profile', 'الملف')}</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </Link>
                          {canUpdate && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingVessel(v);
                                setIsFormOpen(true);
                              }}
                              aria-label={localize(`Edit ${v.name}`, `تعديل ${v.nameAr ?? v.name}`)}
                              className="rounded-md border border-border bg-background p-1.5 text-muted-foreground transition-colors hover:text-foreground"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                            </button>
                          )}
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeletingVessel(v)}
                              aria-label={localize(`Delete ${v.name}`, `حذف ${v.nameAr ?? v.name}`)}
                              title={localize('Delete Vessel (Super Admin)', 'حذف السفينة (مدير النظام الأعلى)')}
                              className="rounded-md border border-status-critical/35 bg-status-critical/10 p-1.5 text-status-critical transition-colors hover:bg-status-critical/20"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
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

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span>{localize('Rows per page:', 'صفوف لكل صفحة:')}</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="rounded border border-input bg-background px-2 py-1 font-mono text-xs text-foreground"
            >
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={20}>20</option>
            </select>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono tabular-nums" dir="ltr">
              {safePage} / {totalPages}
            </span>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label={localize('Previous page', 'الصفحة السابقة')}
                className="rounded border border-border bg-background p-1.5 text-foreground disabled:opacity-40"
              >
                {isRtl ? (
                  <ChevronRight className="h-3.5 w-3.5" />
                ) : (
                  <ChevronLeft className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label={localize('Next page', 'الصفحة التالية')}
                className="rounded border border-border bg-background p-1.5 text-foreground disabled:opacity-40"
              >
                {isRtl ? (
                  <ChevronLeft className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Slide-Over Detail Drawer */}
      {drawerVessel && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/50 backdrop-blur-[1px]">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="vessel-drawer-title"
            className="flex h-full w-full max-w-md flex-col border-s border-border bg-card shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-border px-5 py-4">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-medium text-primary">
                  <Ship className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="font-mono" dir="ltr">
                    IMO {drawerVessel.imoNumber}
                  </span>
                  <span>·</span>
                  <span className="font-mono" dir="ltr">
                    {drawerVessel.callSign}
                  </span>
                </div>
                <h2
                  id="vessel-drawer-title"
                  className="mt-1 text-base font-semibold text-foreground"
                >
                  {locale === 'ar'
                    ? (drawerVessel.nameAr ?? drawerVessel.name)
                    : drawerVessel.name}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {drawerVessel.carrierName} ·{' '}
                  {localize(drawerVessel.flagCountryEn, drawerVessel.flagCountryAr)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerVessel(null)}
                aria-label={localize('Close vessel drawer', 'إغلاق لوحة السفينة')}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {localize('Operational Status & Telemetry (Sim)', 'الحالة التشغيلية والقياس عن بعد')}
                </p>
                <div className="grid grid-cols-2 gap-2.5 rounded-md border border-border bg-muted/25 p-3">
                  <div>
                    <div className="text-[11px] text-muted-foreground">
                      {localize('Status', 'الحالة')}
                    </div>
                    {(() => {
                      const m = getVesselStatusMeta(drawerVessel.status, localize);
                      const Icon = m.icon;
                      return (
                        <div className={cn('mt-1 inline-flex items-center gap-1.5 font-medium', m.colorClass)}>
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{m.label}</span>
                        </div>
                      );
                    })()}
                  </div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">
                      {localize('Vessel Class', 'تصنيف السفينة')}
                    </div>
                    <div className="mt-1 font-medium text-foreground">
                      {getVesselTypeLabel(drawerVessel.type, localize)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">
                      {localize('Position (Sim)', 'الموقع (محاكاة)')}
                    </div>
                    <div className="mt-1 inline-flex items-center gap-1 font-mono tabular-nums text-foreground" dir="ltr">
                      <Compass className="h-3 w-3 text-primary" aria-hidden="true" />
                      <span>
                        {drawerVessel.lastKnownPosition
                          ? `${drawerVessel.lastKnownPosition.lat.toFixed(4)}, ${drawerVessel.lastKnownPosition.lng.toFixed(4)}`
                          : '12.7855, 44.9745'}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">
                      {localize('Speed / Heading', 'السرعة / الاتجاه')}
                    </div>
                    <div className="mt-1 font-mono tabular-nums text-foreground" dir="ltr">
                      {(drawerVessel.speedKnots ?? 0).toFixed(1)} kn · {drawerVessel.headingDegrees ?? 0}°
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {localize('Hull & Capacity Particulars', 'المواصفات والقدرة الاستيعابية')}
                </p>
                <dl className="divide-y divide-border rounded-md border border-border">
                  <div className="flex items-center justify-between px-3 py-2">
                    <dt className="text-muted-foreground">MMSI</dt>
                    <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                      {drawerVessel.mmsi}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <dt className="text-muted-foreground">{localize('Length Overall (LOA)', 'الطول الكلي')}</dt>
                    <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                      {drawerVessel.lengthOverallMeters.toFixed(1)} m
                    </dd>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <dt className="text-muted-foreground">{localize('Beam', 'العرض')}</dt>
                    <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                      {drawerVessel.beamMeters.toFixed(1)} m
                    </dd>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <dt className="text-muted-foreground">{localize('Max Draft', 'أقصى غاطس')}</dt>
                    <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                      {drawerVessel.maxDraftMeters.toFixed(1)} m
                    </dd>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <dt className="text-muted-foreground">{localize('Gross / Deadweight', 'الحمولة الإجمالية / الساكنة')}</dt>
                    <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                      {drawerVessel.grossTonnage.toLocaleString('en-US')} /{' '}
                      {drawerVessel.deadweightTonnage.toLocaleString('en-US')}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <dt className="text-muted-foreground">{localize('Year Built', 'سنة البناء')}</dt>
                    <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                      {drawerVessel.yearBuilt}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <dt className="text-muted-foreground">{localize('Last Updated (AST)', 'آخر تحديث')}</dt>
                    <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                      {formatAstShortTime(drawerVessel.updatedAt)}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-border bg-muted/20 px-5 py-3.5">
              <div className="flex items-center gap-2">
                {canUpdate && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingVessel(drawerVessel);
                      setIsFormOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-2 text-xs font-medium text-foreground hover:bg-muted"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{localize('Edit Specs', 'تعديل')}</span>
                  </button>
                )}
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => setDeletingVessel(drawerVessel)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-status-critical/40 bg-status-critical/10 px-3 py-2 text-xs font-semibold text-status-critical hover:bg-status-critical/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{localize('Delete', 'حذف')}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Link
                  to={`/vessels/${drawerVessel.id}?tab=schematic`}
                  className="inline-flex items-center gap-1.5 rounded-md border border-primary/40 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/20"
                >
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{localize('Schematic', 'المخطط')}</span>
                </Link>
                <Link
                  to={`/vessels/${drawerVessel.id}`}
                  className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90"
                >
                  <span>{localize('Open Full Profile', 'فتح الملف الكامل')}</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      <VesselFormModal
        isOpen={isFormOpen}
        editingVessel={editingVessel}
        existingVessels={vessels}
        organizations={organizations}
        onClose={() => setIsFormOpen(false)}
        onSaved={handleSaved}
      />

      {isSuperAdmin && (
        <DeleteConfirmModal
          isOpen={Boolean(deletingVessel)}
          titleEn="Delete Vessel Record"
          titleAr="حذف سجل السفينة"
          itemLabel={
            deletingVessel
              ? locale === 'ar'
                ? (deletingVessel.nameAr ?? deletingVessel.name)
                : deletingVessel.name
              : ''
          }
          itemReference={deletingVessel ? `IMO ${deletingVessel.imoNumber} · ${deletingVessel.callSign}` : undefined}
          consequenceEn="Linked voyages and port calls for this vessel will be removed, occupied berths will be released to available, and container port-call references will be unlinked cleanly."
          consequenceAr="سيتم حذف الرحلات وطلبات الرسو المرتبطة بهذه السفينة وتحرير الأرصفة المشغولة إلى حالة متاح وفك ارتباط مراجع الحاويات بأمان."
          onClose={() => setDeletingVessel(null)}
          onConfirm={handleConfirmDeleteVessel}
        />
      )}
    </div>
  );
}
