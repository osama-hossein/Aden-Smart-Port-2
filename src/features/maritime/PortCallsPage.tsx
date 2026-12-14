import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Anchor,
  Compass,
  Pencil,
  Plus,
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
import {
  auditService,
  berthsService,
  deleteService,
  organizationsService,
  portCallsService,
  terminalsService,
  vesselsService,
  voyagesService,
} from '../../services';
import {
  UserRole,
  type Berth,
  type Organization,
  type PilotageLogEntry,
  type PortCall,
  type PortCallStatus,
  type Terminal,
  type Vessel,
  type Voyage,
} from '../../types/database';
import {
  formatAstDateTime,
  fromDatetimeLocalToAdenIso,
  getPilotageEventLabel,
  getPortCallStatusMeta,
  PORT_CALL_STATUS_FILTER_OPTIONS,
  toDatetimeLocalValue,
} from './maritimeFormatters';
import {
  getSeedPilotageLogsForPortCall,
  validateBerthAssignment,
  type BilingualValidationMessage,
} from './maritimeValidation';

const PILOTAGE_EVENT_TYPES: PilotageLogEntry['eventType'][] = [
  'pilot_ordered',
  'pilot_boarded',
  'tugs_fast',
  'first_line',
  'all_fast',
  'ops_started',
  'ops_completed',
  'pilot_off',
  'sailed',
];

export function PortCallsPage() {
  const { localize, locale } = useLocale();
  const { role, user, can } = useAuth();
  const { showToast } = useToast();

  const [portCalls, setPortCalls] = useState<PortCall[]>([]);
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [voyages, setVoyages] = useState<Voyage[]>([]);
  const [terminals, setTerminals] = useState<Terminal[]>([]);
  const [berths, setBerths] = useState<Berth[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PortCallStatus>('all');

  // Create / Edit Modal
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCall, setEditingCall] = useState<PortCall | null>(null);
  const [deletingCall, setDeletingCall] = useState<PortCall | null>(null);
  const [vesselId, setVesselId] = useState('');
  const [voyageId, setVoyageId] = useState('');
  const [terminalId, setTerminalId] = useState('');
  const [berthId, setBerthId] = useState('');
  const [agentOrgId, setAgentOrgId] = useState('');
  const [status, setStatus] = useState<PortCallStatus>('scheduled');
  const [etaLocal, setEtaLocal] = useState('');
  const [etdLocal, setEtdLocal] = useState('');
  const [arrivalDraftMeters, setArrivalDraftMeters] = useState('12.5');
  const [tugsAssigned, setTugsAssigned] = useState('2');
  const [purpose, setPurpose] = useState<PortCall['purpose']>('discharge_and_load');
  const [notes, setNotes] = useState('');
  const [formErrors, setFormErrors] = useState<BilingualValidationMessage[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Pilotage Log Drawer
  const [pilotageCall, setPilotageCall] = useState<PortCall | null>(null);
  const [pilotEventType, setPilotEventType] =
    useState<PilotageLogEntry['eventType']>('pilot_boarded');
  const [pilotName, setPilotName] = useState('Capt. Salem Ba-Haroon');
  const [tugBoats, setTugBoats] = useState('Tug Aden 1 · Tug Crater 2');
  const [windKnots, setWindKnots] = useState('10');
  const [pilotNotesEn, setPilotNotesEn] = useState('');
  const [pilotNotesAr, setPilotNotesAr] = useState('');
  const [isAddingPilotLog, setIsAddingPilotLog] = useState(false);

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
      const [pcRes, vRes, voyRes, termRes, berthRes, orgRes] = await Promise.all([
        portCallsService.list({ session, pageSize: 100 }),
        vesselsService.list({ session, pageSize: 100 }),
        voyagesService.list({ session, pageSize: 100 }),
        terminalsService.list({ session, pageSize: 100 }),
        berthsService.list({ session, pageSize: 100 }),
        isPublic
          ? Promise.resolve({ items: [] as Organization[] })
          : organizationsService.list({ session, pageSize: 100 }),
      ]);
      setPortCalls(pcRes.items);
      setVessels(vRes.items);
      setVoyages(voyRes.items);
      setTerminals(termRes.items);
      setBerths(berthRes.items);
      setOrganizations(orgRes.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load port calls.', 'تعذر تحميل طلبات الرسو.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [role, session, localize]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!isFormOpen && !pilotageCall) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFormOpen(false);
        setPilotageCall(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFormOpen, pilotageCall]);

  const filteredCalls = useMemo(() => {
    const q = search.trim().toLowerCase();
    return portCalls.filter((pc) => {
      if (statusFilter !== 'all') {
        if (statusFilter === 'scheduled') {
          if (pc.status !== 'scheduled' && pc.status !== 'confirmed') return false;
        } else if (statusFilter === 'approaching') {
          if (pc.status !== 'approaching' && pc.status !== 'piloting_in') return false;
        } else if (pc.status !== statusFilter) {
          return false;
        }
      }
      if (q) {
        const hay = `${pc.callReference} ${pc.vesselName} ${pc.imoNumber} ${pc.voyageNumber} ${pc.terminalCode} ${pc.berthCode ?? ''} ${pc.agentNameEn}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [portCalls, search, statusFilter]);

  const agentOrgs = useMemo(
    () => organizations.filter((o) => o.type === 'shipping_agent' || o.type === 'carrier'),
    [organizations]
  );

  // Live berth assignment check inside modal whenever berth/vessel/draft/window changes
  const liveBerthValidation = useMemo(() => {
    if (!isFormOpen || !berthId) return null;
    const targetBerth = berths.find((b) => b.id === berthId);
    const targetVessel = vessels.find((v) => v.id === vesselId);
    if (!targetBerth || !targetVessel) return null;
    const etaIso = fromDatetimeLocalToAdenIso(etaLocal);
    const etdIso = fromDatetimeLocalToAdenIso(etdLocal);
    if (!etaIso || !etdIso) return null;

    return validateBerthAssignment({
      berth: targetBerth,
      vessel: targetVessel,
      arrivalDraftMeters: Number(arrivalDraftMeters),
      windowStartIso: etaIso,
      windowEndIso: etdIso,
      existingPortCalls: portCalls,
      ignorePortCallId: editingCall?.id,
    });
  }, [
    isFormOpen,
    berthId,
    vesselId,
    etaLocal,
    etdLocal,
    arrivalDraftMeters,
    berths,
    vessels,
    portCalls,
    editingCall,
  ]);

  const openCreateModal = () => {
    setEditingCall(null);
    setFormErrors([]);
    setSubmitError(null);
    const firstVessel = vessels[0];
    const firstTerm = terminals[0];
    setVesselId(firstVessel?.id ?? '');
    const matchingVoy = voyages.find((voy) => voy.vesselId === firstVessel?.id);
    setVoyageId(matchingVoy?.id ?? voyages[0]?.id ?? '');
    setTerminalId(firstTerm?.id ?? '');
    setBerthId('');
    setAgentOrgId(agentOrgs[0]?.id ?? '');
    setStatus('scheduled');
    const in6h = new Date(Date.now() + 6 * 3600_000).toISOString();
    const in30h = new Date(Date.now() + 30 * 3600_000).toISOString();
    setEtaLocal(toDatetimeLocalValue(in6h));
    setEtdLocal(toDatetimeLocalValue(in30h));
    setArrivalDraftMeters(String(firstVessel?.maxDraftMeters ?? 11.5));
    setTugsAssigned('2');
    setPurpose('discharge_and_load');
    setNotes('');
    setIsFormOpen(true);
  };

  const openEditModal = (pc: PortCall) => {
    setEditingCall(pc);
    setFormErrors([]);
    setSubmitError(null);
    setVesselId(pc.vesselId);
    setVoyageId(pc.voyageId);
    setTerminalId(pc.terminalId);
    setBerthId(pc.berthId ?? '');
    setAgentOrgId(pc.agentOrgId);
    setStatus(pc.status);
    setEtaLocal(toDatetimeLocalValue(pc.eta));
    setEtdLocal(toDatetimeLocalValue(pc.etd));
    setArrivalDraftMeters(String(pc.arrivalDraftMeters));
    setTugsAssigned(String(pc.tugsAssigned));
    setPurpose(pc.purpose);
    setNotes(pc.notes ?? '');
    setIsFormOpen(true);
  };

  const handleSavePortCall = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const vessel = vessels.find((v) => v.id === vesselId);
    const terminal = terminals.find((t) => t.id === terminalId);
    if (!vessel || !terminal) {
      setSubmitError(localize('Vessel and terminal are required.', 'السفينة والمحطة مطلوبتان.'));
      return;
    }

    const etaIso = fromDatetimeLocalToAdenIso(etaLocal);
    const etdIso = fromDatetimeLocalToAdenIso(etdLocal);
    if (!etaIso || !etdIso || new Date(etdIso).getTime() <= new Date(etaIso).getTime()) {
      setFormErrors([
        {
          code: 'WINDOW_INVALID',
          en: 'ETD must be later than ETA.',
          ar: 'يجب أن يكون موعد المغادرة المتوقع بعد موعد الوصول.',
        },
      ]);
      return;
    }

    const selectedBerth = berthId ? berths.find((b) => b.id === berthId) : undefined;
    if (selectedBerth && status !== 'cancelled' && status !== 'departed') {
      const check = validateBerthAssignment({
        berth: selectedBerth,
        vessel,
        arrivalDraftMeters: Number(arrivalDraftMeters),
        windowStartIso: etaIso,
        windowEndIso: etdIso,
        existingPortCalls: portCalls,
        ignorePortCallId: editingCall?.id,
      });
      if (!check.valid) {
        setFormErrors(check.errors);
        return;
      }
    }

    setFormErrors([]);
    setIsSaving(true);
    const now = new Date().toISOString();
    const voyage = voyages.find((voy) => voy.id === voyageId);
    const agent = agentOrgs.find((o) => o.id === agentOrgId);

    try {
      const isAlongside =
        status === 'berthed' ||
        status === 'working_cargo' ||
        status === 'completed' ||
        status === 'ready_to_sail';
      const isArrived =
        isAlongside || status === 'arrived' || status === 'anchored' || status === 'piloting_in';

      const payloadPatch: Partial<PortCall> = {
        vesselId: vessel.id,
        vesselName: vessel.name,
        vesselType: vessel.type,
        imoNumber: vessel.imoNumber,
        voyageId: voyage?.id ?? editingCall?.voyageId ?? 'voy-unlinked',
        voyageNumber: voyage?.voyageNumber ?? editingCall?.voyageNumber ?? 'ADEN-CALL',
        terminalId: terminal.id,
        terminalCode: terminal.code,
        berthId: selectedBerth?.id,
        berthCode: selectedBerth?.code,
        agentOrgId: agent?.id ?? editingCall?.agentOrgId ?? 'org-aden-maritime',
        agentNameEn: agent?.nameEn ?? editingCall?.agentNameEn ?? 'Aden Maritime Shipping Agencies',
        agentNameAr: agent?.nameAr ?? editingCall?.agentNameAr ?? 'التوكيلات الملاحية عدن',
        status,
        eta: etaIso,
        etd: etdIso,
        ata: isArrived ? (editingCall?.ata ?? now) : editingCall?.ata,
        atb: isAlongside ? (editingCall?.atb ?? now) : editingCall?.atb,
        atd: status === 'departed' ? (editingCall?.atd ?? now) : editingCall?.atd,
        arrivalDraftMeters: Number(arrivalDraftMeters) || vessel.maxDraftMeters,
        tugsAssigned: Number(tugsAssigned) || 2,
        purpose,
        notes: notes.trim() || undefined,
        updatedAt: now,
        updatedBy: user.uid,
      };

      let savedCall: PortCall;
      if (editingCall) {
        savedCall = await portCallsService.update(editingCall.id, payloadPatch, session);
        setPortCalls((prev) => prev.map((c) => (c.id === savedCall.id ? savedCall : c)));
      } else {
        const newCall: PortCall = {
          id: `pc-${Date.now().toString().slice(-6)}`,
          callReference: `PC-2026-${Math.floor(1000 + Math.random() * 8999)}`,
          cargoToDischargeMt: 12000,
          cargoToLoadMt: 3200,
          containersToDischarge: 640,
          containersToLoad: 210,
          pilotRequired: true,
          isPublicSchedule: true,
          createdAt: now,
          createdBy: user.uid,
          isSimulated: true,
          ...(payloadPatch as Omit<
            PortCall,
            | 'id'
            | 'callReference'
            | 'cargoToDischargeMt'
            | 'cargoToLoadMt'
            | 'containersToDischarge'
            | 'containersToLoad'
            | 'pilotRequired'
            | 'createdAt'
            | 'isSimulated'
          >),
        };
        savedCall = await portCallsService.create(newCall, session);
        setPortCalls((prev) => [savedCall, ...prev]);
      }

      // Sync berth occupancy cleanly
      if (selectedBerth) {
        const nextBerthStatus =
          status === 'departed' || status === 'cancelled'
            ? 'available'
            : isAlongside
              ? 'occupied'
              : 'reserved';
        const updatedBerth = await berthsService.update(
          selectedBerth.id,
          {
            status: nextBerthStatus,
            currentPortCallId:
              nextBerthStatus === 'available' ? undefined : savedCall.id,
            currentVesselName:
              nextBerthStatus === 'available' ? undefined : savedCall.vesselName,
            nextAvailableAt:
              nextBerthStatus === 'available' ? undefined : savedCall.etd,
            updatedAt: now,
          },
          session
        );
        setBerths((prev) =>
          prev.map((b) => (b.id === updatedBerth.id ? updatedBerth : b))
        );
      }

      await auditService.logActivity(
        {
          actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
          action: editingCall ? 'status_change' : 'create',
          entityType: 'port_call',
          entityId: savedCall.id,
          entityReference: savedCall.callReference,
          summaryEn: `${editingCall ? 'Updated' : 'Created'} port call ${savedCall.callReference} (${savedCall.vesselName} · ${savedCall.status}${savedCall.berthCode ? ` @ ${savedCall.berthCode}` : ''}).`,
          summaryAr: `${editingCall ? 'تحديث' : 'إنشاء'} طلب الرسو ${savedCall.callReference} (${savedCall.vesselName} · ${savedCall.status}).`,
        },
        session
      );

      setIsFormOpen(false);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : localize('Unable to save port call.', 'تعذر حفظ طلب الرسو.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleAppendPilotageLog = async (e: FormEvent) => {
    e.preventDefault();
    if (!pilotageCall) return;
    setIsAddingPilotLog(true);

    const existingLogs = getSeedPilotageLogsForPortCall(pilotageCall);
    const now = new Date().toISOString();
    const newEntry: PilotageLogEntry = {
      id: `pil-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      timestamp: now,
      eventType: pilotEventType,
      pilotName: pilotName.trim() || 'Capt. Salem Ba-Haroon',
      tugBoats: tugBoats.trim() || `${pilotageCall.tugsAssigned} Harbor Tugs`,
      draftObservedMeters: pilotageCall.arrivalDraftMeters,
      windKnots: Number(windKnots) || 10,
      notesEn:
        pilotNotesEn.trim() ||
        `${getPilotageEventLabel(pilotEventType, (en) => en)} logged for ${pilotageCall.vesselName} (Sim).`,
      notesAr:
        pilotNotesAr.trim() ||
        pilotNotesEn.trim() ||
        `تسجيل حركة الإرشاد (${getPilotageEventLabel(pilotEventType, (_en, ar) => ar)}) للسفينة ${pilotageCall.vesselName}.`,
    };

    const nextLogs = [newEntry, ...existingLogs];
    try {
      const updated = await portCallsService.update(
        pilotageCall.id,
        {
          pilotageLogs: nextLogs,
          updatedAt: now,
          updatedBy: user.uid,
        },
        session
      );
      setPortCalls((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setPilotageCall(updated);
      setPilotNotesEn('');
      setPilotNotesAr('');

      await auditService.logActivity(
        {
          actorName: locale === 'ar' ? user.fullNameAr : user.fullNameEn,
          action: 'update',
          entityType: 'port_call',
          entityId: updated.id,
          entityReference: updated.callReference,
          summaryEn: `Logged simulated pilotage event (${pilotEventType}) for ${updated.callReference}.`,
          summaryAr: `تسجيل حركة إرشاد بحري (${pilotEventType}) لطلب الرسو ${updated.callReference}.`,
        },
        session
      );
    } finally {
      setIsAddingPilotLog(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {localize('Port Calls & Pilotage Operations', 'طلبات الرسو وعمليات الإرشاد البحري')}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {localize(
              'Berth allocations, harbor operational states, tug assignments, and simulated pilotage event logs',
              'تخصيص الأرصفة وحالات التشغيل في الميناء وتوزيع القاطرات وسجلات الإرشاد المحاكاة'
            )}
            {' · '}
            <span className="font-mono tabular-nums text-foreground">
              {filteredCalls.length}
            </span>{' '}
            {localize('calls', 'طلب رسو')}
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{localize('New Port Call', 'طلب رسو جديد')}</span>
          </button>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="space-y-3 rounded-lg border border-border bg-card p-3.5">
        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={localize(
              'Search call ref, vessel, IMO, berth, or agent...',
              'ابحث بمرجع الرسو أو السفينة أو الرصيف أو الوكيل...'
            )}
            className="w-full rounded-md border border-input bg-background py-2 ps-9 pe-3 text-xs text-foreground focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={cn(
              'rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
              statusFilter === 'all'
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/60 text-muted-foreground hover:text-foreground'
            )}
          >
            {localize('All Statuses', 'كل الحالات')}
          </button>
          {PORT_CALL_STATUS_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setStatusFilter(opt.value)}
              className={cn(
                'rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                statusFilter === opt.value
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted/60 text-muted-foreground hover:text-foreground'
              )}
            >
              {localize(opt.labelEn, opt.labelAr)}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-foreground">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-start text-xs">
            <thead>
              <tr className="whitespace-nowrap border-b border-border bg-muted/40 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 text-start">{localize('Call Reference', 'مرجع الرسو')}</th>
                <th className="px-3 py-3 text-start">{localize('Vessel & Voyage', 'السفينة والرحلة')}</th>
                <th className="px-3 py-3 text-start">{localize('Terminal / Berth', 'المحطة / الرصيف')}</th>
                <th className="px-3 py-3 text-start">{localize('Window (ETA → ETD AST)', 'النطاق الزمني')}</th>
                <th className="px-3 py-3 text-start">{localize('Draft & Tugs', 'الغاطس والقاطرات')}</th>
                <th className="px-3 py-3 text-start">{localize('Status', 'الحالة')}</th>
                <th className="px-4 py-3 text-end">{localize('Operations', 'العمليات')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={7} className="px-4 py-3.5">
                      <div className="h-4 w-full animate-pulse rounded bg-muted/60" />
                    </td>
                  </tr>
                ))
              ) : filteredCalls.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                    {localize('No port calls match the selected status.', 'لا توجد طلبات رسو مطابقة.')}
                  </td>
                </tr>
              ) : (
                filteredCalls.map((pc) => {
                  const m = getPortCallStatusMeta(pc.status, localize);
                  const Icon = m.icon;

                  return (
                    <tr key={pc.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3">
                        <div className="font-mono font-semibold text-foreground" dir="ltr">
                          {pc.callReference}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          {localize(pc.agentNameEn, pc.agentNameAr)}
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        <Link
                          to={`/vessels/${pc.vesselId}`}
                          className="font-medium text-foreground hover:text-primary"
                        >
                          {pc.vesselName}
                        </Link>
                        <div className="mt-0.5 font-mono text-[11px] text-muted-foreground" dir="ltr">
                          {pc.voyageNumber} · IMO {pc.imoNumber}
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        <div className="font-mono font-medium text-foreground" dir="ltr">
                          {pc.terminalCode}
                          {pc.berthCode ? ` · ${pc.berthCode}` : ''}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          {pc.berthCode
                            ? localize('Berth Allocated', 'تم تخصيص الرصيف')
                            : localize('Anchorage / Pending Berth', 'بانتظار تخصيص رصيف')}
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        <div className="font-mono tabular-nums text-foreground" dir="ltr">
                          {formatAstDateTime(pc.eta)}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
                          → {formatAstDateTime(pc.etd)}
                        </div>
                      </td>

                      <td className="px-3 py-3 font-mono tabular-nums text-foreground" dir="ltr">
                        {pc.arrivalDraftMeters.toFixed(1)} m · {pc.tugsAssigned} {localize('tugs', 'قاطرات')}
                      </td>

                      <td className="px-3 py-3">
                        <span className={cn('inline-flex items-center gap-1.5 font-medium', m.colorClass)}>
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{m.label}</span>
                        </span>
                      </td>

                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPilotageCall(pc)}
                            className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-primary/50 hover:text-primary"
                          >
                            <Compass className="h-3 w-3" aria-hidden="true" />
                            <span>{localize('Pilotage Log', 'سجل الإرشاد')}</span>
                          </button>

                          {canUpdate && (
                            <button
                              type="button"
                              onClick={() => openEditModal(pc)}
                              aria-label={localize(`Edit ${pc.callReference}`, `تعديل ${pc.callReference}`)}
                              className="rounded-md border border-border bg-background p-1.5 text-muted-foreground hover:text-foreground"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                            </button>
                          )}

                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeletingCall(pc)}
                              aria-label={localize(`Delete ${pc.callReference}`, `حذف ${pc.callReference}`)}
                              title={localize('Delete Port Call (Super Admin)', 'حذف طلب الرسو (مدير النظام الأعلى)')}
                              className="rounded-md border border-status-critical/35 bg-status-critical/10 p-1.5 text-status-critical hover:bg-status-critical/20"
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
      </div>

      {/* Create / Edit Port Call Modal (with Berth Validation) */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="port-call-modal-title"
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-border bg-card shadow-2xl"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-card px-5 py-4">
              <div className="flex items-center gap-2">
                <Anchor className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2 id="port-call-modal-title" className="text-sm font-semibold text-foreground">
                  {editingCall
                    ? localize(`Manage Port Call ${editingCall.callReference}`, `إدارة طلب الرسو ${editingCall.callReference}`)
                    : localize('Register Port Call & Berth Slot', 'تسجيل طلب رسو وتخصيص رصيف')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                aria-label={localize('Close modal', 'إغلاق')}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSavePortCall} className="space-y-4 p-5 text-xs">
              {(formErrors.length > 0 || submitError || (liveBerthValidation && !liveBerthValidation.valid)) && (
                <div
                  role="alert"
                  className="rounded-md border border-destructive/40 bg-destructive/10 p-3.5 text-foreground"
                >
                  <div className="mb-1.5 flex items-center gap-2 font-semibold text-status-critical">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {localize(
                        'Berth Safety & Schedule Validation',
                        'تحقق السلامة الهندسية والجدول الزمني للرصيف'
                      )}
                    </span>
                  </div>
                  <ul className="list-disc space-y-1 ps-5">
                    {submitError && <li>{submitError}</li>}
                    {(formErrors.length > 0 ? formErrors : liveBerthValidation?.errors ?? []).map((err) => (
                      <li key={err.code}>{localize(err.en, err.ar)}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Vessel *', 'السفينة *')}
                  </label>
                  <select
                    value={vesselId}
                    onChange={(e) => {
                      setVesselId(e.target.value);
                      const v = vessels.find((item) => item.id === e.target.value);
                      if (v) setArrivalDraftMeters(String(v.maxDraftMeters));
                    }}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                  >
                    {vessels.map((v) => (
                      <option key={v.id} value={v.id}>
                        {locale === 'ar' ? (v.nameAr ?? v.name) : v.name} (LOA {v.lengthOverallMeters}m · Draft {v.maxDraftMeters}m)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Linked Voyage', 'الرحلة المرتبطة')}
                  </label>
                  <select
                    value={voyageId}
                    onChange={(e) => setVoyageId(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="">{localize('— Standalone Call —', '— طلب مستقل —')}</option>
                    {voyages.map((voy) => (
                      <option key={voy.id} value={voy.id}>
                        {voy.voyageNumber} · {voy.vesselName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Terminal *', 'المحطة *')}
                  </label>
                  <select
                    value={terminalId}
                    onChange={(e) => {
                      setTerminalId(e.target.value);
                      setBerthId('');
                    }}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                  >
                    {terminals.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code} · {localize(t.nameEn, t.nameAr)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Assigned Berth (Validated)', 'الرصيف المخصص (خاضع للتحقق)')}
                  </label>
                  <select
                    value={berthId}
                    onChange={(e) => setBerthId(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="">{localize('— Anchorage / Unassigned —', '— بالمخطاف / غير مخصص —')}</option>
                    {berths
                      .filter((b) => !terminalId || b.terminalId === terminalId)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code} (Max LOA {b.maxLoaMeters}m · Draft {b.maxDraftMeters}m)
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Operational Status', 'الحالة التشغيلية')}
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as PortCallStatus)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                  >
                    {PORT_CALL_STATUS_FILTER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {localize(opt.labelEn, opt.labelAr)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('Shipping Agent', 'الوكيل الملاحي')}
                  </label>
                  <select
                    value={agentOrgId}
                    onChange={(e) => setAgentOrgId(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                  >
                    {agentOrgs.map((org) => (
                      <option key={org.id} value={org.id}>
                        {localize(org.nameEn, org.nameAr)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {localize('ETA Aden (AST) *', 'الوصول المتوقع ETA (عدن) *')}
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
                    {localize('ETD Aden (AST) *', 'المغادرة المتوقعة ETD (عدن) *')}
                  </label>
                  <input
                    type="datetime-local"
                    dir="ltr"
                    value={etdLocal}
                    onChange={(e) => setEtdLocal(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-foreground focus:border-primary focus:outline-none"
                  />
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
                    {localize('Tugs Assigned', 'عدد القاطرات')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="6"
                    dir="ltr"
                    value={tugsAssigned}
                    onChange={(e) => setTugsAssigned(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono tabular-nums text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-muted-foreground">
                  {localize('Operational Remarks', 'ملاحظات التشغيل')}
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="rounded-md border border-border bg-background px-3.5 py-2 font-medium text-foreground hover:bg-muted"
                >
                  {localize('Cancel', 'إلغاء')}
                </button>
                <button
                  type="submit"
                  disabled={isSaving || Boolean(liveBerthValidation && !liveBerthValidation.valid)}
                  className="rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {isSaving
                    ? localize('Saving...', 'جارٍ الحفظ...')
                    : localize('Save Port Call', 'حفظ طلب الرسو')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Simulated Pilotage Logs Slide-Over Drawer */}
      {pilotageCall && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[1px]">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pilotage-drawer-title"
            className="flex h-full w-full max-w-lg flex-col border-s border-border bg-card shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-border px-5 py-4">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-medium text-primary">
                  <Ship className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="font-mono" dir="ltr">{pilotageCall.callReference}</span>
                  <span>·</span>
                  <span>{localize('Simulated Pilotage Log', 'سجل الإرشاد البحري (محاكاة)')}</span>
                </div>
                <h2 id="pilotage-drawer-title" className="mt-1 text-base font-semibold text-foreground">
                  {pilotageCall.vesselName}
                </h2>
                <p className="text-xs text-muted-foreground">
                  <span className="font-mono" dir="ltr">
                    {pilotageCall.terminalCode}
                    {pilotageCall.berthCode ? ` · ${pilotageCall.berthCode}` : ''}
                  </span>
                  {' · '}
                  {localize('Draft', 'الغاطس')}:{' '}
                  <span className="font-mono" dir="ltr">
                    {pilotageCall.arrivalDraftMeters.toFixed(1)} m
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPilotageCall(null)}
                aria-label={localize('Close pilotage log', 'إغلاق سجل الإرشاد')}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
              {canUpdate && (
                <form
                  onSubmit={handleAppendPilotageLog}
                  className="space-y-3 rounded-lg border border-border bg-muted/25 p-4"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {localize('Record Simulated Pilotage Event', 'تسجيل حركة إرشاد جديدة')}
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-muted-foreground">
                        {localize('Milestone Event', 'نوع الحركة')}
                      </label>
                      <select
                        value={pilotEventType}
                        onChange={(e) =>
                          setPilotEventType(e.target.value as PilotageLogEntry['eventType'])
                        }
                        className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
                      >
                        {PILOTAGE_EVENT_TYPES.map((ev) => (
                          <option key={ev} value={ev}>
                            {getPilotageEventLabel(ev, localize)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-muted-foreground">
                        {localize('Marine Pilot', 'المرشد البحري')}
                      </label>
                      <input
                        type="text"
                        value={pilotName}
                        onChange={(e) => setPilotName(e.target.value)}
                        className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-muted-foreground">
                        {localize('Assigned Tugs', 'القاطرات المشاركة')}
                      </label>
                      <input
                        type="text"
                        value={tugBoats}
                        onChange={(e) => setTugBoats(e.target.value)}
                        className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-muted-foreground">
                        {localize('Wind (knots)', 'سرعة الرياح (عقدة)')}
                      </label>
                      <input
                        type="number"
                        dir="ltr"
                        value={windKnots}
                        onChange={(e) => setWindKnots(e.target.value)}
                        className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 font-mono text-xs text-foreground"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-muted-foreground">
                      {localize('Bridge / Control Notes (EN)', 'ملاحظات المراقبة البحرية')}
                    </label>
                    <input
                      type="text"
                      value={pilotNotesEn}
                      onChange={(e) => setPilotNotesEn(e.target.value)}
                      placeholder={localize(
                        'e.g., Pilot boarded at fairway buoy; tug escort steady...',
                        'مثال: صعود المرشد عند عوامة المدخل ومرافقة القاطرات...'
                      )}
                      className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isAddingPilotLog}
                      className="rounded-md bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                    >
                      {isAddingPilotLog
                        ? localize('Logging...', 'جارٍ التسجيل...')
                        : localize('Add Pilotage Entry', 'إضافة للسجل')}
                    </button>
                  </div>
                </form>
              )}

              <div>
                <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {localize('Chronological Pilotage Timeline (AST)', 'التسلسل الزمني لحركات الإرشاد')}
                </p>
                <ol className="space-y-3 border-s border-border ps-4">
                  {getSeedPilotageLogsForPortCall(pilotageCall).map((entry) => (
                    <li key={entry.id} className="relative rounded-md border border-border bg-background p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">
                          {getPilotageEventLabel(entry.eventType, localize)}
                        </span>
                        <time className="font-mono text-[11px] tabular-nums text-primary" dir="ltr">
                          {formatAstDateTime(entry.timestamp)}
                        </time>
                      </div>
                      <p className="mt-1 text-foreground">
                        {localize(entry.notesEn, entry.notesAr)}
                      </p>
                      <div className="mt-1.5 text-[11px] text-muted-foreground">
                        {entry.pilotName} · {entry.tugBoats}
                        {entry.windKnots !== undefined ? ` · ${entry.windKnots} kn` : ''}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>
      )}

      {isSuperAdmin && (
        <DeleteConfirmModal
          isOpen={Boolean(deletingCall)}
          titleEn="Delete Port Call / Berth Assignment"
          titleAr="حذف طلب الرسو / تخصيص الرصيف"
          itemLabel={
            deletingCall
              ? `${deletingCall.callReference} — ${deletingCall.vesselName}`
              : ''
          }
          itemReference={
            deletingCall
              ? `${deletingCall.terminalCode}${deletingCall.berthCode ? ` · ${deletingCall.berthCode}` : ''}`
              : undefined
          }
          consequenceEn="If a berth is currently assigned to this call, it will be released to available and any linked container port-call references will be cleanly unlinked."
          consequenceAr="في حال وجود رصيف مخصص لهذا الطلب، سيتم تحريره إلى حالة متاح وفك ارتباط مراجع الحاويات بأمان."
          onClose={() => setDeletingCall(null)}
          onConfirm={async () => {
            if (!deletingCall) return;
            const actorName = locale === 'ar' ? user.fullNameAr : user.fullNameEn;
            const res = await deleteService.deletePortCall(deletingCall, session, actorName);
            await loadData();
            if (pilotageCall?.id === deletingCall.id) {
              setPilotageCall(null);
            }
            showToast({
              title: localize('Port Call Deleted', 'تم حذف طلب الرسو'),
              description: localize(res.summaryEn, res.summaryAr),
              variant: 'success',
            });
          }}
        />
      )}
    </div>
  );
}
