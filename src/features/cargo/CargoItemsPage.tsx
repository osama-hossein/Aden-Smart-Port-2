import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Container as ContainerIcon,
  ExternalLink,
  Plus,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { getRoleDefinition } from '../../lib/rbac/permissions';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import {
  auditService,
  cargoItemsService,
  containersService,
  shipmentsService,
  warehousesService,
} from '../../services';
import type {
  CargoCategory,
  CargoItem,
  Container,
  Shipment,
  Warehouse,
} from '../../types/database';
import { formatCurrencyUsd, getCargoCategoryLabel } from './cargoFormatters';

export function CargoItemsPage() {
  const { localize, locale } = useLocale();
  const { role, user, can } = useAuth();
  const roleDef = getRoleDefinition(role);

  const [items, setItems] = useState<CargoItem[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | CargoCategory>('all');
  const [dgOnly, setDgOnly] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [shipmentId, setShipmentId] = useState('');
  const [containerId, setContainerId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [hsCode, setHsCode] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [category, setCategory] = useState<CargoCategory>('foodstuffs');
  const [quantity, setQuantity] = useState('100');
  const [unit, setUnit] = useState<CargoItem['unit']>('CARTONS');
  const [grossWeightKg, setGrossWeightKg] = useState('1500');
  const [declaredValueUsd, setDeclaredValueUsd] = useState('25000');
  const [countryOfOriginCode, setCountryOfOriginCode] = useState('AE');
  const [isDg, setIsDg] = useState(false);
  const [dgUnNumber, setDgUnNumber] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const session: RlsSessionContext = useMemo(
    () => ({ role, userId: user.uid, organizationId: user.organizationId }),
    [role, user.uid, user.organizationId]
  );

  const canCreate = roleDef.isInternalStaff && can('cargo', 'create');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [ciRes, shpRes, cntRes, whRes] = await Promise.all([
        cargoItemsService.list({ session, pageSize: 200 }),
        shipmentsService.list({ session, pageSize: 200 }),
        containersService.list({ session, pageSize: 200 }),
        roleDef.isInternalStaff
          ? warehousesService.list({ session, pageSize: 100 })
          : Promise.resolve({ items: [] as Warehouse[] }),
      ]);
      setItems(ciRes.items);
      setShipments(shpRes.items);
      setContainers(cntRes.items);
      setWarehouses(whRes.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load cargo items.', 'تعذر تحميل بنود البضائع.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [session, roleDef.isInternalStaff, localize]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (dgOnly && !item.isDangerousGoods) return false;
      if (q) {
        const hay = [
          item.hsCode,
          item.descriptionEn,
          item.descriptionAr,
          item.billOfLadingNumber,
          item.containerNumber ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, categoryFilter, dgOnly, search]);

  const openModal = () => {
    setShipmentId(shipments[0]?.id ?? '');
    setContainerId('');
    setWarehouseId(warehouses[0]?.id ?? '');
    setHsCode('');
    setDescriptionEn('');
    setDescriptionAr('');
    setCategory('general_merchandise');
    setQuantity('100');
    setUnit('CARTONS');
    setGrossWeightKg('1200');
    setDeclaredValueUsd('18000');
    setCountryOfOriginCode('AE');
    setIsDg(false);
    setDgUnNumber('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parentShipment = shipments.find((s) => s.id === shipmentId);
    if (!parentShipment) {
      setFormError(localize('Select a valid parent shipment.', 'يرجى اختيار شحنة صالحة.'));
      return;
    }
    if (!hsCode.trim() || !descriptionEn.trim() || !descriptionAr.trim()) {
      setFormError(
        localize('HS Code and bilingual descriptions are required.', 'رمز التعرفة الجمركية والوصف بالعربية والإنجليزية مطلوبان.')
      );
      return;
    }
    const qty = Number(quantity);
    const weight = Number(grossWeightKg);
    const val = Number(declaredValueUsd);
    if (!(qty > 0) || !(weight > 0) || val < 0) {
      setFormError(localize('Quantity and weight must be greater than zero.', 'الكمية والوزن يجب أن يكونا أكبر من صفر.'));
      return;
    }

    const linkedContainer = containers.find((c) => c.id === containerId);
    setIsSaving(true);
    try {
      const now = new Date().toISOString();
      const id = `crg-${Date.now().toString(36)}`;
      await cargoItemsService.create(
        {
          id,
          shipmentId: parentShipment.id,
          billOfLadingNumber: parentShipment.billOfLadingNumber,
          consigneeOrgId: parentShipment.consigneeOrgId,
          containerId: linkedContainer?.id,
          containerNumber: linkedContainer?.containerNumber,
          warehouseId: warehouseId || undefined,
          hsCode: hsCode.trim(),
          descriptionEn: descriptionEn.trim(),
          descriptionAr: descriptionAr.trim(),
          category,
          quantity: qty,
          unit,
          grossWeightKg: weight,
          netWeightKg: Math.round(weight * 0.94),
          declaredValueUsd: val,
          isDangerousGoods: isDg,
          dgUnNumber: isDg ? dgUnNumber.trim() || 'UN1993' : undefined,
          countryOfOriginCode: countryOfOriginCode.trim().toUpperCase(),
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
          entityType: 'cargo_item',
          entityId: id,
          entityReference: hsCode.trim(),
          summaryEn: `Added cargo item HS ${hsCode.trim()} (${descriptionEn.trim()}) to ${parentShipment.billOfLadingNumber}.`,
          summaryAr: `إضافة بند بضاعة ${hsCode.trim()} (${descriptionAr.trim()}) إلى البوليصة ${parentShipment.billOfLadingNumber}.`,
        },
        session
      );
      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : localize('Failed to save cargo item.', 'تعذر حفظ بند البضاعة.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            {localize('HS Classification & Commodity Registry', 'سجل البضائع والتصنيف الجمركي')}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {localize('Cargo Items & Commodity Lines', 'بنود البضائع والتصنيف السلعي')}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {localize(
              'HS-coded cargo line items linked to parent Bills of Lading, containers, and storage zones.',
              'بنود البضائع المصنفة جمركياً والمرتبطة ببوالص الشحن والحاويات ومناطق التخزين.'
            )}
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {localize('Add Cargo Item', 'إضافة بند بضاعة')}
          </button>
        )}
      </header>

      {error && (
        <div className="rounded-xl border border-status-critical/40 bg-status-critical/10 px-4 py-3 text-xs text-status-critical">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={localize('Search HS code, description, B/L...', 'بحث برمز HS أو الوصف أو البوليصة...')}
            className="w-72 rounded-lg border border-border bg-card py-2 pe-3 ps-8 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | CargoCategory)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-foreground"
          >
            <option value="all">{localize('All Categories', 'كل التصنيفات')}</option>
            <option value="foodstuffs">{localize('Foodstuffs', 'مواد غذائية')}</option>
            <option value="pharmaceuticals">{localize('Pharmaceuticals', 'مستلزمات طبية')}</option>
            <option value="machinery">{localize('Machinery', 'آليات ومعدات')}</option>
            <option value="construction_materials">{localize('Construction', 'مواد بناء')}</option>
            <option value="general_merchandise">{localize('General Merchandise', 'بضائع عامة')}</option>
          </select>
          <button
            type="button"
            onClick={() => setDgOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 font-medium transition-colors ${
              dgOnly
                ? 'border-status-critical bg-status-critical/15 text-status-critical'
                : 'border-border bg-card text-muted-foreground hover:text-foreground'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            {localize('DG / Hazmat Only', 'المواد الخطرة فقط')}
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-border bg-secondary/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 text-start">{localize('HS Code', 'رمز HS')}</th>
                <th className="px-4 py-3 text-start">{localize('Commodity Description', 'وصف البضاعة')}</th>
                <th className="px-4 py-3 text-start">{localize('Category', 'التصنيف')}</th>
                <th className="px-4 py-3 text-start">{localize('B/L & Container', 'البوليصة والحاوية')}</th>
                <th className="px-4 py-3 text-end">{localize('Quantity', 'الكمية')}</th>
                <th className="px-4 py-3 text-end">{localize('Gross (kg)', 'الوزن (كجم)')}</th>
                <th className="px-4 py-3 text-end">{localize('Value', 'القيمة')}</th>
                <th className="px-4 py-3 text-start">{localize('DG / Origin', 'المنشأ / الخطورة')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                    {localize('Loading cargo items...', 'جاري تحميل بنود البضائع...')}
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                    {localize('No cargo items match the active filters.', 'لا توجد بنود بضائع مطابقة.')}
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-secondary/40">
                    <td className="px-4 py-3 font-mono font-semibold text-primary" dir="ltr">
                      {item.hsCode}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-medium text-foreground">
                        <Boxes className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span>{localize(item.descriptionEn, item.descriptionAr)}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {getCargoCategoryLabel(item.category, localize)}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/tracking?q=${encodeURIComponent(item.billOfLadingNumber)}`}
                        className="inline-flex items-center gap-1 font-mono text-foreground hover:text-primary"
                        dir="ltr"
                      >
                        {item.billOfLadingNumber}
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                      {item.containerNumber && (
                        <div className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-muted-foreground" dir="ltr">
                          <ContainerIcon className="h-3 w-3" />
                          {item.containerNumber}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-end font-mono tabular-nums text-foreground" dir="ltr">
                      {item.quantity.toLocaleString('en-US')} {item.unit}
                    </td>
                    <td className="px-4 py-3 text-end font-mono tabular-nums text-foreground" dir="ltr">
                      {item.grossWeightKg.toLocaleString('en-US')}
                    </td>
                    <td className="px-4 py-3 text-end font-mono tabular-nums text-foreground" dir="ltr">
                      {formatCurrencyUsd(item.declaredValueUsd)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-foreground" dir="ltr">
                          {item.countryOfOriginCode}
                        </span>
                        {item.isDangerousGoods ? (
                          <span className="inline-flex items-center gap-1 font-medium text-status-critical">
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            {item.dgUnNumber ?? 'DG'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-status-nominal">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {localize('Standard', 'قياسي')}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-sm font-semibold text-foreground">
                {localize('Add Cargo Line Item', 'إضافة بند بضاعة جديد')}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-3 text-xs">
              {formError && (
                <div className="rounded-lg border border-status-critical/40 bg-status-critical/10 px-3 py-2 text-status-critical">
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Parent Shipment', 'الشحنة الرئيسية')}
                  </label>
                  <select
                    value={shipmentId}
                    onChange={(e) => setShipmentId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
                  >
                    {shipments.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.billOfLadingNumber}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Container (Optional)', 'الحاوية (اختياري)')}
                  </label>
                  <select
                    value={containerId}
                    onChange={(e) => setContainerId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
                  >
                    <option value="">{localize('Bulk / Breakbulk', 'بضاعة عامة / صب')}</option>
                    {containers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.containerNumber} ({c.isoType})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">HS Code</label>
                  <input
                    value={hsCode}
                    onChange={(e) => setHsCode(e.target.value)}
                    placeholder="8471.30"
                    dir="ltr"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Category', 'التصنيف')}
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as CargoCategory)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
                  >
                    <option value="foodstuffs">{localize('Foodstuffs', 'مواد غذائية')}</option>
                    <option value="pharmaceuticals">{localize('Pharmaceuticals', 'أدوية')}</option>
                    <option value="machinery">{localize('Machinery', 'معدات')}</option>
                    <option value="general_merchandise">{localize('General Merchandise', 'بضائع عامة')}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Origin Country', 'بلد المنشأ')}
                  </label>
                  <input
                    value={countryOfOriginCode}
                    onChange={(e) => setCountryOfOriginCode(e.target.value.toUpperCase())}
                    maxLength={2}
                    dir="ltr"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Description (EN)', 'الوصف بالإنجليزية')}
                  </label>
                  <input
                    value={descriptionEn}
                    onChange={(e) => setDescriptionEn(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Description (AR)', 'الوصف بالعربية')}
                  </label>
                  <input
                    value={descriptionAr}
                    onChange={(e) => setDescriptionAr(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Quantity', 'الكمية')}
                  </label>
                  <input
                    type="number"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    dir="ltr"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Gross (kg)', 'الوزن كجم')}
                  </label>
                  <input
                    type="number"
                    value={grossWeightKg}
                    onChange={(e) => setGrossWeightKg(e.target.value)}
                    dir="ltr"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Value ($)', 'القيمة ($)')}
                  </label>
                  <input
                    type="number"
                    value={declaredValueUsd}
                    onChange={(e) => setDeclaredValueUsd(e.target.value)}
                    dir="ltr"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 text-foreground">
                <input
                  type="checkbox"
                  checked={isDg}
                  onChange={(e) => setIsDg(e.target.checked)}
                />
                {localize('Dangerous Goods (IMDG)', 'مواد خطرة (IMDG)')}
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium text-foreground hover:bg-secondary"
                >
                  {localize('Cancel', 'إلغاء')}
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                >
                  {isSaving ? localize('Saving...', 'جاري الحفظ...') : localize('Save Item', 'حفظ البند')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
