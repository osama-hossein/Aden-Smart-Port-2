import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Anchor, CheckCircle2, X } from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { auditService, berthsService, portCallsService } from '../../services';
import type { Berth, PortCall, Vessel } from '../../types/database';
import {
  fromDatetimeLocalToAdenIso,
  toDatetimeLocalValue,
} from '../maritime/maritimeFormatters';
import { validateBerthAssignment } from '../maritime/maritimeValidation';

interface BerthAssignmentModalProps {
  isOpen: boolean;
  initialBerth: Berth | null;
  initialVesselId?: string | null;
  berths: Berth[];
  vessels: Vessel[];
  portCalls: PortCall[];
  onClose: () => void;
  onAssigned: (updatedBerth: Berth, savedPortCall: PortCall) => void;
}

export function BerthAssignmentModal({
  isOpen,
  initialBerth,
  initialVesselId,
  berths,
  vessels,
  portCalls,
  onClose,
  onAssigned,
}: BerthAssignmentModalProps) {
  const { localize, locale } = useLocale();
  const { role, user } = useAuth();

  const [selectedBerthId, setSelectedBerthId] = useState('');
  const [selectedVesselId, setSelectedVesselId] = useState('');
  const [selectedCallId, setSelectedCallId] = useState('');
  const [arrivalDraftMeters, setArrivalDraftMeters] = useState('12.5');
  const [etaLocal, setEtaLocal] = useState('');
  const [etdLocal, setEtdLocal] = useState('');
  const [assignmentMode, setAssignmentMode] = useState<'reserved' | 'berthed'>('reserved');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const activeCalls = useMemo(
    () =>
      portCalls.filter(
        (pc) => pc.status !== 'departed' && pc.status !== 'cancelled'
      ),
    [portCalls]
  );

  useEffect(() => {
    if (!isOpen) return;
    setSubmitError(null);
    const berth = initialBerth ?? berths[0];
    setSelectedBerthId(berth?.id ?? '');

    const requestedVessel = initialVesselId
      ? vessels.find((v) => v.id === initialVesselId)
      : undefined;
    const requestedCall = requestedVessel
      ? activeCalls.find((c) => c.vesselId === requestedVessel.id)
      : undefined;

    const defaultCall =
      requestedCall ?? activeCalls.find((c) => !c.berthId) ?? activeCalls[0];
    const defaultVessel =
      requestedVessel ??
      vessels.find((v) => v.id === defaultCall?.vesselId) ??
      vessels[0];

    setSelectedCallId(defaultCall?.id ?? '');
    setSelectedVesselId(defaultVessel?.id ?? '');
    setArrivalDraftMeters(
      String(defaultCall?.arrivalDraftMeters ?? defaultVessel?.maxDraftMeters ?? 12.5)
    );

    const baseStart = defaultCall?.eta ?? new Date(Date.now() + 2 * 3600_000).toISOString();
    const baseEnd = defaultCall?.etd ?? new Date(Date.now() + 26 * 3600_000).toISOString();
    setEtaLocal(toDatetimeLocalValue(baseStart));
    setEtdLocal(toDatetimeLocalValue(baseEnd));
    setAssignmentMode('reserved');
  }, [isOpen, initialBerth, initialVesselId, berths, activeCalls, vessels]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const targetBerth = berths.find((b) => b.id === selectedBerthId);
  const targetVessel = vessels.find((v) => v.id === selectedVesselId);

  const validation = useMemo(() => {
    if (!targetBerth || !targetVessel) return null;
    const startIso = fromDatetimeLocalToAdenIso(etaLocal);
    const endIso = fromDatetimeLocalToAdenIso(etdLocal);
    if (!startIso || !endIso) return null;

    return validateBerthAssignment({
      berth: targetBerth,
      vessel: targetVessel,
      arrivalDraftMeters: Number(arrivalDraftMeters),
      windowStartIso: startIso,
      windowEndIso: endIso,
      existingPortCalls: portCalls,
      ignorePortCallId: selectedCallId || undefined,
    });
  }, [
    targetBerth,
    targetVessel,
    arrivalDraftMeters,
    etaLocal,
    etdLocal,
    portCalls,
    selectedCallId,
  ]);

  if (!isOpen) return null;

  const handleCallChange = (callId: string) => {
    setSelectedCallId(callId);
    const pc = activeCalls.find((c) => c.id === callId);
    if (pc) {
      setSelectedVesselId(pc.vesselId);
      setArrivalDraftMeters(String(pc.arrivalDraftMeters));
      setEtaLocal(toDatetimeLocalValue(pc.eta));
      setEtdLocal(toDatetimeLocalValue(pc.etd));
    }
  };

  const handleVesselChange = (vesselId: string) => {
    setSelectedVesselId(vesselId);
    const v = vessels.find((item) => item.id === vesselId);
    if (v) {
      setArrivalDraftMeters(String(v.maxDraftMeters));
      const matchingCall = activeCalls.find((c) => c.vesselId === v.id);
      setSelectedCallId(matchingCall?.id ?? '');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!targetBerth || !targetVessel) return;
    if (validation && !validation.valid) return;

    const etaIso = fromDatetimeLocalToAdenIso(etaLocal);
    const etdIso = fromDatetimeLocalToAdenIso(etdLocal);

    const session: RlsSessionContext = {
      role,
      userId: user.uid,
      organizationId: user.organizationId,
    };
    const now = new Date().toISOString();
    setIsSaving(true);

    try {
      const existingCall = activeCalls.find((c) => c.id === selectedCallId);
      let savedCall: PortCall;

      if (existingCall) {
        savedCall = await portCallsService.update(
          existingCall.id,
          {
            vesselId: targetVessel.id,
            vesselName: targetVessel.name,
            vesselType: targetVessel.type,
            imoNumber: targetVessel.imoNumber,
            terminalId: targetBerth.terminalId,
            terminalCode: targetBerth.terminalCode,
            berthId: targetBerth.id,
            berthCode: targetBerth.code,
            eta: etaIso,
            etd: etdIso,
            atb: assignmentMode === 'berthed' ? now : existingCall.atb,
            arrivalDraftMeters: Number(arrivalDraftMeters) || targetVessel.maxDraftMeters,
            status: assignmentMode === 'berthed' ? 'berthed' : 'scheduled',
            updatedAt: now,
            updatedBy: user.uid,
          },
          session
        );
      } else {
        const newCall: PortCall = {
          id: `pc-${Date.now().toString().slice(-6)}`,
          callReference: `PC-2026-${Math.floor(1000 + Math.random() * 8999)}`,
          voyageId: 'voy-berth-assign',
          voyageNumber: 'ADEN-ALLOC',
          vesselId: targetVessel.id,
          vesselName: targetVessel.name,
          vesselType: targetVessel.type,
          imoNumber: targetVessel.imoNumber,
          terminalId: targetBerth.terminalId,
          terminalCode: targetBerth.terminalCode,
          berthId: targetBerth.id,
          berthCode: targetBerth.code,
          agentOrgId: 'org-aden-maritime',
          agentNameEn: 'Aden Maritime Shipping Agencies',
          agentNameAr: 'التوكيلات الملاحية عدن',
          status: assignmentMode === 'berthed' ? 'berthed' : 'scheduled',
          eta: etaIso,
          etd: etdIso,
          atb: assignmentMode === 'berthed' ? now : undefined,
          arrivalDraftMeters: Number(arrivalDraftMeters) || targetVessel.maxDraftMeters,
          pilotRequired: true,
          tugsAssigned: 2,
          purpose: 'discharge_and_load',
          cargoToDischargeMt: 10000,
          cargoToLoadMt: 2500,
          containersToDischarge: 450,
          containersToLoad: 180,
          isPublicSchedule: true,
          createdAt: now,
          updatedAt: now,
          createdBy: user.uid,
          isSimulated: true,
        };
        savedCall = await portCallsService.create(newCall, session);
      }

      const updatedBerth = await berthsService.update(
        targetBerth.id,
        {
          status: assignmentMode === 'berthed' ? 'occupied' : 'reserved',
          currentPortCallId: savedCall.id,
          currentVesselName: targetVessel.name,
          nextAvailableAt: etdIso,
          updatedAt: now,
          updatedBy: user.uid,
        },
        session
      );

      await auditService.logActivity(
        {
          actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
          action: 'assign_berth',
          entityType: 'berth',
          entityId: updatedBerth.id,
          entityReference: updatedBerth.code,
          summaryEn: `Assigned ${targetVessel.name} (${savedCall.callReference}) to berth ${updatedBerth.code}.`,
          summaryAr: `تخصيص السفينة ${targetVessel.nameAr ?? targetVessel.name} (${savedCall.callReference}) للرصيف ${updatedBerth.code}.`,
        },
        session
      );

      onAssigned(updatedBerth, savedCall);
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : localize('Unable to assign berth.', 'تعذر تخصيص الرصيف.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="berth-assign-title"
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-lg border border-border bg-card shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <Anchor className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 id="berth-assign-title" className="text-sm font-semibold text-foreground">
              {localize('Validated Berth Allocation', 'تخصيص الرصيف والتحقق الهندسي')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={localize('Close modal', 'إغلاق')}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5 text-xs">
          {/* Live Validation Feedback */}
          {validation && !validation.valid ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 p-3.5 text-foreground"
            >
              <div className="mb-1.5 flex items-center gap-2 font-semibold text-status-critical">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {localize(
                    'Assignment Blocked — Safety or Schedule Conflict',
                    'تم منع التخصيص — تعارض هندسي أو زمني'
                  )}
                </span>
              </div>
              <ul className="list-disc space-y-1 ps-5">
                {validation.errors.map((err) => (
                  <li key={err.code}>{localize(err.en, err.ar)}</li>
                ))}
              </ul>
            </div>
          ) : validation && validation.valid ? (
            <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-status-nominal">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {localize(
                  `Clearance OK: Vessel fits ${targetBerth?.code} limits and time window is conflict-free.`,
                  `التحقق سليم: أبعاد السفينة والغاطس مطابقة للرصيف ${targetBerth?.code} ولا يوجد تعارض زمني.`
                )}
              </span>
            </div>
          ) : null}

          {submitError && (
            <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-status-critical">
              {submitError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-muted-foreground">
                {localize('Target Berth', 'الرصيف المستهدف')}
              </label>
              <select
                value={selectedBerthId}
                onChange={(e) => setSelectedBerthId(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
              >
                {berths.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} · Max LOA {b.maxLoaMeters}m · Draft {b.maxDraftMeters}m
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-muted-foreground">
                {localize('Existing Port Call (Optional)', 'ربط بطلب رسو قائم (اختياري)')}
              </label>
              <select
                value={selectedCallId}
                onChange={(e) => handleCallChange(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
              >
                <option value="">{localize('— Create New Call Slot —', '— إنشاء طلب رسو جديد —')}</option>
                {activeCalls.map((pc) => (
                  <option key={pc.id} value={pc.id}>
                    {pc.callReference} · {pc.vesselName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-muted-foreground">
                {localize('Vessel', 'السفينة')}
              </label>
              <select
                value={selectedVesselId}
                onChange={(e) => handleVesselChange(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
              >
                {vessels.map((v) => (
                  <option key={v.id} value={v.id}>
                    {locale === 'ar' ? (v.nameAr ?? v.name) : v.name} (LOA {v.lengthOverallMeters}m · {v.maxDraftMeters}m)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-muted-foreground">
                {localize('Arrival Draft (m)', 'غاطس الوصول (م)')}
              </label>
              <input
                type="number"
                step="0.1"
                dir="ltr"
                value={arrivalDraftMeters}
                onChange={(e) => setArrivalDraftMeters(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono tabular-nums text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-muted-foreground">
                {localize('Slot Start / ETA (AST)', 'بداية الحجز / ETA')}
              </label>
              <input
                type="datetime-local"
                dir="ltr"
                value={etaLocal}
                onChange={(e) => setEtaLocal(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-muted-foreground">
                {localize('Slot End / ETD (AST)', 'نهاية الحجز / ETD')}
              </label>
              <input
                type="datetime-local"
                dir="ltr"
                value={etdLocal}
                onChange={(e) => setEtdLocal(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-foreground focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-4 border-t border-border pt-3">
            <label className="flex items-center gap-2 text-foreground">
              <input
                type="radio"
                name="assignMode"
                checked={assignmentMode === 'reserved'}
                onChange={() => setAssignmentMode('reserved')}
                className="accent-primary"
              />
              <span>{localize('Reserve Future Window', 'حجز فترة قادمة')}</span>
            </label>
            <label className="flex items-center gap-2 text-foreground">
              <input
                type="radio"
                name="assignMode"
                checked={assignmentMode === 'berthed'}
                onChange={() => setAssignmentMode('berthed')}
                className="accent-primary"
              />
              <span>{localize('Berth Immediately (Occupied)', 'تراكي فوري (مشغول)')}</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-border bg-background px-3.5 py-2 font-medium text-foreground hover:bg-muted"
            >
              {localize('Cancel', 'إلغاء')}
            </button>
            <button
              type="submit"
              disabled={isSaving || !validation?.valid}
              className="rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {isSaving
                ? localize('Assigning...', 'جارٍ التخصيص...')
                : localize('Confirm Berth Assignment', 'تأكيد تخصيص الرصيف')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
