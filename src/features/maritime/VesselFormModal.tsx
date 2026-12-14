import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Ship, X } from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { auditService, vesselsService } from '../../services';
import type {
  Organization,
  Vessel,
  VesselOperationalStatus,
  VesselType,
} from '../../types/database';
import {
  getVesselStatusMeta,
  getVesselTypeLabel,
  VESSEL_STATUS_OPTIONS,
  VESSEL_TYPE_OPTIONS,
} from './maritimeFormatters';
import {
  validateVesselInput,
  type BilingualValidationMessage,
} from './maritimeValidation';

interface VesselFormModalProps {
  isOpen: boolean;
  editingVessel: Vessel | null;
  existingVessels: Vessel[];
  organizations: Organization[];
  onClose: () => void;
  onSaved: (vessel: Vessel, isEdit: boolean) => void;
}

const FLAG_PRESETS: Array<{ code: string; en: string; ar: string }> = [
  { code: 'PA', en: 'Panama', ar: 'بنما' },
  { code: 'LR', en: 'Liberia', ar: 'ليبيريا' },
  { code: 'MH', en: 'Marshall Islands', ar: 'جزر مارشال' },
  { code: 'SG', en: 'Singapore', ar: 'سنغافورة' },
  { code: 'MT', en: 'Malta', ar: 'مالطا' },
  { code: 'DK', en: 'Denmark', ar: 'الدنمارك' },
  { code: 'FR', en: 'France', ar: 'فرنسا' },
  { code: 'YE', en: 'Yemen', ar: 'اليمن' },
  { code: 'SA', en: 'Saudi Arabia', ar: 'السعودية' },
  { code: 'AE', en: 'United Arab Emirates', ar: 'الإمارات' },
];

export function VesselFormModal({
  isOpen,
  editingVessel,
  existingVessels,
  organizations,
  onClose,
  onSaved,
}: VesselFormModalProps) {
  const { localize, locale } = useLocale();
  const { role, user } = useAuth();

  const [name, setName] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [imoNumber, setImoNumber] = useState('');
  const [mmsi, setMmsi] = useState('');
  const [callSign, setCallSign] = useState('');
  const [type, setType] = useState<VesselType>('container');
  const [status, setStatus] = useState<VesselOperationalStatus>('en_route');
  const [flagCountryCode, setFlagCountryCode] = useState('PA');
  const [flagCountryEn, setFlagCountryEn] = useState('Panama');
  const [flagCountryAr, setFlagCountryAr] = useState('بنما');
  const [carrierName, setCarrierName] = useState('');
  const [operatorOrgId, setOperatorOrgId] = useState('');
  const [grossTonnage, setGrossTonnage] = useState('42000');
  const [deadweightTonnage, setDeadweightTonnage] = useState('52000');
  const [teuCapacity, setTeuCapacity] = useState('4200');
  const [lengthOverallMeters, setLengthOverallMeters] = useState('255');
  const [beamMeters, setBeamMeters] = useState('37');
  const [maxDraftMeters, setMaxDraftMeters] = useState('12.5');
  const [yearBuilt, setYearBuilt] = useState('2018');
  const [isPublicSchedule, setIsPublicSchedule] = useState(true);

  const [validationErrors, setValidationErrors] = useState<BilingualValidationMessage[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const carrierOrgs = organizations.filter(
    (o) => o.type === 'carrier' || o.type === 'shipping_agent'
  );

  useEffect(() => {
    if (!isOpen) return;
    setValidationErrors([]);
    setSubmitError(null);

    if (editingVessel) {
      setName(editingVessel.name);
      setNameAr(editingVessel.nameAr ?? '');
      setImoNumber(editingVessel.imoNumber);
      setMmsi(editingVessel.mmsi);
      setCallSign(editingVessel.callSign);
      setType(editingVessel.type);
      setStatus(editingVessel.status);
      setFlagCountryCode(editingVessel.flagCountryCode);
      setFlagCountryEn(editingVessel.flagCountryEn);
      setFlagCountryAr(editingVessel.flagCountryAr);
      setCarrierName(editingVessel.carrierName);
      setOperatorOrgId(editingVessel.operatorOrgId ?? '');
      setGrossTonnage(String(editingVessel.grossTonnage));
      setDeadweightTonnage(String(editingVessel.deadweightTonnage));
      setTeuCapacity(
        editingVessel.teuCapacity !== undefined ? String(editingVessel.teuCapacity) : ''
      );
      setLengthOverallMeters(String(editingVessel.lengthOverallMeters));
      setBeamMeters(String(editingVessel.beamMeters));
      setMaxDraftMeters(String(editingVessel.maxDraftMeters));
      setYearBuilt(String(editingVessel.yearBuilt));
      setIsPublicSchedule(editingVessel.isPublicSchedule ?? true);
    } else {
      setName('');
      setNameAr('');
      setImoNumber('');
      setMmsi('');
      setCallSign('');
      setType('container');
      setStatus('en_route');
      setFlagCountryCode('PA');
      setFlagCountryEn('Panama');
      setFlagCountryAr('بنما');
      setCarrierName(carrierOrgs[0]?.nameEn ?? 'Maersk Line (Sim)');
      setOperatorOrgId(carrierOrgs[0]?.id ?? '');
      setGrossTonnage('42000');
      setDeadweightTonnage('52000');
      setTeuCapacity('4200');
      setLengthOverallMeters('255');
      setBeamMeters('37');
      setMaxDraftMeters('12.5');
      setYearBuilt('2018');
      setIsPublicSchedule(true);
    }
  }, [isOpen, editingVessel]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFlagSelect = (code: string) => {
    setFlagCountryCode(code);
    const preset = FLAG_PRESETS.find((f) => f.code === code);
    if (preset) {
      setFlagCountryEn(preset.en);
      setFlagCountryAr(preset.ar);
    }
  };

  const handleCarrierSelect = (orgId: string) => {
    setOperatorOrgId(orgId);
    const found = carrierOrgs.find((o) => o.id === orgId);
    if (found) {
      setCarrierName(found.nameEn);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const parsedInput = {
      name,
      nameAr,
      imoNumber,
      mmsi,
      callSign,
      type,
      flagCountryCode,
      flagCountryEn,
      flagCountryAr,
      carrierName,
      grossTonnage: Number(grossTonnage),
      deadweightTonnage: Number(deadweightTonnage),
      teuCapacity: teuCapacity ? Number(teuCapacity) : undefined,
      lengthOverallMeters: Number(lengthOverallMeters),
      beamMeters: Number(beamMeters),
      maxDraftMeters: Number(maxDraftMeters),
      yearBuilt: Number(yearBuilt) || 2018,
    };

    const errors = validateVesselInput(
      parsedInput,
      existingVessels,
      editingVessel?.id
    );
    setValidationErrors(errors);
    if (errors.length > 0) return;

    setIsSubmitting(true);
    const session: RlsSessionContext = {
      role,
      userId: user.uid,
      organizationId: user.organizationId,
    };
    const now = new Date().toISOString();

    try {
      if (editingVessel) {
        const updated = await vesselsService.update(
          editingVessel.id,
          {
            ...parsedInput,
            name: name.trim(),
            nameAr: nameAr.trim() || undefined,
            imoNumber: imoNumber.trim(),
            mmsi: mmsi.trim(),
            callSign: callSign.trim().toUpperCase(),
            carrierName: carrierName.trim(),
            operatorOrgId: operatorOrgId || undefined,
            status,
            isPublicSchedule,
            updatedAt: now,
            updatedBy: user.uid,
          },
          session
        );
        await auditService.logActivity(
          {
            actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
            action: 'update',
            entityType: 'vessel',
            entityId: updated.id,
            entityReference: `IMO ${updated.imoNumber}`,
            summaryEn: `Updated vessel specification for ${updated.name} (IMO ${updated.imoNumber}).`,
            summaryAr: `تحديث بيانات السفينة ${updated.nameAr ?? updated.name} (IMO ${updated.imoNumber}).`,
          },
          session
        );
        onSaved(updated, true);
      } else {
        const slug = name
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 24);
        const newVessel: Vessel = {
          id: `vsl-${slug || 'ship'}-${imoNumber.trim()}`,
          ...parsedInput,
          name: name.trim(),
          nameAr: nameAr.trim() || undefined,
          imoNumber: imoNumber.trim(),
          mmsi: mmsi.trim(),
          callSign: callSign.trim().toUpperCase(),
          carrierName: carrierName.trim(),
          operatorOrgId: operatorOrgId || undefined,
          status,
          lastKnownPosition: { lat: 12.7480, lng: 44.9560 },
          headingDegrees: 15,
          speedKnots: status === 'berthed' || status === 'cargo_ops' ? 0 : 12.4,
          isPublicSchedule,
          createdAt: now,
          updatedAt: now,
          createdBy: user.uid,
          isSimulated: true,
        };
        const created = await vesselsService.create(newVessel, session);
        await auditService.logActivity(
          {
            actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
            action: 'create',
            entityType: 'vessel',
            entityId: created.id,
            entityReference: `IMO ${created.imoNumber}`,
            summaryEn: `Registered vessel ${created.name} (IMO ${created.imoNumber}) in Aden fleet registry.`,
            summaryAr: `تسجيل السفينة ${created.nameAr ?? created.name} (IMO ${created.imoNumber}) في سجل ميناء عدن.`,
          },
          session
        );
        onSaved(created, false);
      }
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : localize('Unable to save vessel record.', 'تعذر حفظ سجل السفينة.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="vessel-form-title"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-border bg-card shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-card px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Ship className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 id="vessel-form-title" className="text-sm font-semibold text-foreground">
              {editingVessel
                ? localize('Edit Vessel Specification', 'تعديل بيانات السفينة')
                : localize('Register New Vessel', 'تسجيل سفينة جديدة')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={localize('Close modal', 'إغلاق النافذة')}
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {(validationErrors.length > 0 || submitError) && (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-foreground"
            >
              <div className="mb-1.5 flex items-center gap-2 font-semibold text-status-critical">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {localize(
                    'Please resolve the following validation checks:',
                    'يرجى معالجة ملاحظات التحقق التالية:'
                  )}
                </span>
              </div>
              <ul className="list-disc space-y-1 ps-5">
                {submitError && <li>{submitError}</li>}
                {validationErrors.map((err) => (
                  <li key={err.code}>{localize(err.en, err.ar)}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {localize('Vessel Name (EN) *', 'اسم السفينة (إنجليزي) *')}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="MV Aden Star (Sim)"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {localize('Vessel Name (AR)', 'اسم السفينة (عربي)')}
              </label>
              <input
                type="text"
                dir="rtl"
                value={nameAr}
                onChange={(e) => setNameAr(e.target.value)}
                placeholder="نجمة عدن (محاكاة)"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {localize('IMO Number (7 digits) *', 'رقم IMO (7 أرقام) *')}
              </label>
              <input
                type="text"
                dir="ltr"
                maxLength={7}
                value={imoNumber}
                onChange={(e) => setImoNumber(e.target.value.replace(/\D/g, ''))}
                placeholder="9876543"
                className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs tabular-nums text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {localize('MMSI (9 digits) *', 'رقم MMSI (9 أرقام) *')}
              </label>
              <input
                type="text"
                dir="ltr"
                maxLength={9}
                value={mmsi}
                onChange={(e) => setMmsi(e.target.value.replace(/\D/g, ''))}
                placeholder="357891000"
                className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs tabular-nums text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {localize('Call Sign *', 'إشارة النداء *')}
              </label>
              <input
                type="text"
                dir="ltr"
                value={callSign}
                onChange={(e) => setCallSign(e.target.value.toUpperCase())}
                placeholder="3FGH9"
                className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs uppercase text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {localize('Vessel Type', 'نوع السفينة')}
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as VesselType)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                {VESSEL_TYPE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {getVesselTypeLabel(t, localize)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {localize('Flag State', 'دولة العلم')}
              </label>
              <select
                value={flagCountryCode}
                onChange={(e) => handleFlagSelect(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                {FLAG_PRESETS.map((f) => (
                  <option key={f.code} value={f.code}>
                    {`${f.code} · ${localize(f.en, f.ar)}`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {localize('Operational Status', 'الحالة التشغيلية')}
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as VesselOperationalStatus)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                {VESSEL_STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {getVesselStatusMeta(s, localize).label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {localize('Shipping Line / Carrier *', 'الخط الملاحي / المشغل *')}
              </label>
              <input
                type="text"
                value={carrierName}
                onChange={(e) => setCarrierName(e.target.value)}
                placeholder="Maersk Line (Sim)"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {localize('Registered Operator Organization', 'المؤسسة المشغلة المسجلة')}
              </label>
              <select
                value={operatorOrgId}
                onChange={(e) => handleCarrierSelect(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="">{localize('— Custom / Unlinked —', '— غير مرتبط —')}</option>
                {carrierOrgs.map((org) => (
                  <option key={org.id} value={org.id}>
                    {localize(org.nameEn, org.nameAr)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="border-t border-border pt-3.5">
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {localize('Principal Dimensions & Tonnage', 'الأبعاد والحمولة الرئيسية')}
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  {localize('LOA (m) *', 'الطول الكلي (م) *')}
                </label>
                <input
                  type="number"
                  step="0.1"
                  dir="ltr"
                  value={lengthOverallMeters}
                  onChange={(e) => setLengthOverallMeters(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-1.5 font-mono text-xs tabular-nums text-foreground focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  {localize('Beam (m) *', 'العرض (م) *')}
                </label>
                <input
                  type="number"
                  step="0.1"
                  dir="ltr"
                  value={beamMeters}
                  onChange={(e) => setBeamMeters(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-1.5 font-mono text-xs tabular-nums text-foreground focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  {localize('Max Draft (m) *', 'أقصى غاطس (م) *')}
                </label>
                <input
                  type="number"
                  step="0.1"
                  dir="ltr"
                  value={maxDraftMeters}
                  onChange={(e) => setMaxDraftMeters(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-1.5 font-mono text-xs tabular-nums text-foreground focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  {localize('Gross Tonnage *', 'الحمولة الإجمالية *')}
                </label>
                <input
                  type="number"
                  dir="ltr"
                  value={grossTonnage}
                  onChange={(e) => setGrossTonnage(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-1.5 font-mono text-xs tabular-nums text-foreground focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  {localize('DWT (MT) *', 'الحمولة الساكنة (طن) *')}
                </label>
                <input
                  type="number"
                  dir="ltr"
                  value={deadweightTonnage}
                  onChange={(e) => setDeadweightTonnage(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-1.5 font-mono text-xs tabular-nums text-foreground focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  {localize('TEU Capacity', 'السعة (TEU)')}
                </label>
                <input
                  type="number"
                  dir="ltr"
                  value={teuCapacity}
                  onChange={(e) => setTeuCapacity(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-1.5 font-mono text-xs tabular-nums text-foreground focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={isPublicSchedule}
                onChange={(e) => setIsPublicSchedule(e.target.checked)}
                className="h-4 w-4 rounded border-input accent-primary"
              />
              <span>
                {localize(
                  'Publish on public vessel schedule',
                  'نشر في جدول السفن العام'
                )}
              </span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-border bg-background px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
              >
                {localize('Cancel', 'إلغاء')}
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {isSubmitting
                  ? localize('Saving...', 'جارٍ الحفظ...')
                  : editingVessel
                    ? localize('Save Changes', 'حفظ التعديلات')
                    : localize('Register Vessel', 'تسجيل السفينة')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
