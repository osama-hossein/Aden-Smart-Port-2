import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Truck, X } from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { auditService } from '../../services';
import { UserRole, type CargoCategory, type ContainerIsoType } from '../../types/database';
import type { InlandDestinationId } from './copilotTypes';
import {
  ADEN_INLAND_CORRIDORS,
  ALL_INLAND_DESTINATIONS,
  estimateInlandFreightAndClearance,
} from './freightEstimator';

export interface InlandQuoteDefaults {
  referenceCode: string;
  containerSize: '20ft' | '40ft';
  isoType: ContainerIsoType;
  weightMt: number;
  cargoCategory: CargoCategory;
  isReefer: boolean;
  isHazmat: boolean;
  originTerminalCode: string;
  destinationId?: InlandDestinationId;
}

interface InlandQuotePanelProps {
  defaults: InlandQuoteDefaults;
  isPublicSafe: boolean;
  onClose: () => void;
  onQuoteSubmitted: (summaryEn: string, summaryAr: string) => void;
}

export function InlandQuotePanel({
  defaults,
  isPublicSafe,
  onClose,
  onQuoteSubmitted,
}: InlandQuotePanelProps) {
  const { localize, locale } = useLocale();
  const { role, user } = useAuth();

  const [destinationId, setDestinationId] = useState<InlandDestinationId>(
    defaults.destinationId ?? 'sanaa'
  );
  const [containerSize, setContainerSize] = useState<'20ft' | '40ft'>(defaults.containerSize);
  const [weightMt, setWeightMt] = useState<number>(defaults.weightMt);
  const [isReefer, setIsReefer] = useState<boolean>(defaults.isReefer);
  const [isHazmat, setIsHazmat] = useState<boolean>(defaults.isHazmat);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedRef, setConfirmedRef] = useState<string | null>(null);

  const breakdown = useMemo(
    () =>
      estimateInlandFreightAndClearance({
        destinationId,
        containerSize,
        isoType: isReefer
          ? containerSize === '20ft'
            ? '20RF'
            : '40RF'
          : containerSize === '20ft'
            ? '20GP'
            : '40HC',
        weightMt,
        cargoCategory: defaults.cargoCategory,
        isReefer,
        isHazmat,
        originTerminalCode: defaults.originTerminalCode,
      }),
    [destinationId, containerSize, weightMt, isReefer, isHazmat, defaults.cargoCategory, defaults.originTerminalCode]
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const quoteRef = `QT-ADN-${Date.now().toString().slice(-5)}`;
    const summaryEn = `Inland Transport Quote ${quoteRef} registered for ${defaults.referenceCode}: ${breakdown.originTerminalCode} → ${breakdown.destinationEn} (${breakdown.containerSize}, ${breakdown.weightMt} MT) — Est. $${breakdown.totalEstimatedUsd.toLocaleString('en-US')} USD.`;
    const summaryAr = `تم تسجيل طلب تسعير النقل البري ${quoteRef} للمرجع ${defaults.referenceCode}: ${breakdown.originTerminalCode} ← ${breakdown.destinationAr} (${breakdown.containerSize}، ${breakdown.weightMt} طن) — التكلفة التقديرية $${breakdown.totalEstimatedUsd.toLocaleString('en-US')}.`;

    try {
      if (!isPublicSafe && role !== UserRole.PUBLIC_VISITOR) {
        const session: RlsSessionContext = {
          role,
          userId: user.uid,
          organizationId: user.organizationId,
        };
        await auditService.logActivity(
          {
            actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
            action: 'create',
            entityType: 'shipment',
            entityId: defaults.referenceCode.replace(/[^a-zA-Z0-9_-]/g, ''),
            entityReference: quoteRef,
            summaryEn,
            summaryAr,
          },
          session
        );
      }
    } catch {
      // Non-blocking audit failure for roles without audit write privileges
    } finally {
      setConfirmedRef(quoteRef);
      setIsSubmitting(false);
      onQuoteSubmitted(summaryEn, summaryAr);
    }
  };

  return (
    <div className="border-t border-border bg-surface-sunken/80 p-4 text-xs">
      <div className="flex items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <Truck className="h-4 w-4 text-primary" aria-hidden="true" />
          <div>
            <div className="font-semibold text-foreground">
              {localize('Inland Transport & Clearance Quote Request', 'طلب عرض سعر للنقل البري والتخليص')}
            </div>
            <div className="font-mono text-[11px] text-muted-foreground" dir="ltr">
              {defaults.referenceCode} · {defaults.originTerminalCode}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={localize('Close quote panel', 'إغلاق لوحة التسعير')}
          className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {confirmedRef ? (
        <div className="space-y-3 rounded-lg border border-status-nominal/40 bg-status-nominal/10 p-3.5">
          <div className="flex items-center gap-2 font-semibold text-status-nominal">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              {localize(`Quote Request Submitted (${confirmedRef})`, `تم إرسال طلب التسعير (${confirmedRef})`)}
            </span>
          </div>
          <p className="text-foreground">
            {localize(
              `${breakdown.originTerminalCode} → ${breakdown.destinationEn} (${breakdown.containerSize}, ${breakdown.weightMt} MT) estimated at $${breakdown.totalEstimatedUsd.toLocaleString('en-US')} USD (${breakdown.transitHoursRange}).`,
              `${breakdown.originTerminalCode} ← ${breakdown.destinationAr} (${breakdown.containerSize}، ${breakdown.weightMt} طن) بتكلفة تقديرية $${breakdown.totalEstimatedUsd.toLocaleString('en-US')} (${breakdown.transitHoursRange}).`
            )}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
          >
            {localize('Return to Copilot', 'العودة للمساعد')}
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] text-muted-foreground">
                {localize('Destination Corridor', 'وجهة النقل البري')}
              </label>
              <select
                value={destinationId}
                onChange={(e) => setDestinationId(e.target.value as InlandDestinationId)}
                className="w-full rounded-md border border-input bg-card px-2.5 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                {ALL_INLAND_DESTINATIONS.map((id) => {
                  const c = ADEN_INLAND_CORRIDORS[id];
                  return (
                    <option key={id} value={id}>
                      {locale === 'ar' ? c.destinationAr : c.destinationEn} ({c.distanceKm} km)
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-muted-foreground">
                {localize('Container Size', 'حجم الحاوية')}
              </label>
              <select
                value={containerSize}
                onChange={(e) => setContainerSize(e.target.value as '20ft' | '40ft')}
                className="w-full rounded-md border border-input bg-card px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="20ft">20ft Standard / Reefer</option>
                <option value="40ft">40ft High-Cube / Reefer</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-muted-foreground">
                {localize('Gross Weight (MT)', 'الوزن الإجمالي (طن)')}
              </label>
              <input
                type="number"
                min={1}
                max={45}
                step={0.5}
                dir="ltr"
                value={weightMt}
                onChange={(e) => setWeightMt(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-md border border-input bg-card px-2.5 py-1.5 font-mono tabular-nums text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-1.5 text-foreground">
              <input
                type="checkbox"
                checked={isReefer}
                onChange={(e) => setIsReefer(e.target.checked)}
                className="accent-primary"
              />
              <span>{localize('Reefer Genset Chassis', 'مولد تبريد (حاوية مبردة)')}</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-foreground">
              <input
                type="checkbox"
                checked={isHazmat}
                onChange={(e) => setIsHazmat(e.target.checked)}
                className="accent-primary"
              />
              <span>{localize('IMDG Hazmat Escort', 'مرافقة مواد خطرة IMDG')}</span>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-card p-2.5 sm:grid-cols-4">
            <div>
              <span className="text-[10px] text-muted-foreground">{localize('Inland Haulage', 'النقل البري')}</span>
              <div className="font-mono font-semibold tabular-nums text-foreground" dir="ltr">
                ${breakdown.inlandHaulageUsd.toLocaleString('en-US')}
              </div>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground">{localize('Terminal THC', 'مناولة المحطة')}</span>
              <div className="font-mono font-semibold tabular-nums text-foreground" dir="ltr">
                ${breakdown.terminalHandlingUsd.toLocaleString('en-US')}
              </div>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground">{localize('Customs Est.', 'تخليص جمركي')}</span>
              <div className="font-mono font-semibold tabular-nums text-foreground" dir="ltr">
                ${breakdown.customsClearanceEstimateUsd.toLocaleString('en-US')}
              </div>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground">{localize('Total Estimate', 'الإجمالي التقديري')}</span>
              <div className="font-mono font-bold tabular-nums text-primary" dir="ltr">
                ${breakdown.totalEstimatedUsd.toLocaleString('en-US')}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-border bg-card px-3 py-1.5 font-medium text-foreground hover:bg-secondary"
            >
              {localize('Cancel', 'إلغاء')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-md bg-primary px-3.5 py-1.5 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60"
            >
              {isSubmitting
                ? localize('Submitting...', 'جاري التسجيل...')
                : localize('Confirm Transport Quote Request', 'تأكيد طلب عرض السعر')}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
