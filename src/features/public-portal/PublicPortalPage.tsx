import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Anchor,
  Building2,
  CheckCircle2,
  Clock,
  Compass,
  Lock,
  MapPin,
  Search,
  Ship,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { getRoleDefinition } from '../../lib/rbac/permissions';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import {
  berthsService,
  cargoItemsService,
  clearanceWorkflowsService,
  containersService,
  manifestsService,
  portCallsService,
  publicTrackingService,
  shipmentsService,
  terminalsService,
  vesselsService,
  voyagesService,
} from '../../services';
import type {
  Berth,
  CargoItem,
  ClearanceWorkflow,
  Container,
  Manifest,
  PortCall,
  PublicTrackingRecord,
  Shipment,
  Terminal,
  Vessel,
  Voyage,
} from '../../types/database';
import {
  resolveTrackingLookup,
  sanitizeTrackingResultForPublic,
} from '../cargo/cargoLogic';
import { MaritimeMap } from '../cargo/MaritimeMap';
import { formatAstDateTime, getPortCallStatusMeta } from '../maritime/maritimeFormatters';

const QUICK_PUBLIC_CODES = ['BL-MSK-ADN-260884', 'MSCU4829104', 'CMAU9102847', 'ADN-PC-2602'];

export function PublicPortalPage() {
  const { localize, locale } = useLocale();
  const { role, user } = useAuth();
  const roleDef = getRoleDefinition(role);

  const [queryInput, setQueryInput] = useState('BL-MSK-ADN-260884');
  const [activeQuery, setActiveQuery] = useState('BL-MSK-ADN-260884');

  const [terminals, setTerminals] = useState<Terminal[]>([]);
  const [berths, setBerths] = useState<Berth[]>([]);
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [voyages, setVoyages] = useState<Voyage[]>([]);
  const [portCalls, setPortCalls] = useState<PortCall[]>([]);
  const [publicTracking, setPublicTracking] = useState<PublicTrackingRecord[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);
  const [manifests, setManifests] = useState<Manifest[]>([]);
  const [cargoItems, setCargoItems] = useState<CargoItem[]>([]);
  const [clearanceWorkflows, setClearanceWorkflows] = useState<ClearanceWorkflow[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const session: RlsSessionContext = useMemo(
    () => ({ role, userId: user.uid, organizationId: user.organizationId }),
    [role, user.uid, user.organizationId]
  );

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      // Strictly query only RLS-permitted collections based on active role
      const [termRes, brtRes, vslRes, voyRes, pcRes, pubRes] = await Promise.all([
        terminalsService.list({ session, pageSize: 50 }),
        berthsService.list({ session, pageSize: 50 }),
        vesselsService.list({ session, pageSize: 100 }),
        voyagesService.list({ session, pageSize: 100 }),
        portCallsService.list({ session, pageSize: 100 }),
        publicTrackingService.list({ session, pageSize: 100 }),
      ]);

      setTerminals(termRes.items.filter((t) => t.isPublicSchedule !== false));
      setBerths(brtRes.items.filter((b) => b.isPublicSchedule !== false));
      setVessels(vslRes.items.filter((v) => v.isPublicSchedule !== false));
      setVoyages(voyRes.items.filter((v) => v.isPublicSchedule !== false));
      setPortCalls(pcRes.items.filter((pc) => pc.isPublicSchedule !== false));
      setPublicTracking(pubRes.items.filter((p) => p.publicTrackingApproved));

      if (roleDef.isInternalStaff) {
        const [shpRes, cntRes, mnfRes, crgRes, clrRes] = await Promise.all([
          shipmentsService.list({ session, pageSize: 150 }),
          containersService.list({ session, pageSize: 150 }),
          manifestsService.list({ session, pageSize: 100 }),
          cargoItemsService.list({ session, pageSize: 150 }),
          clearanceWorkflowsService.list({ session, pageSize: 100 }),
        ]);
        setShipments(shpRes.items);
        setContainers(cntRes.items);
        setManifests(mnfRes.items);
        setCargoItems(crgRes.items);
        setClearanceWorkflows(clrRes.items);
      } else {
        // Strictly empty private lists on public portal for non-staff
        setShipments([]);
        setContainers([]);
        setManifests([]);
        setCargoItems([]);
        setClearanceWorkflows([]);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load public schedule.', 'تعذر تحميل الجدول البحري العام.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [session, roleDef.isInternalStaff, localize]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Public-safe tracking resolution (always strips commercial/trader PII)
  const publicLookupSummary = useMemo(() => {
    const raw = resolveTrackingLookup(
      activeQuery,
      {
        shipments,
        containers,
        manifests,
        cargoItems,
        portCalls,
        voyages,
        vessels,
        terminals,
        berths,
        clearanceWorkflows,
        publicTracking,
      },
      { isPublicSafe: true }
    );
    if (!raw) return null;
    // Also ensure unapproved tracking codes don't leak even if an internal user previews /portal
    if (raw.publicRecord && !raw.publicRecord.publicTrackingApproved) {
      return null;
    }
    return sanitizeTrackingResultForPublic(raw);
  }, [
    activeQuery,
    shipments,
    containers,
    manifests,
    cargoItems,
    portCalls,
    voyages,
    vessels,
    terminals,
    berths,
    clearanceWorkflows,
    publicTracking,
  ]);

  const handleLookupSubmit = (e: FormEvent) => {
    e.preventDefault();
    setActiveQuery(queryInput.trim());
  };

  const availableBerthsCount = berths.filter((b) => b.status === 'available').length;
  const activeVesselsCount = vessels.filter((v) => v.status !== 'departed').length;

  return (
    <div className="space-y-8">
      {/* Editorial Public Portal Hero */}
      <section className="rounded-2xl border border-border bg-card p-6 sm:p-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{localize('Port of Aden · Public Information Portal (YEADE)', 'ميناء عدن · البوابة البحرية العامة')}</span>
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              {localize(
                'Public Vessel Schedule & Cargo Status Lookup',
                'جدول السفن المعلن والاستعلام العام عن الشحنات'
              )}
            </h1>

            <p className="max-w-2xl text-sm text-muted-foreground">
              {localize(
                'Access published berth schedules, terminal operational readiness, and privacy-masked container milestone tracking across the simulated Port of Aden network.',
                'استعرض مواعيد وصول ومغادرة السفن المعتمدة، وجاهزية المحطات والأرصفة، وتتبع مراحل الشحنات مع إخفاء كامل للبيانات التجارية الخاصة.'
              )}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 text-status-nominal">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                {localize(
                  'Commercial & Trader PII Masked by Policy',
                  'البيانات التجارية ومعلومات التجار محجوبة تلقائياً'
                )}
              </span>
              <span>·</span>
              <span>
                {localize(
                  'Fictional port simulation dataset',
                  'بيانات محاكاة افتراضية لميناء عدن'
                )}
              </span>
            </div>
          </div>

          {/* Public Lookup Form */}
          <div className="rounded-xl border border-border bg-background/70 p-5 lg:col-span-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {localize('Public Tracking Lookup', 'الاستعلام العام عن التتبع')}
            </h2>
            <form onSubmit={handleLookupSubmit} className="mt-3 flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  dir="ltr"
                  placeholder={localize('B/L, Container ISO, or Call Ref...', 'رقم البوليصة أو الحاوية أو الرحلة...')}
                  className="w-full rounded-lg border border-border bg-card py-2.5 pe-3 ps-8 font-mono text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <button
                type="submit"
                className="shrink-0 rounded-lg bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
              >
                {localize('Track', 'تتبع')}
              </button>
            </form>

            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-muted-foreground">{localize('Approved Samples:', 'أكواد معتمدة:')}</span>
              {QUICK_PUBLIC_CODES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    setQueryInput(code);
                    setActiveQuery(code);
                  }}
                  className={cn(
                    'rounded border px-2 py-0.5 font-mono transition-colors',
                    activeQuery.toUpperCase() === code
                      ? 'border-primary bg-primary/15 text-primary'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground'
                  )}
                  dir="ltr"
                >
                  {code}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-status-critical/40 bg-status-critical/10 px-4 py-3 text-xs text-status-critical">
          {error}
        </div>
      )}

      {/* Public Tracking Result Card */}
      <section className="rounded-xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <ShieldCheck className="h-4 w-4 text-primary" />
            {localize('Public Tracking Result', 'نتيجة الاستعلام العام')}
          </h2>
          <span className="font-mono text-xs text-muted-foreground" dir="ltr">
            {activeQuery}
          </span>
        </div>

        {publicLookupSummary ? (
          <div className="mt-4 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              <div className="rounded-lg border border-border bg-background/60 p-3.5">
                <span className="text-muted-foreground">{localize('Tracking Code', 'رمز التتبع')}</span>
                <p className="mt-1 font-mono text-sm font-bold text-primary" dir="ltr">
                  {publicLookupSummary.trackingCode}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-background/60 p-3.5">
                <span className="text-muted-foreground">{localize('Assigned Vessel', 'السفينة')}</span>
                <p className="mt-1 font-semibold text-foreground">{publicLookupSummary.vesselName}</p>
              </div>
              <div className="rounded-lg border border-border bg-background/60 p-3.5">
                <span className="text-muted-foreground">{localize('Terminal / Berth', 'المحطة والرصيف')}</span>
                <p className="mt-1 font-mono font-semibold text-foreground" dir="ltr">
                  {publicLookupSummary.terminalCode ?? 'YEADE'}
                  {publicLookupSummary.berthCode ? ` · ${publicLookupSummary.berthCode}` : ''}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-background/60 p-3.5">
                <span className="text-muted-foreground">{localize('Public Milestone Status', 'حالة المرحلة المعلنة')}</span>
                <p className="mt-1 font-semibold text-status-nominal">
                  {localize(publicLookupSummary.milestoneStatusEn, publicLookupSummary.milestoneStatusAr)}
                </p>
              </div>
            </div>

            {/* Sanitized Milestone Stepper */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-9">
              {publicLookupSummary.timeline.map((step) => (
                <div
                  key={step.stepNumber}
                  className={cn(
                    'rounded-lg border p-2.5 text-[11px]',
                    step.state === 'completed'
                      ? 'border-status-nominal/40 bg-status-nominal/10'
                      : step.state === 'active'
                        ? 'border-primary/50 bg-primary/10'
                        : step.state === 'hold'
                          ? 'border-status-warning/50 bg-status-warning/10'
                          : 'border-border bg-background/40 opacity-70'
                  )}
                >
                  <div className="flex items-center justify-between font-mono text-[10px]" dir="ltr">
                    <span>0{step.stepNumber}</span>
                    {step.state === 'completed' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-status-nominal" />
                    ) : (
                      <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                    )}
                  </div>
                  <p className="mt-1 font-semibold text-foreground">
                    {localize(step.titleEn, step.titleAr)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-muted-foreground">
            {localize(
              'No public tracking record found for this reference, or the record is restricted to internal clearance review.',
              'لم يتم العثور على سجل تتبع عام لهذا المرجع، أو أن الشحنة خاضعة للمراجعة الداخلية.'
            )}
          </div>
        )}
      </section>

      {/* Port of Aden Operational Summary */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{localize('Operational Terminals', 'المحطات التشغيلية')}</span>
            <Building2 className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground" dir="ltr">
            {terminals.length}
          </p>
          <div className="mt-2 space-y-1 text-[11px] text-muted-foreground">
            {terminals.map((t) => (
              <div key={t.id} className="flex items-center justify-between">
                <span>{localize(t.nameEn, t.nameAr)}</span>
                <span className="font-mono text-foreground" dir="ltr">
                  {t.currentUtilizationPercent}%
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{localize('Published Vessels in Corridor', 'السفن المعلنة في النطاق')}</span>
            <Ship className="h-4 w-4 text-status-info" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground" dir="ltr">
            {activeVesselsCount}
          </p>
          <p className="mt-2 text-[11px] text-muted-foreground">
            {localize('Approved public maritime calls calling at YEADE.', 'السفن المجدولة المعلنة والمتجهة إلى ميناء عدن.')}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{localize('Berths Available / Total', 'الأرصفة المتاحة / الإجمالي')}</span>
            <MapPin className="h-4 w-4 text-status-nominal" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground" dir="ltr">
            {availableBerthsCount} / {berths.length}
          </p>
          <p className="mt-2 text-[11px] text-muted-foreground">
            {localize('Deep-water container & multi-purpose quays.', 'أرصفة الحاويات والبضائع العامة.')}
          </p>
        </div>
      </section>

      {/* Public Maritime Simulation Map (Protected Public-Safe View) */}
      <MaritimeMap
        terminals={terminals}
        berths={berths}
        vessels={vessels}
        voyages={voyages}
        portCalls={portCalls}
        isPublicSafe
      />

      {/* Public Vessel Arrival & Departure Schedule */}
      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Anchor className="h-4 w-4 text-primary" />
            {localize('Published Vessel Arrival & Departure Schedule', 'الجدول العام لوصول ومغادرة السفن')}
          </h2>
          <span className="font-mono text-xs text-muted-foreground" dir="ltr">
            {portCalls.length} {localize('calls', 'رحلات')}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-border bg-secondary/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 text-start">{localize('Call Ref', 'مرجع الرحلة')}</th>
                <th className="px-4 py-3 text-start">{localize('Vessel Name', 'اسم السفينة')}</th>
                <th className="px-4 py-3 text-start">{localize('IMO', 'IMO')}</th>
                <th className="px-4 py-3 text-start">{localize('Terminal / Berth', 'المحطة / الرصيف')}</th>
                <th className="px-4 py-3 text-start">{localize('ETA (AST)', 'الوصول المتوقع')}</th>
                <th className="px-4 py-3 text-start">{localize('ETD (AST)', 'المغادرة المتوقعة')}</th>
                <th className="px-4 py-3 text-start">{localize('Status', 'الحالة')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                    {localize('Loading public vessel schedule...', 'جاري تحميل جدول السفن العام...')}
                  </td>
                </tr>
              ) : portCalls.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                    {localize('No published port calls available.', 'لا توجد رحلات معلنة حالياً.')}
                  </td>
                </tr>
              ) : (
                portCalls.map((pc) => {
                  const statusMeta = getPortCallStatusMeta(pc.status, localize);
                  return (
                    <tr key={pc.id} className="hover:bg-secondary/40">
                      <td className="px-4 py-3 font-mono font-semibold text-primary" dir="ltr">
                        {pc.callReference}
                      </td>
                      <td className="px-4 py-3 font-semibold text-foreground">{pc.vesselName}</td>
                      <td className="px-4 py-3 font-mono text-muted-foreground" dir="ltr">
                        {pc.imoNumber}
                      </td>
                      <td className="px-4 py-3 font-mono text-foreground" dir="ltr">
                        {pc.terminalCode}
                        {pc.berthCode ? ` · ${pc.berthCode}` : ''}
                      </td>
                      <td className="px-4 py-3 font-mono text-foreground" dir="ltr">
                        {formatAstDateTime(pc.eta)}
                      </td>
                      <td className="px-4 py-3 font-mono text-muted-foreground" dir="ltr">
                        {formatAstDateTime(pc.etd)}
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn('font-medium', statusMeta.colorClass)}>
                          {statusMeta.label}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
