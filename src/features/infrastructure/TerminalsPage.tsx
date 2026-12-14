import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Anchor, Box, Building2, Compass } from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import {
  berthsService,
  portCallsService,
  terminalsService,
  vesselsService,
} from '../../services';
import type { Berth, PortCall, Terminal, Vessel } from '../../types/database';
import {
  getOperationalStatusMeta,
  getTerminalTypeLabel,
} from '../maritime/maritimeFormatters';
import { BerthAssignmentModal } from './BerthAssignmentModal';
import { BerthVisualGrid } from './BerthVisualGrid';
import { PortYard3DVisualizerDrawer } from './yard3d/PortYard3DVisualizerDrawer';

export function TerminalsPage() {
  const { localize } = useLocale();
  const { role, user, can } = useAuth();

  const [terminals, setTerminals] = useState<Terminal[]>([]);
  const [berths, setBerths] = useState<Berth[]>([]);
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [portCalls, setPortCalls] = useState<PortCall[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchParams] = useSearchParams();
  const highlightedTerminal = (
    searchParams.get('terminal') ?? searchParams.get('search') ?? ''
  ).trim().toUpperCase();
  const [assignBerth, setAssignBerth] = useState<Berth | null>(null);
  const [yard3DZone, setYard3DZone] = useState<string | null>(null);

  const session: RlsSessionContext = useMemo(
    () => ({
      role,
      userId: user.uid,
      organizationId: user.organizationId,
    }),
    [role, user.uid, user.organizationId]
  );

  const canAssign = can('vessels', 'update') && can('infrastructure', 'update');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [tRes, bRes, vRes, pcRes] = await Promise.all([
        terminalsService.list({ session, pageSize: 100 }),
        berthsService.list({ session, pageSize: 100 }),
        vesselsService.list({ session, pageSize: 100 }),
        portCallsService.list({ session, pageSize: 100 }),
      ]);
      setTerminals(tRes.items);
      setBerths(bRes.items);
      setVessels(vRes.items);
      setPortCalls(pcRes.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load port terminals.', 'تعذر تحميل بيانات المحطات.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [session, localize]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleAssigned = (updatedBerth: Berth, savedCall: PortCall) => {
    setBerths((prev) => prev.map((b) => (b.id === updatedBerth.id ? updatedBerth : b)));
    setPortCalls((prev) => {
      const exists = prev.some((c) => c.id === savedCall.id);
      return exists
        ? prev.map((c) => (c.id === savedCall.id ? savedCall : c))
        : [savedCall, ...prev];
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {localize('Port Terminals & Quay Infrastructure', 'محطات الميناء والبنية التحتية للأرصفة')}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {localize(
              'Aden Container Terminal, Ma\'alla Multipurpose Terminal, and Oil Harbor operational capacity',
              'محطة عدن للحاويات ومحطة المعلا متعددة الأغراض وميناء الزيت والسعات التشغيلية'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="terminals-launch-3d-yard-btn"
            onClick={() => setYard3DZone('all')}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <Box className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{localize('Launch 3D Port Yard View', 'عرض ساحات الميناء ثلاثي الأبعاد')}</span>
          </button>

          <Link
            to="/berths"
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3.5 py-2 text-xs font-medium text-foreground hover:border-primary/50 hover:text-primary whitespace-nowrap shrink-0"
          >
            <Anchor className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>{localize('Open Berth Schedule Grid', 'عرض جدول الأرصفة الكامل')}</span>
          </Link>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-foreground">
          {error}
        </div>
      )}

      {/* Terminal Overview Cards */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {[1, 2, 3].map((k) => (
            <div key={k} className="h-44 animate-pulse rounded-lg border border-border bg-card" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {terminals.map((term) => {
            const stMeta = getOperationalStatusMeta(term.status, localize);
            const StIcon = stMeta.icon;
            const termBerths = berths.filter((b) => b.terminalId === term.id);
            const activeBerthsCount = termBerths.filter(
              (b) => b.status === 'occupied' || b.status === 'reserved'
            ).length;

            const isHighlighted =
              Boolean(highlightedTerminal) &&
              term.code.toUpperCase() === highlightedTerminal;

            return (
              <div
                key={term.id}
                className={cn(
                  'flex flex-col justify-between rounded-lg border bg-card p-5 transition-colors',
                  isHighlighted
                    ? 'border-primary ring-2 ring-primary/30'
                    : 'border-border'
                )}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-[11px] font-semibold text-primary">
                        <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="font-mono" dir="ltr">{term.code}</span>
                      </div>
                      <h2 className="mt-1 text-sm font-semibold text-foreground">
                        {localize(term.nameEn, term.nameAr)}
                      </h2>
                      <p className="text-[11px] text-muted-foreground">
                        {getTerminalTypeLabel(term.type, localize)}
                      </p>
                    </div>
                    <span className={cn('inline-flex items-center gap-1 text-xs font-medium', stMeta.colorClass)}>
                      <StIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{stMeta.label}</span>
                    </span>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                    {localize(term.descriptionEn, term.descriptionAr)}
                  </p>
                </div>

                <div className="mt-4 space-y-3 border-t border-border pt-3.5">
                  <div>
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground">
                        {localize('Quay Utilization', 'نسبة استغلال المحطة')}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-foreground" dir="ltr">
                        {term.currentUtilizationPercent}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${Math.min(100, term.currentUtilizationPercent)}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                    <div>
                      <div className="text-muted-foreground">{localize('Berths', 'الأرصفة')}</div>
                      <div className="font-mono font-semibold tabular-nums text-foreground" dir="ltr">
                        {activeBerthsCount}/{termBerths.length || term.totalBerths}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">{localize('Quay', 'الطول')}</div>
                      <div className="font-mono font-semibold tabular-nums text-foreground" dir="ltr">
                        {term.quayLengthMeters} m
                      </div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">{localize('Draft', 'الغاطس')}</div>
                      <div className="font-mono font-semibold tabular-nums text-foreground" dir="ltr">
                        {term.maxDraftMeters.toFixed(1)} m
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-muted-foreground" dir="ltr">
                      <Compass className="h-3 w-3 text-primary" aria-hidden="true" />
                      <span>
                        {term.coordinates.lat.toFixed(4)}° N, {term.coordinates.lng.toFixed(4)}° E
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setYard3DZone(term.code)}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary whitespace-nowrap shrink-0"
                    >
                      <Box className="h-3 w-3 text-primary" aria-hidden="true" />
                      <span>{localize('3D Yard', 'الساحة 3D')}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Interactive Berth Grid */}
      {!isLoading && (
        <div>
          <h2 className="mb-3 text-sm font-semibold text-foreground">
            {localize('Interactive Terminal & Berth Occupancy Grid', 'الشبكة التفاعلية لإشغال المحطات والأرصفة')}
          </h2>
          <BerthVisualGrid
            terminals={terminals}
            berths={berths}
            portCalls={portCalls}
            canAssign={canAssign}
            onAssignBerth={(b) => setAssignBerth(b)}
          />
        </div>
      )}

      <BerthAssignmentModal
        isOpen={Boolean(assignBerth)}
        initialBerth={assignBerth}
        berths={berths}
        vessels={vessels}
        portCalls={portCalls}
        onClose={() => setAssignBerth(null)}
        onAssigned={handleAssigned}
      />

      <PortYard3DVisualizerDrawer
        isOpen={Boolean(yard3DZone)}
        initialZoneKey={yard3DZone ?? 'all'}
        terminals={terminals}
        onClose={() => setYard3DZone(null)}
      />
    </div>
  );
}
