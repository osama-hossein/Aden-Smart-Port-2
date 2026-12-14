import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  ArrowRight,
  Box,
  CheckCircle2,
  Compass,
  Container as ContainerIcon,
  Crosshair,
  Droplets,
  Flame,
  Gauge,
  Layers,
  Lock,
  Move,
  Package,
  RotateCcw,
  Scale,
  Search,
  Ship,
  Snowflake,
  Wrench,
  Zap,
} from 'lucide-react';
import { useLocale } from '../../app/providers/LocaleProvider';
import { cn } from '../../lib/utils';
import type {
  CargoItem,
  ClearanceWorkflow,
  ClearanceWorkflowStatus,
  Container,
  Manifest,
  PortCall,
  Shipment,
  Vessel,
  Voyage,
} from '../../types/database';
import {
  buildVesselSchematicModel,
  formatBayRowTierCode,
  getRowSideLabel,
  type BallastOverrides,
  type BayCoordinate,
  type BulkHoldOrTankSlot,
  type MachineryZone,
  type MappedContainerSlot,
  type SchematicLayerMode,
} from './vesselSchematicLogic';

interface VesselSchematicPanelProps {
  vessel: Vessel;
  allVessels?: Vessel[];
  onSwitchVessel?: (vesselId: string) => void;
  voyages: Voyage[];
  portCalls: PortCall[];
  manifests: Manifest[];
  shipments: Shipment[];
  containers: Container[];
  cargoItems: CargoItem[];
  clearanceWorkflows: ClearanceWorkflow[];
  isPublicMasked: boolean;
  viewerOrgId?: string;
}

type InspectionSelection =
  | { kind: 'container'; slotId: string }
  | { kind: 'machinery'; zoneId: string }
  | { kind: 'bulk_or_tank'; slotId: string };

type SlotFilterMode = 'all' | 'tracked' | 'reefer' | 'hold';

function getClearanceBadgeMeta(
  status: ClearanceWorkflowStatus | undefined,
  localize: (en: string, ar: string) => string
) {
  switch (status) {
    case 'approved':
    case 'released':
      return {
        label: localize('Cleared / Released', 'مفرج عنها جمركياً'),
        textClass: 'text-status-normal',
        icon: CheckCircle2,
      };
    case 'on_hold':
    case 'inspection_required':
    case 'rejected':
      return {
        label: localize('Customs Hold / Inspection', 'قيد المعاينة / موقوفة'),
        textClass: 'text-status-critical',
        icon: AlertTriangle,
      };
    case 'awaiting_payment':
      return {
        label: localize('Awaiting Port Dues', 'بانتظار السداد'),
        textClass: 'text-status-warning',
        icon: Gauge,
      };
    default:
      return {
        label: localize('Manifest / Doc Review', 'مراجعة المنافيست والوثائق'),
        textClass: 'text-status-info',
        icon: Package,
      };
  }
}

export function VesselSchematicPanel({
  vessel,
  allVessels = [],
  onSwitchVessel,
  voyages,
  portCalls,
  manifests,
  shipments,
  containers,
  cargoItems,
  clearanceWorkflows,
  isPublicMasked,
  viewerOrgId,
}: VesselSchematicPanelProps) {
  const { localize, locale } = useLocale();

  const [layerMode, setLayerMode] = useState<SchematicLayerMode>('all');
  const [slotFilter, setSlotFilter] = useState<SlotFilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Interactive Simulation Overrides (live mass/CoG reactivity)
  const [slotDischargedOverrides, setSlotDischargedOverrides] = useState<Record<string, boolean>>({});
  const [slotCoordinateOverrides, setSlotCoordinateOverrides] = useState<Record<string, BayCoordinate>>({});
  const [ballastOverrides, setBallastOverrides] = useState<BallastOverrides>({
    aftBallastFactor: 1,
    fwdBallastFactor: 1,
  });

  // Reset overrides when vessel changes
  useEffect(() => {
    setSlotDischargedOverrides({});
    setSlotCoordinateOverrides({});
    setBallastOverrides({ aftBallastFactor: 1, fwdBallastFactor: 1 });
    setSearchQuery('');
    setSlotFilter('all');
  }, [vessel.id]);

  const model = useMemo(
    () =>
      buildVesselSchematicModel({
        vessel,
        voyages,
        portCalls,
        manifests,
        shipments,
        containers,
        cargoItems,
        clearanceWorkflows,
        isPublicMasked,
        viewerOrgId,
        slotDischargedOverrides,
        slotCoordinateOverrides,
        ballastOverrides,
      }),
    [
      vessel,
      voyages,
      portCalls,
      manifests,
      shipments,
      containers,
      cargoItems,
      clearanceWorkflows,
      isPublicMasked,
      viewerOrgId,
      slotDischargedOverrides,
      slotCoordinateOverrides,
      ballastOverrides,
    ]
  );

  // Active Bay for cross-section inspection
  const defaultBay = useMemo(() => {
    const trackedSlot = model.containerSlots.find((s) => s.isTrackedDbRecord);
    return trackedSlot?.coordinate.bay ?? model.bays[2]?.bay ?? model.bays[0]?.bay ?? '05';
  }, [model.containerSlots, model.bays]);

  const [selectedBay, setSelectedBay] = useState<string>(defaultBay);
  const [selection, setSelection] = useState<InspectionSelection | null>(null);

  // Always derive a valid inspector selection synchronously so the inspector never starts blank
  const effectiveSelection: InspectionSelection | null = useMemo(() => {
    if (selection) return selection;
    if (model.mode === 'container') {
      const tracked = model.containerSlots.find((s) => s.isTrackedDbRecord) ?? model.containerSlots[0];
      return tracked ? { kind: 'container', slotId: tracked.id } : null;
    }
    if (model.bulkOrTankSlots[0]) {
      return { kind: 'bulk_or_tank', slotId: model.bulkOrTankSlots[0].id };
    }
    return model.machineryZones[0] ? { kind: 'machinery', zoneId: model.machineryZones[0].id } : null;
  }, [selection, model]);

  // Sync default bay & reset manual selection when switching vessels
  useEffect(() => {
    setSelectedBay(defaultBay);
    setSelection(null);
  }, [vessel.id, defaultBay]);

  // Shift container controls state
  const [shiftBay, setShiftBay] = useState<string>(defaultBay);
  const [shiftRow, setShiftRow] = useState<string>('02');
  const [shiftTier, setShiftTier] = useState<string>('84');

  const selectedContainer: MappedContainerSlot | undefined = useMemo(() => {
    if (effectiveSelection?.kind !== 'container') return undefined;
    return model.containerSlots.find((s) => s.id === effectiveSelection.slotId);
  }, [effectiveSelection, model.containerSlots]);

  const selectedMachinery: MachineryZone | undefined = useMemo(() => {
    if (effectiveSelection?.kind !== 'machinery') return undefined;
    return model.machineryZones.find((z) => z.id === effectiveSelection.zoneId);
  }, [effectiveSelection, model.machineryZones]);

  const selectedBulkOrTank: BulkHoldOrTankSlot | undefined = useMemo(() => {
    if (effectiveSelection?.kind !== 'bulk_or_tank') return undefined;
    return model.bulkOrTankSlots.find((b) => b.id === effectiveSelection.slotId);
  }, [effectiveSelection, model.bulkOrTankSlots]);

  useEffect(() => {
    if (selectedContainer) {
      setShiftBay(selectedContainer.coordinate.bay);
      setShiftRow(selectedContainer.coordinate.row);
      setShiftTier(selectedContainer.coordinate.tier);
    }
  }, [selectedContainer?.id, selectedContainer?.coordinate.code]);

  const activeBaySpec = useMemo(
    () => model.bays.find((b) => b.bay === selectedBay) ?? model.bays[0],
    [model.bays, selectedBay]
  );

  // Filter matching slots for search & filter pills
  const matchingSlotIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const set = new Set<string>();
    for (const s of model.containerSlots) {
      if (slotFilter === 'tracked' && !s.isTrackedDbRecord) continue;
      if (slotFilter === 'reefer' && !s.isReefer) continue;
      if (slotFilter === 'hold' && s.clearanceStatus !== 'on_hold' && s.containerStatus !== 'customs_hold') continue;
      if (q) {
        const hay = [
          s.containerNumber,
          s.coordinate.code,
          s.billOfLadingNumber ?? '',
          s.shipmentRef ?? '',
          s.manifestNumber ?? '',
          s.cargoSummaryEn,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) continue;
      }
      set.add(s.id);
    }
    return set;
  }, [model.containerSlots, slotFilter, searchQuery]);

  // If user searches by Container ISO or B/L and finds an exact match in another bay, offer jump or auto-focus
  const firstSearchMatch = useMemo(() => {
    if (!searchQuery.trim() && slotFilter === 'all') return undefined;
    return model.containerSlots.find((s) => matchingSlotIds.has(s.id));
  }, [model.containerSlots, matchingSlotIds, searchQuery, slotFilter]);

  const hasSimEdits =
    Object.keys(slotDischargedOverrides).length > 0 ||
    Object.keys(slotCoordinateOverrides).length > 0 ||
    (ballastOverrides.aftBallastFactor ?? 1) !== 1 ||
    (ballastOverrides.fwdBallastFactor ?? 1) !== 1;

  const resetSimulation = () => {
    setSlotDischargedOverrides({});
    setSlotCoordinateOverrides({});
    setBallastOverrides({ aftBallastFactor: 1, fwdBallastFactor: 1 });
  };

  const handleToggleDischarge = (slotId: string, currentlyDischarged?: boolean) => {
    setSlotDischargedOverrides((prev) => ({
      ...prev,
      [slotId]: !currentlyDischarged,
    }));
  };

  const handleShiftSelectedContainer = () => {
    if (!selectedContainer || !activeBaySpec) return;
    const targetBaySpec = model.bays.find((b) => b.bay === shiftBay) ?? activeBaySpec;
    const isHoldTier = targetBaySpec.holdTiers.includes(shiftTier);
    const level: 'hold' | 'deck' = isHoldTier ? 'hold' : 'deck';
    const nextCoord: BayCoordinate = {
      bay: targetBaySpec.bay,
      row: shiftRow,
      tier: shiftTier,
      code: formatBayRowTierCode(targetBaySpec.bay, shiftRow, shiftTier),
      level,
    };

    // Prevent colliding into an already occupied coordinate by swapping or moving
    setSlotCoordinateOverrides((prev) => {
      const occupant = model.containerSlots.find(
        (s) => s.id !== selectedContainer.id && s.coordinate.code === nextCoord.code
      );
      const next = { ...prev, [selectedContainer.id]: nextCoord };
      if (occupant) {
        next[occupant.id] = selectedContainer.coordinate;
      }
      return next;
    });
    setSelectedBay(targetBaySpec.bay);
  };

  const { stability } = model;
  const stabilityMeta =
    stability.stabilityStatus === 'optimal'
      ? {
          label: localize('Optimal Envelope', 'اتزان مثالي'),
          colorClass: 'text-status-normal',
          icon: CheckCircle2,
        }
      : stability.stabilityStatus === 'caution'
        ? {
            label: localize('Monitor Trim / List', 'تنبيه ميل خفيف'),
            colorClass: 'text-status-warning',
            icon: AlertTriangle,
          }
        : {
            label: localize('Stability Alert', 'تحذير اتزان حرج'),
            colorClass: 'text-status-critical',
            icon: AlertTriangle,
          };
  const StabilityIcon = stabilityMeta.icon;

  // SVG cutaway coordinates (viewBox 0 0 1120 340)
  const SVG_W = 1120;
  const SVG_H = 340;
  const HULL_LEFT = 55;
  const HULL_RIGHT = 1065;
  const HULL_SPAN = HULL_RIGHT - HULL_LEFT;
  const DECK_Y = 148;
  const KEEL_Y = 296;
  const HULL_DEPTH_PX = KEEL_Y - DECK_Y;
  const WATERLINE_Y = DECK_Y + HULL_DEPTH_PX * 0.42;
  const trimTiltPx = Math.max(-18, Math.min(18, stability.trimMeters * 4.5));
  const cgX = HULL_LEFT + (stability.lcgPctFromAp / 100) * HULL_SPAN;
  const cgY = Math.max(70, Math.min(KEEL_Y - 12, KEEL_Y - (stability.vcgMeters / model.depthMeters) * HULL_DEPTH_PX));

  const showMachinery = layerMode === 'all' || layerMode === 'machinery';
  const showCargo = layerMode === 'all' || layerMode === 'cargo';
  const showStability = layerMode === 'all' || layerMode === 'stability';

  const maxBayCargoMt = Math.max(
    1,
    ...stability.bayDistribution.map((b) => b.cargoMt)
  );

  return (
    <div className="space-y-4">
      {/* Top Toolbar: Layer Switcher, Search, Vessel Switcher & Reset */}
      <div className="rounded-lg border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>
                {localize(
                  'Vessel Interior Systems & Cargo Bay Schematic',
                  'المخطط الهندسي الداخلي وعنابر الشحن والاتزان'
                )}
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {localize(
                'Inspect propulsion machinery, Bay-Row-Tier container positions, linked manifests & clearances, and real-time Center of Gravity.',
                'استكشف غرفة المحركات والأنظمة وتوزيع الحاويات (Bay-Row-Tier) والمنافيست والتخليص ومركز الثقل الديناميكي.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {allVessels.length > 1 && onSwitchVessel && (
              <select
                aria-label={localize('Switch vessel schematic', 'تبديل السفينة')}
                value={vessel.id}
                onChange={(e) => onSwitchVessel(e.target.value)}
                className="rounded-md border border-input bg-background px-2.5 py-1.5 text-xs font-medium text-foreground"
              >
                {allVessels.map((v) => (
                  <option key={v.id} value={v.id}>
                    {locale === 'ar' ? (v.nameAr ?? v.name) : v.name} ({v.imoNumber})
                  </option>
                ))}
              </select>
            )}

            {hasSimEdits && (
              <button
                type="button"
                onClick={resetSimulation}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:border-primary/50 hover:text-primary"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{localize('Reset Simulation', 'إعادة ضبط المحاكاة')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Layer Toggles & Filter Row */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <div
            role="group"
            aria-label={localize('Schematic layers', 'طبقات المخطط')}
            className="flex flex-wrap items-center gap-1 rounded-md border border-border bg-muted/30 p-0.5"
          >
            {(
              [
                { id: 'all', label: localize('All Layers', 'جميع الطبقات'), icon: Layers },
                { id: 'machinery', label: localize('Systems & Machinery', 'الأنظمة والمحركات'), icon: Wrench },
                { id: 'cargo', label: localize('Cargo & Holds', 'العنابر والحاويات'), icon: ContainerIcon },
                { id: 'stability', label: localize('Stability & CoG', 'مركز الثقل والاتزان'), icon: Crosshair },
              ] as const
            ).map((btn) => {
              const Icon = btn.icon;
              const active = layerMode === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setLayerMode(btn.id)}
                  aria-pressed={active}
                  className={cn(
                    'inline-flex items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-medium transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>

          {model.mode === 'container' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={localize('Container, B/L, or 05-02-84', 'بحث برقم الحاوية أو البوليصة...')}
                  className="w-60 rounded-md border border-input bg-background py-1.5 pe-3 ps-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <select
                aria-label={localize('Filter stowage slots', 'تصفية الحاويات')}
                value={slotFilter}
                onChange={(e) => setSlotFilter(e.target.value as SlotFilterMode)}
                className="rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
              >
                <option value="all">{localize('All Stowage Slots', 'كل مواقع التخزين')}</option>
                <option value="tracked">{localize('Tracked DB Containers', 'الحاويات المسجلة بالنظام')}</option>
                <option value="reefer">{localize('Reefer Plugs Only', 'الحاويات المبردة فقط')}</option>
                <option value="hold">{localize('Customs Hold Only', 'الموقوفة جمركياً فقط')}</option>
              </select>

              {firstSearchMatch && firstSearchMatch.coordinate.bay !== selectedBay && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBay(firstSearchMatch.coordinate.bay);
                    setSelection({ kind: 'container', slotId: firstSearchMatch.id });
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/20"
                >
                  <span>
                    {localize(
                      `Jump to Bay ${firstSearchMatch.coordinate.bay}`,
                      `انتقال إلى الخانة ${firstSearchMatch.coordinate.bay}`
                    )}
                  </span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Real-Time Center of Gravity & Hydrostatic Stability Telemetry Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-border bg-card p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
            <span>{localize('Cargo & Displacement Mass', 'كتلة البضائع والإزاحة الكلية')}</span>
            <Scale className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-lg font-semibold tabular-nums text-foreground" dir="ltr">
              {stability.totalCargoMt.toLocaleString('en-US')} MT
            </span>
            <span className="font-mono text-xs tabular-nums text-muted-foreground" dir="ltr">
              · {stability.dwtUtilizationPct}% DWT
            </span>
          </div>
          <div className="mt-1 font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
            Disp: {stability.totalDisplacementMt.toLocaleString('en-US')} MT · Ballast: {stability.totalBallastMt.toLocaleString('en-US')} MT
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
            <span>{localize('Longitudinal CoG (LCG) & Trim', 'مركز الثقل الطولي والميل')}</span>
            <Compass className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-lg font-semibold tabular-nums text-foreground" dir="ltr">
              {stability.lcgFromMidshipMeters >= 0 ? '+' : ''}
              {stability.lcgFromMidshipMeters.toFixed(2)} m
            </span>
            <span className="font-mono text-xs tabular-nums text-muted-foreground" dir="ltr">
              ({stability.lcgPctFromAp.toFixed(1)}% AP)
            </span>
          </div>
          <div className="mt-1 font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
            Trim: {Math.abs(stability.trimMeters).toFixed(2)} m{' '}
            {Math.abs(stability.trimMeters) < 0.12
              ? localize('Even Keel', 'متزن طولياً')
              : stability.trimMeters > 0
                ? localize('By Bow', 'ميل للأمام')
                : localize('By Stern', 'ميل للخلف')}
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
            <span>{localize('Transverse CoG (TCG) & List', 'مركز الثقل العرضي والميلان')}</span>
            <Anchor className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-lg font-semibold tabular-nums text-foreground" dir="ltr">
              {stability.tcgMeters >= 0 ? '+' : ''}
              {stability.tcgMeters.toFixed(2)} m
            </span>
            <span className="font-mono text-xs tabular-nums text-muted-foreground" dir="ltr">
              · {Math.abs(stability.heelDegrees).toFixed(2)}°{' '}
              {Math.abs(stability.heelDegrees) < 0.15
                ? localize('Upright', 'مستقيم')
                : stability.heelDegrees > 0
                  ? localize('Stbd', 'يمين')
                  : localize('Port', 'يسار')}
            </span>
          </div>
          <div className="mt-1 font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
            Port: {stability.portMassMt.toLocaleString('en-US')} MT · Stbd: {stability.starboardMassMt.toLocaleString('en-US')} MT
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
            <span>{localize('Metacentric Height (GM) & Status', 'معامل الاتزان (GM) والحالة')}</span>
            <Gauge className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-lg font-semibold tabular-nums text-foreground" dir="ltr">
              GM {stability.gmMeters.toFixed(2)} m
            </span>
            <span className={cn('inline-flex items-center gap-1 text-xs font-semibold', stabilityMeta.colorClass)}>
              <StabilityIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{stabilityMeta.label}</span>
            </span>
          </div>
          <div className="mt-1 font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
            KG (VCG): {stability.vcgMeters.toFixed(2)} m · Draft: {model.designDraftMeters.toFixed(1)} m
          </div>
        </div>
      </div>

      {/* Longitudinal Naval Blueprint Cutaway SVG */}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold text-foreground">
              {localize('Longitudinal Profile & Cutaway Blueprint', 'المقطع الطولي التفصيلي للسفينة')}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
              LOA {model.loaMeters}m · Beam {model.beamMeters}m · {model.linkedManifestCount} {localize('Manifests', 'منافيست')} · {model.linkedShipmentCount} {localize('Shipments', 'شحنات')}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs border border-[#c8ab6f] bg-[#c8ab6f]/40" />
              <span>{localize('Tracked DB Cargo', 'شحنة متتبعة')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs border border-sky-400 bg-sky-500/30" />
              <span>{localize('Machinery / Systems', 'أنظمة ومحركات')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs border border-cyan-400 bg-cyan-500/35" />
              <span>{localize('Reefer', 'مبردة')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs border border-rose-500 bg-rose-500/40" />
              <span>{localize('Customs Hold', 'قيد المعاينة')}</span>
            </span>
          </div>
        </div>

        <div className="overflow-x-auto bg-[#070d18] p-3">
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="h-auto w-full min-w-[760px] select-none"
            role="img"
            aria-label={localize(
              `Interactive interior and cargo bay schematic for ${vessel.name}`,
              `مخطط تفاعلي داخلي وعنابر الشحن للسفينة ${vessel.nameAr ?? vessel.name}`
            )}
          >
            <defs>
              <pattern id="naval-grid" width="28" height="28" patternUnits="userSpaceOnUse">
                <path
                  d="M 28 0 L 0 0 0 28"
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth="0.7"
                  strokeOpacity="0.65"
                />
              </pattern>
              <linearGradient id="hull-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#132238" />
                <stop offset="100%" stopColor="#0b1526" />
              </linearGradient>
              <linearGradient id="water-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#0284c7" stopOpacity="0.04" />
              </linearGradient>
            </defs>

            {/* Blueprint Grid Backdrop */}
            <rect x="0" y="0" width={SVG_W} height={SVG_H} fill="url(#naval-grid)" />

            {/* Station Lines: AP (0%), Midship (50%), FP (100%) */}
            <g stroke="#334155" strokeWidth="1" strokeDasharray="4 4">
              <line x1={HULL_LEFT} y1={18} x2={HULL_LEFT} y2={SVG_H - 18} />
              <line x1={HULL_LEFT + HULL_SPAN * 0.5} y1={18} x2={HULL_LEFT + HULL_SPAN * 0.5} y2={SVG_H - 18} />
              <line x1={HULL_RIGHT} y1={18} x2={HULL_RIGHT} y2={SVG_H - 18} />
            </g>
            <g fill="#64748b" fontSize="10" fontFamily="monospace">
              <text x={HULL_LEFT + 4} y={24}>AP (STERN 0m)</text>
              <text x={HULL_LEFT + HULL_SPAN * 0.5 + 4} y={24}>MIDSHIP ({(model.loaMeters / 2).toFixed(0)}m)</text>
              <text x={HULL_RIGHT - 88} y={24}>FP (BOW {model.loaMeters}m)</text>
            </g>

            {/* Dynamic Waterline Plane (tilts visually with Trim) */}
            <polygon
              points={`0,${WATERLINE_Y - trimTiltPx} ${SVG_W},${WATERLINE_Y + trimTiltPx} ${SVG_W},${SVG_H} 0,${SVG_H}`}
              fill="url(#water-fill)"
            />
            <line
              x1="0"
              y1={WATERLINE_Y - trimTiltPx}
              x2={SVG_W}
              y2={WATERLINE_Y + trimTiltPx}
              stroke="#38bdf8"
              strokeWidth="1.2"
              strokeDasharray="6 4"
              strokeOpacity="0.7"
            />

            {/* Main Hull Silhouette & Double Bottom */}
            <path
              d={`
                M ${HULL_LEFT} ${DECK_Y - 12}
                L ${HULL_LEFT + 20} ${DECK_Y}
                L ${HULL_RIGHT - 65} ${DECK_Y}
                L ${HULL_RIGHT + 14} ${DECK_Y - 16}
                C ${HULL_RIGHT + 20} ${DECK_Y + 35}, ${HULL_RIGHT - 18} ${KEEL_Y - 38}, ${HULL_RIGHT - 10} ${KEEL_Y - 14}
                C ${HULL_RIGHT - 2} ${KEEL_Y}, ${HULL_RIGHT - 36} ${KEEL_Y}, ${HULL_RIGHT - 55} ${KEEL_Y}
                L ${HULL_LEFT + 54} ${KEEL_Y}
                L ${HULL_LEFT + 34} ${KEEL_Y - 36}
                L ${HULL_LEFT - 2} ${DECK_Y + 24}
                Z
              `}
              fill="url(#hull-fill)"
              stroke="#475569"
              strokeWidth="2"
            />

            {/* Propeller & Rudder */}
            <g transform={`translate(${HULL_LEFT + 22}, ${KEEL_Y - 28})`}>
              <rect x="-12" y="-12" width="10" height="32" rx="2" fill="#334155" stroke="#64748b" />
              <ellipse cx="4" cy="4" rx="5" ry="15" fill="#94a3b8" fillOpacity="0.8" />
            </g>

            {/* Main Deck Line & Double Bottom Inner Hull Line */}
            <line
              x1={HULL_LEFT + 55}
              y1={KEEL_Y - 18}
              x2={HULL_RIGHT - 60}
              y2={KEEL_Y - 18}
              stroke="#334155"
              strokeWidth="1.2"
            />

            {/* Layer 1: Systems & Machinery Compartments */}
            <g opacity={showMachinery ? 1 : 0.2}>
              {model.machineryZones.map((zone) => {
                const zx = HULL_LEFT + (zone.xStartPct / 100) * HULL_SPAN;
                const zw = ((zone.xEndPct - zone.xStartPct) / 100) * HULL_SPAN;
                const topRangeY = 38;
                const totalHeight = KEEL_Y - topRangeY;
                const zy = topRangeY + (zone.yStartPct / 100) * totalHeight;
                const zh = Math.max(18, ((zone.yEndPct - zone.yStartPct) / 100) * totalHeight);

                const isSelected = effectiveSelection?.kind === 'machinery' && effectiveSelection.zoneId === zone.id;
                const palette =
                  zone.category === 'propulsion'
                    ? { fill: '#0284c7', stroke: '#38bdf8' }
                    : zone.category === 'power'
                      ? { fill: '#d97706', stroke: '#fbbf24' }
                      : zone.category === 'ballast'
                        ? { fill: '#0f766e', stroke: '#2dd4bf' }
                        : zone.category === 'bunker'
                          ? { fill: '#7c3aed', stroke: '#a78bfa' }
                          : zone.category === 'navigation'
                            ? { fill: '#1e293b', stroke: '#c8ab6f' }
                            : { fill: '#334155', stroke: '#94a3b8' };

                // Shaft line extending from main engine to propeller
                const isEngine = zone.category === 'propulsion';
                const fillRatio =
                  zone.capacityMt && zone.currentLoadMt !== undefined
                    ? Math.min(1, Math.max(0.08, zone.currentLoadMt / zone.capacityMt))
                    : 0;

                return (
                  <g key={zone.id}>
                    {isEngine && (
                      <line
                        x1={HULL_LEFT + 26}
                        y1={KEEL_Y - 24}
                        x2={zx + zw * 0.5}
                        y2={zy + zh * 0.65}
                        stroke="#38bdf8"
                        strokeWidth="3"
                        strokeDasharray="6 3"
                        strokeOpacity="0.65"
                      />
                    )}
                    <g
                      role="button"
                      tabIndex={0}
                      aria-label={`${zone.code} ${localize(zone.nameEn, zone.nameAr)}`}
                      onClick={() => setSelection({ kind: 'machinery', zoneId: zone.id })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelection({ kind: 'machinery', zoneId: zone.id });
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                    >
                      <rect
                        x={zx}
                        y={zy}
                        width={zw}
                        height={zh}
                        rx="3"
                        fill={palette.fill}
                        fillOpacity={isSelected ? 0.42 : 0.22}
                        stroke={isSelected ? '#c8ab6f' : palette.stroke}
                        strokeWidth={isSelected ? 2.2 : 1.2}
                      />
                      {/* Liquid fill gauge inside ballast & bunker tanks */}
                      {fillRatio > 0 && (
                        <rect
                          x={zx + 1}
                          y={zy + zh * (1 - fillRatio)}
                          width={Math.max(2, zw - 2)}
                          height={Math.max(2, zh * fillRatio - 1)}
                          fill={palette.stroke}
                          fillOpacity="0.32"
                        />
                      )}
                      <text
                        x={zx + zw / 2}
                        y={zy + zh / 2 + 3}
                        textAnchor="middle"
                        fill="#e2e8f0"
                        fontSize="9"
                        fontWeight="600"
                        fontFamily="monospace"
                      >
                        {zone.code}
                      </text>
                    </g>
                  </g>
                );
              })}
            </g>

            {/* Layer 2A: Container Vessel Bays & Mapped Slots */}
            {model.mode === 'container' && (
              <g opacity={showCargo ? 1 : 0.18}>
                {model.bays.map((baySpec) => {
                  const bx = HULL_LEFT + (baySpec.xStartPct / 100) * HULL_SPAN;
                  const bw = ((baySpec.xEndPct - baySpec.xStartPct) / 100) * HULL_SPAN;
                  const isBaySelected = selectedBay === baySpec.bay;
                  const baySlots = model.containerSlots.filter((s) => s.coordinate.bay === baySpec.bay);

                  // Group by tier (Hold tiers sit cleanly above double bottom KEEL_Y - 26; Deck tiers above DECK_Y)
                  const holdTierH = (HULL_DEPTH_PX - 34) / 3;
                  const deckTierH = 18;

                  return (
                    <g key={baySpec.bay}>
                      {/* Bay Frame & Clickable Header */}
                      <rect
                        x={bx}
                        y={DECK_Y + 4}
                        width={bw}
                        height={HULL_DEPTH_PX - 32}
                        fill={isBaySelected ? '#c8ab6f' : '#0f172a'}
                        fillOpacity={isBaySelected ? 0.08 : 0.35}
                        stroke={isBaySelected ? '#c8ab6f' : '#334155'}
                        strokeWidth={isBaySelected ? 1.8 : 1}
                        strokeDasharray={isBaySelected ? undefined : '3 2'}
                      />
                      {/* Hatch Cover Line */}
                      <line
                        x1={bx - 1}
                        y1={DECK_Y}
                        x2={bx + bw + 1}
                        y2={DECK_Y}
                        stroke="#c8ab6f"
                        strokeWidth="2.5"
                        strokeOpacity="0.7"
                      />

                      {/* Representative Tier Bars per Bay (clickable to select Bay or Highlighted Tracked Slot) */}
                      {[...baySpec.holdTiers.map((t, i) => ({ tier: t, level: 'hold' as const, idx: i })),
                        ...baySpec.deckTiers.map((t, i) => ({ tier: t, level: 'deck' as const, idx: i }))].map(
                        ({ tier, level, idx }) => {
                          const tierSlots = baySlots.filter(
                            (s) => s.coordinate.tier === tier && !s.isDischarged
                          );
                          if (tierSlots.length === 0) return null;

                          const trackedSlot = tierSlots.find((s) => s.isTrackedDbRecord);
                          const holdSlot = tierSlots.find(
                            (s) =>
                              s.isTrackedDbRecord &&
                              (s.clearanceStatus === 'on_hold' || s.containerStatus === 'customs_hold')
                          );
                          const reeferSlot = tierSlots.find((s) => s.isReefer);
                          const matchingInTier = tierSlots.some((s) => matchingSlotIds.has(s.id));

                          const yPos =
                            level === 'hold'
                              ? KEEL_Y - 28 - (idx + 1) * holdTierH
                              : DECK_Y - 5 - (idx + 1) * deckTierH;
                          const boxH = level === 'hold' ? holdTierH - 3 : deckTierH - 2;

                          let fill = '#1e3a5f';
                          let stroke = '#3b82f6';
                          if (holdSlot) {
                            fill = '#881337';
                            stroke = '#fb7185';
                          } else if (reeferSlot) {
                            fill = '#155e75';
                            stroke = '#22d3ee';
                          }
                          if (trackedSlot && !holdSlot) {
                            stroke = '#c8ab6f';
                          }

                          const isAnySelectedHere = tierSlots.some(
                            (s) => effectiveSelection?.kind === 'container' && effectiveSelection.slotId === s.id
                          );

                          return (
                            <g
                              key={`${baySpec.bay}-${tier}`}
                              role="button"
                              tabIndex={0}
                              aria-label={localize(
                                `Bay ${baySpec.bay} Tier ${tier} (${tierSlots.length} containers)`,
                                `الخانة ${baySpec.bay} المستوى ${tier} (${tierSlots.length} حاويات)`
                              )}
                              onClick={() => {
                                setSelectedBay(baySpec.bay);
                                const target = trackedSlot ?? holdSlot ?? tierSlots[0];
                                if (target) {
                                  setSelection({ kind: 'container', slotId: target.id });
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setSelectedBay(baySpec.bay);
                                  const target = trackedSlot ?? holdSlot ?? tierSlots[0];
                                  if (target) {
                                    setSelection({ kind: 'container', slotId: target.id });
                                  }
                                }
                              }}
                              className="cursor-pointer focus:outline-none"
                            >
                              <rect
                                x={bx + 4}
                                y={yPos}
                                width={bw - 8}
                                height={boxH}
                                rx="2"
                                fill={fill}
                                fillOpacity={matchingInTier ? 0.85 : 0.28}
                                stroke={isAnySelectedHere ? '#ffffff' : stroke}
                                strokeWidth={trackedSlot || isAnySelectedHere ? 2 : 1}
                              />
                              {trackedSlot && (
                                <circle
                                  cx={bx + bw - 11}
                                  cy={yPos + boxH / 2}
                                  r="3.2"
                                  fill="#c8ab6f"
                                />
                              )}
                            </g>
                          );
                        }
                      )}

                      {/* Bay Label Underneath */}
                      <g
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedBay(baySpec.bay)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedBay(baySpec.bay);
                          }
                        }}
                        className="cursor-pointer"
                      >
                        <rect
                          x={bx + bw / 2 - 20}
                          y={KEEL_Y + 6}
                          width="40"
                          height="16"
                          rx="3"
                          fill={isBaySelected ? '#c8ab6f' : '#1e293b'}
                        />
                        <text
                          x={bx + bw / 2}
                          y={KEEL_Y + 17}
                          textAnchor="middle"
                          fill={isBaySelected ? '#070d18' : '#cbd5e1'}
                          fontSize="9.5"
                          fontWeight="700"
                          fontFamily="monospace"
                        >
                          B{baySpec.bay}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </g>
            )}

            {/* Layer 2B: Bulk Carrier Holds or Oil Tanker Cargo Oil Tanks */}
            {model.mode !== 'container' && (
              <g opacity={showCargo ? 1 : 0.2}>
                {model.bulkOrTankSlots.map((slot) => {
                  const sx = HULL_LEFT + (slot.xStartPct / 100) * HULL_SPAN;
                  const sw = ((slot.xEndPct - slot.xStartPct) / 100) * HULL_SPAN;
                  const topRangeY = 38;
                  const totalHeight = KEEL_Y - topRangeY;
                  const sy = topRangeY + (slot.yStartPct / 100) * totalHeight;
                  const sh = ((slot.yEndPct - slot.yStartPct) / 100) * totalHeight;
                  const fillH = Math.max(0, (sh - 4) * (slot.fillPct / 100));
                  const isSelected = effectiveSelection?.kind === 'bulk_or_tank' && effectiveSelection.slotId === slot.id;

                  return (
                    <g
                      key={slot.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`${slot.code} ${localize(slot.nameEn, slot.nameAr)}`}
                      onClick={() => setSelection({ kind: 'bulk_or_tank', slotId: slot.id })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelection({ kind: 'bulk_or_tank', slotId: slot.id });
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                    >
                      <rect
                        x={sx}
                        y={sy}
                        width={sw}
                        height={sh}
                        rx="3"
                        fill="#0f172a"
                        fillOpacity="0.65"
                        stroke={isSelected ? '#c8ab6f' : '#475569'}
                        strokeWidth={isSelected ? 2.2 : 1.2}
                      />
                      {fillH > 0 && (
                        <rect
                          x={sx + 2}
                          y={sy + sh - fillH - 2}
                          width={sw - 4}
                          height={fillH}
                          rx="2"
                          fill={slot.kind === 'bulk_hold' ? '#d97706' : '#0ea5e9'}
                          fillOpacity="0.45"
                        />
                      )}
                      <text
                        x={sx + sw / 2}
                        y={sy + sh / 2 - 4}
                        textAnchor="middle"
                        fill="#f8fafc"
                        fontSize="10"
                        fontWeight="700"
                        fontFamily="monospace"
                      >
                        {slot.code}
                      </text>
                      <text
                        x={sx + sw / 2}
                        y={sy + sh / 2 + 10}
                        textAnchor="middle"
                        fill="#cbd5e1"
                        fontSize="9"
                        fontFamily="monospace"
                      >
                        {slot.loadedMt.toLocaleString('en-US')} MT
                      </text>
                    </g>
                  );
                })}
              </g>
            )}

            {/* Dynamic Center of Gravity (CoG) Crosshair Reticle */}
            {showStability && (
              <g transform={`translate(${cgX}, ${cgY})`}>
                <circle
                  cx="0"
                  cy="0"
                  r="14"
                  fill="#070d18"
                  fillOpacity="0.55"
                  stroke="#c8ab6f"
                  strokeWidth="1.6"
                  strokeDasharray="3 2"
                />
                <circle cx="0" cy="0" r="4" fill="#c8ab6f" />
                <line x1="-20" y1="0" x2="20" y2="0" stroke="#c8ab6f" strokeWidth="1.4" />
                <line x1="0" y1="-20" x2="0" y2="20" stroke="#c8ab6f" strokeWidth="1.4" />
                <rect
                  x="16"
                  y="-11"
                  width="92"
                  height="20"
                  rx="3"
                  fill="#0f172a"
                  stroke="#c8ab6f"
                  strokeWidth="1"
                />
                <text
                  x="62"
                  y="2"
                  textAnchor="middle"
                  fill="#f8fafc"
                  fontSize="9.5"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  CG {stability.lcgPctFromAp.toFixed(1)}%
                </text>
              </g>
            )}
          </svg>
        </div>
      </div>

      {/* Main Interactive Workbench: Left (Bay-Row-Tier Cross Section + Ballast/Weight Chart) & Right (Inspector) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left 7 Columns */}
        <div className="space-y-4 lg:col-span-7">
          {model.mode === 'container' && activeBaySpec ? (
            <div className="rounded-lg border border-border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    {localize(
                      `Bay ${activeBaySpec.bay} Transverse Cross-Section (Row × Tier)`,
                      `المقطع العرضي للخانة ${activeBaySpec.bay} (الصف × الارتفاع)`
                    )}
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    {localize(
                      'Click any container slot to inspect Shipment B/L, Manifest, and Clearance status or simulate stowage shifts.',
                      'انقر على أي حاوية لاستعراض بوليصة الشحن والمنافيست وحالة التخليص أو محاكاة نقل الموقع.'
                    )}
                  </p>
                </div>

                {/* Bay Selector Chips */}
                <div className="flex flex-wrap items-center gap-1">
                  {model.bays.map((b) => {
                    const active = b.bay === activeBaySpec.bay;
                    const bayHasTracked = model.containerSlots.some(
                      (s) => s.coordinate.bay === b.bay && s.isTrackedDbRecord
                    );
                    return (
                      <button
                        key={b.bay}
                        type="button"
                        onClick={() => setSelectedBay(b.bay)}
                        className={cn(
                          'relative rounded border px-2 py-1 font-mono text-[11px] font-semibold transition-colors',
                          active
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground'
                        )}
                        dir="ltr"
                      >
                        B{b.bay}
                        {bayHasTracked && (
                          <span
                            className="ms-1 inline-block h-1.5 w-1.5 rounded-full bg-amber-400"
                            title={localize('Contains tracked database container', 'تحتوي على حاويات متتبعة')}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Port <- -> Starboard Header */}
              <div className="mt-3 flex items-center justify-between px-12 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <span>{localize('← PORT (Even Rows)', '← اليسار (صفوف زوجية)')}</span>
                <span className="font-mono text-primary" dir="ltr">
                  {localize('CENTERLINE', 'خط المنتصف')}
                </span>
                <span>{localize('STARBOARD (Odd Rows) →', 'اليمين (صفوف فردية) →')}</span>
              </div>

              {/* Cross-Section Grid: Deck Tiers (Top) -> Hatch Cover -> Hold Tiers (Bottom) */}
              <div className="mt-2 space-y-2 overflow-x-auto pb-1">
                {[...activeBaySpec.deckTiers].reverse().map((tierCode) => (
                  <CrossSectionTierRow
                    key={`deck-${tierCode}`}
                    bay={activeBaySpec.bay}
                    tier={tierCode}
                    level="deck"
                    rows={activeBaySpec.rows}
                    slots={model.containerSlots}
                    matchingSlotIds={matchingSlotIds}
                    selectedSlotId={effectiveSelection?.kind === 'container' ? effectiveSelection.slotId : undefined}
                    onSelectSlot={(slot) => setSelection({ kind: 'container', slotId: slot.id })}
                    localize={localize}
                  />
                ))}

                {/* Main Deck Hatch Cover Divider */}
                <div className="flex items-center gap-2 py-1">
                  <span className="w-14 shrink-0 font-mono text-[10px] font-semibold text-primary" dir="ltr">
                    HATCH
                  </span>
                  <div className="h-1.5 flex-1 rounded-full bg-primary/40" />
                  <span className="text-[10px] font-medium text-muted-foreground">
                    {localize('Weather Deck / Hold Cover', 'غطاء عنبر السطح الرئيسي')}
                  </span>
                </div>

                {[...activeBaySpec.holdTiers].reverse().map((tierCode) => (
                  <CrossSectionTierRow
                    key={`hold-${tierCode}`}
                    bay={activeBaySpec.bay}
                    tier={tierCode}
                    level="hold"
                    rows={activeBaySpec.rows}
                    slots={model.containerSlots}
                    matchingSlotIds={matchingSlotIds}
                    selectedSlotId={effectiveSelection?.kind === 'container' ? effectiveSelection.slotId : undefined}
                    onSelectSlot={(slot) => setSelection({ kind: 'container', slotId: slot.id })}
                    localize={localize}
                  />
                ))}

                {/* Row Footers */}
                <div className="flex items-center gap-1.5 pt-1">
                  <span className="w-14 shrink-0 text-[10px] text-muted-foreground">
                    {localize('Row', 'الصف')}
                  </span>
                  <div
                    className="grid flex-1 gap-1.5"
                    style={{ gridTemplateColumns: `repeat(${activeBaySpec.rows.length}, minmax(54px, 1fr))` }}
                  >
                    {activeBaySpec.rows.map((rowCode) => (
                      <div
                        key={rowCode}
                        className="text-center font-mono text-[10px] font-semibold text-muted-foreground"
                        dir="ltr"
                      >
                        R{rowCode}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-border bg-card p-4">
              <h3 className="text-sm font-semibold text-foreground">
                {model.mode === 'bulk_carrier'
                  ? localize('Cargo Holds Tonnage & Hatch Distribution', 'توزيع الأوزان عبر عنابر الصب الجاف')
                  : localize('Cargo Oil Tanks (Port / Starboard) Manifold', 'توزيع خزانات الوقود (يسار / يمين)')}
              </h3>
              <div className="mt-3 divide-y divide-border rounded-md border border-border">
                {model.bulkOrTankSlots.map((slot) => {
                  const active = effectiveSelection?.kind === 'bulk_or_tank' && effectiveSelection.slotId === slot.id;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => setSelection({ kind: 'bulk_or_tank', slotId: slot.id })}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-start text-xs transition-colors hover:bg-muted/40',
                        active && 'bg-primary/10'
                      )}
                    >
                      <div>
                        <div className="font-mono font-semibold text-foreground" dir="ltr">
                          {slot.code} · {localize(slot.nameEn, slot.nameAr)}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {localize(slot.commodityEn, slot.commodityAr)}
                        </div>
                      </div>
                      <div className="text-end font-mono tabular-nums" dir="ltr">
                        <div className="font-semibold text-foreground">
                          {slot.loadedMt.toLocaleString('en-US')} / {slot.capacityMt.toLocaleString('en-US')} MT
                        </div>
                        <div className="text-[11px] text-muted-foreground">{slot.fillPct}% full</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Mass Distribution Profile & Trim Ballast Controls */}
          <div className="rounded-lg border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {localize('Longitudinal Mass Distribution & Ballast Trim Control', 'توزيع الأوزان الطولي وضبط صابورة التوازن')}
              </h3>
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground" dir="ltr">
                Aft {stability.aftMassMt.toLocaleString('en-US')} MT · Fwd {stability.forwardMassMt.toLocaleString('en-US')} MT
              </span>
            </div>

            {/* Bay Weight Bar Chart */}
            <div className="mt-3 grid grid-cols-7 gap-2 rounded-md border border-border bg-muted/20 p-3">
              {stability.bayDistribution.map((pt) => {
                const heightPct = Math.max(8, Math.round((pt.cargoMt / maxBayCargoMt) * 100));
                const isActive = model.mode === 'container' && pt.bayCode === selectedBay;
                return (
                  <button
                    key={pt.bayCode}
                    type="button"
                    onClick={() => {
                      if (model.mode === 'container') {
                        setSelectedBay(pt.bayCode);
                      }
                    }}
                    className="flex flex-col items-center gap-1 text-center focus:outline-none"
                  >
                    <span className="font-mono text-[10px] tabular-nums text-muted-foreground" dir="ltr">
                      {Math.round(pt.cargoMt)}t
                    </span>
                    <div className="flex h-16 w-full items-end justify-center rounded bg-background/80 p-1">
                      <div
                        className={cn(
                          'w-full rounded-xs transition-all',
                          isActive ? 'bg-primary' : 'bg-sky-500/70'
                        )}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span
                      className={cn(
                        'font-mono text-[10px] font-semibold',
                        isActive ? 'text-primary' : 'text-foreground'
                      )}
                      dir="ltr"
                    >
                      {pt.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Interactive Ballast Trim Compensation Sliders */}
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block rounded-md border border-border bg-background p-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-foreground">
                    {localize('Aft Peak Ballast (WB-AFT)', 'صابورة المؤخرة (WB-AFT)')}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-primary" dir="ltr">
                    {Math.round((ballastOverrides.aftBallastFactor ?? 1) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={140}
                  step={5}
                  value={Math.round((ballastOverrides.aftBallastFactor ?? 1) * 100)}
                  onChange={(e) =>
                    setBallastOverrides((prev) => ({
                      ...prev,
                      aftBallastFactor: Number(e.target.value) / 100,
                    }))
                  }
                  className="mt-1.5 w-full accent-primary"
                />
              </label>

              <label className="block rounded-md border border-border bg-background p-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-foreground">
                    {localize('Fore Peak Ballast (WB-FWD)', 'صابورة المقدمة (WB-FWD)')}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-primary" dir="ltr">
                    {Math.round((ballastOverrides.fwdBallastFactor ?? 1) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={140}
                  step={5}
                  value={Math.round((ballastOverrides.fwdBallastFactor ?? 1) * 100)}
                  onChange={(e) =>
                    setBallastOverrides((prev) => ({
                      ...prev,
                      fwdBallastFactor: Number(e.target.value) / 100,
                    }))
                  }
                  className="mt-1.5 w-full accent-primary"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Right 5 Columns: Live Interactive Compartment / Container Inspector */}
        <div className="lg:col-span-5">
          <div className="sticky top-4 rounded-lg border border-border bg-card p-4">
            {selectedContainer && (
              <ContainerSlotInspector
                slot={selectedContainer}
                bays={model.bays}
                shiftBay={shiftBay}
                shiftRow={shiftRow}
                shiftTier={shiftTier}
                onChangeShiftBay={setShiftBay}
                onChangeShiftRow={setShiftRow}
                onChangeShiftTier={setShiftTier}
                onApplyShift={handleShiftSelectedContainer}
                onToggleDischarge={() =>
                  handleToggleDischarge(selectedContainer.id, selectedContainer.isDischarged)
                }
                localize={localize}
              />
            )}

            {selectedMachinery && (
              <MachineryZoneInspector
                zone={selectedMachinery}
                ballastOverrides={ballastOverrides}
                onChangeBallast={(key, factor) =>
                  setBallastOverrides((prev) => ({ ...prev, [key]: factor }))
                }
                localize={localize}
              />
            )}

            {selectedBulkOrTank && (
              <BulkOrTankInspector
                slot={selectedBulkOrTank}
                isDischarged={Boolean(slotDischargedOverrides[selectedBulkOrTank.id])}
                onToggleDischarge={() =>
                  handleToggleDischarge(
                    selectedBulkOrTank.id,
                    Boolean(slotDischargedOverrides[selectedBulkOrTank.id])
                  )
                }
                localize={localize}
              />
            )}

            {!selectedContainer && !selectedMachinery && !selectedBulkOrTank && (
              <div className="py-10 text-center text-xs text-muted-foreground">
                <Ship className="mx-auto mb-2 h-6 w-6 text-primary/70" aria-hidden="true" />
                <p>
                  {localize(
                    'Select any engine room zone, cargo bay, or container slot on the schematic to inspect telemetry and manifest records.',
                    'اختر أي نظام ميكانيكي أو عنبر شحن أو حاوية من المخطط لاستعراض البيانات الفنية وسجلات الشحن.'
                  )}
                </p>
              </div>
            )}

            {/* Engineering Stability Advisory Footer */}
            <div className="mt-4 rounded-md border border-border bg-muted/25 p-3 text-xs">
              <div className={cn('flex items-center gap-1.5 font-semibold', stabilityMeta.colorClass)}>
                <StabilityIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{stabilityMeta.label}</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                {localize(stability.advisoryEn, stability.advisoryAr)}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface CrossSectionTierRowProps {
  bay: string;
  tier: string;
  level: 'hold' | 'deck';
  rows: string[];
  slots: MappedContainerSlot[];
  matchingSlotIds: Set<string>;
  selectedSlotId?: string;
  onSelectSlot: (slot: MappedContainerSlot) => void;
  localize: (en: string, ar: string) => string;
}

function CrossSectionTierRow({
  bay,
  tier,
  level,
  rows,
  slots,
  matchingSlotIds,
  selectedSlotId,
  onSelectSlot,
  localize,
}: CrossSectionTierRowProps) {
  return (
    <div className="flex items-center gap-1.5">
      <div className="w-14 shrink-0 font-mono text-[10px] font-semibold text-muted-foreground" dir="ltr">
        T{tier} · {level === 'deck' ? 'DK' : 'HD'}
      </div>
      <div
        className="grid flex-1 gap-1.5"
        style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(54px, 1fr))` }}
      >
        {rows.map((row) => {
          const code = formatBayRowTierCode(bay, row, tier);
          const slot = slots.find((s) => s.coordinate.code === code);
          if (!slot) {
            return (
              <div
                key={code}
                className="flex h-11 items-center justify-center rounded border border-dashed border-border/50 bg-muted/10 font-mono text-[9px] text-muted-foreground/40"
                dir="ltr"
              >
                {code}
              </div>
            );
          }

          const isSelected = slot.id === selectedSlotId;
          const isMatch = matchingSlotIds.has(slot.id);
          const isHold =
            slot.clearanceStatus === 'on_hold' || slot.containerStatus === 'customs_hold';
          const isCleared =
            slot.clearanceStatus === 'approved' || slot.containerStatus === 'cleared';

          return (
            <button
              key={slot.id}
              type="button"
              onClick={() => onSelectSlot(slot)}
              aria-label={`${slot.coordinate.code} ${slot.containerNumber} ${(slot.grossWeightKg / 1000).toFixed(1)}t`}
              className={cn(
                'relative flex h-11 flex-col items-center justify-center rounded border px-1 text-center transition-all',
                slot.isDischarged
                  ? 'border-dashed border-border bg-muted/20 text-muted-foreground opacity-55'
                  : isHold
                    ? 'border-rose-500/70 bg-rose-500/15 text-foreground'
                    : slot.isReefer
                      ? 'border-cyan-500/70 bg-cyan-500/15 text-foreground'
                      : isCleared
                        ? 'border-emerald-500/60 bg-emerald-500/10 text-foreground'
                        : 'border-sky-500/40 bg-sky-500/10 text-foreground',
                slot.isTrackedDbRecord && 'ring-1 ring-amber-400/90',
                isSelected && 'ring-2 ring-primary ring-offset-1 ring-offset-background',
                !isMatch && 'opacity-25'
              )}
            >
              <div className="flex items-center gap-0.5 font-mono text-[9.5px] font-bold leading-none" dir="ltr">
                {slot.isReefer && <Snowflake className="h-2.5 w-2.5 text-cyan-400" aria-hidden="true" />}
                {slot.isHazmat && <Flame className="h-2.5 w-2.5 text-amber-400" aria-hidden="true" />}
                {isHold && <AlertTriangle className="h-2.5 w-2.5 text-rose-400" aria-hidden="true" />}
                <span>{slot.containerNumber.slice(-5)}</span>
              </div>
              <div className="mt-0.5 font-mono text-[9px] tabular-nums text-muted-foreground" dir="ltr">
                {slot.isDischarged
                  ? localize('OFF', 'مفرغ')
                  : `${(slot.grossWeightKg / 1000).toFixed(1)}t · ${slot.isoType}`}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ContainerSlotInspector({
  slot,
  bays,
  shiftBay,
  shiftRow,
  shiftTier,
  onChangeShiftBay,
  onChangeShiftRow,
  onChangeShiftTier,
  onApplyShift,
  onToggleDischarge,
  localize,
}: {
  slot: MappedContainerSlot;
  bays: ReturnType<typeof buildVesselSchematicModel>['bays'];
  shiftBay: string;
  shiftRow: string;
  shiftTier: string;
  onChangeShiftBay: (val: string) => void;
  onChangeShiftRow: (val: string) => void;
  onChangeShiftTier: (val: string) => void;
  onApplyShift: () => void;
  onToggleDischarge: () => void;
  localize: (en: string, ar: string) => string;
}) {
  const clearanceMeta = getClearanceBadgeMeta(slot.clearanceStatus, localize);
  const ClearanceIcon = clearanceMeta.icon;
  const targetBaySpec = bays.find((b) => b.bay === shiftBay) ?? bays[0];
  const side = getRowSideLabel(slot.coordinate.row);

  return (
    <div className="space-y-3.5 text-xs">
      <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-primary">
            <Box className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-mono" dir="ltr">
              {slot.coordinate.code}
            </span>
            <span>·</span>
            <span>
              {slot.coordinate.level === 'deck'
                ? localize('On Deck', 'على السطح')
                : localize('Under-Deck Hold', 'داخل العنبر')}
            </span>
            <span>·</span>
            <span>
              {side === 'port' ? localize('Port', 'يسار') : localize('Starboard', 'يمين')}
            </span>
          </div>
          <h3 className="mt-1 font-mono text-base font-bold text-foreground" dir="ltr">
            {slot.containerNumber}
          </h3>
          <p className="text-[11px] text-muted-foreground">
            {slot.isoType} ·{' '}
            {slot.isTrackedDbRecord
              ? localize('Tracked Active Container Record', 'سجل حاوية فعلي متتبع')
              : localize('Manifested Stowage Position (Sim)', 'موقع تخزين مسجل بالمنافيست')}
          </p>
        </div>

        <span className={cn('inline-flex items-center gap-1 text-[11px] font-semibold', clearanceMeta.textClass)}>
          <ClearanceIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{clearanceMeta.label}</span>
        </span>
      </div>

      {/* Cargo & Manifest Metadata */}
      <dl className="divide-y divide-border rounded-md border border-border">
        <div className="flex justify-between gap-3 px-3 py-2">
          <dt className="text-muted-foreground">{localize('Cargo Description', 'وصف البضاعة')}</dt>
          <dd className="text-end font-medium text-foreground">
            {localize(slot.cargoSummaryEn, slot.cargoSummaryAr)}
            {slot.hsCode && (
              <span className="ms-1 font-mono text-[11px] text-muted-foreground" dir="ltr">
                (HS {slot.hsCode})
              </span>
            )}
          </dd>
        </div>
        <div className="flex justify-between gap-3 px-3 py-2">
          <dt className="text-muted-foreground">{localize('Manifest #', 'رقم المنافيست')}</dt>
          <dd className="font-mono font-semibold text-foreground" dir="ltr">
            {slot.manifestNumber ?? '—'}
          </dd>
        </div>
        <div className="flex justify-between gap-3 px-3 py-2">
          <dt className="text-muted-foreground">{localize('Shipment / B/L', 'الشحنة / بوليصة الشحن')}</dt>
          <dd className="font-mono text-foreground" dir="ltr">
            {slot.isCommercialRedacted ? (
              <span className="inline-flex items-center gap-1 font-sans text-[11px] text-muted-foreground">
                <Lock className="h-3 w-3 text-primary" aria-hidden="true" />
                {localize('Protected Commercial B/L', 'بوليصة تجارية محمية')}
              </span>
            ) : (
              `${slot.shipmentRef ?? '—'} · ${slot.billOfLadingNumber ?? '—'}`
            )}
          </dd>
        </div>
        <div className="flex justify-between gap-3 px-3 py-2">
          <dt className="text-muted-foreground">{localize('Route (Origin → Dest)', 'المسار البحري')}</dt>
          <dd className="font-mono font-medium text-foreground" dir="ltr">
            {slot.originPortCode ?? 'AEJEA'} → {slot.destinationPortCode ?? 'YEADE'}
          </dd>
        </div>
        <div className="flex justify-between gap-3 px-3 py-2">
          <dt className="text-muted-foreground">{localize('Gross / Tare Mass', 'الوزن الإجمالي / الفارغ')}</dt>
          <dd className="font-mono tabular-nums text-foreground" dir="ltr">
            {slot.grossWeightKg.toLocaleString('en-US')} kg ({(slot.grossWeightKg / 1000).toFixed(1)} MT) · Tare{' '}
            {slot.tareWeightKg.toLocaleString('en-US')} kg
          </dd>
        </div>
        <div className="flex justify-between gap-3 px-3 py-2">
          <dt className="text-muted-foreground">{localize('CoG Coordinates (L/T/V)', 'إحداثيات الثقل')}</dt>
          <dd className="font-mono tabular-nums text-foreground" dir="ltr">
            X {slot.xMetersFromMidship >= 0 ? '+' : ''}
            {slot.xMetersFromMidship}m · Y {slot.yMetersFromCenterline >= 0 ? '+' : ''}
            {slot.yMetersFromCenterline}m · Z {slot.zMetersAboveKeel}m
          </dd>
        </div>
        {slot.isReefer && (
          <div className="flex justify-between gap-3 px-3 py-2">
            <dt className="text-muted-foreground">{localize('Reefer Telemetry', 'حرارة التبريد')}</dt>
            <dd className="font-mono tabular-nums text-cyan-400" dir="ltr">
              Set {slot.setTemperatureC?.toFixed(1)}°C · Actual {slot.currentTemperatureC?.toFixed(1)}°C
            </dd>
          </div>
        )}
        {!slot.isCommercialRedacted && slot.importerNameEn && (
          <div className="flex justify-between gap-3 px-3 py-2">
            <dt className="text-muted-foreground">{localize('Importer / Consignee', 'المستورد / المرسل إليه')}</dt>
            <dd className="text-end font-medium text-foreground">
              {localize(slot.importerNameEn, slot.importerNameAr ?? slot.importerNameEn)}
            </dd>
          </div>
        )}
        {slot.clearanceStepLabelEn && (
          <div className="flex justify-between gap-3 px-3 py-2">
            <dt className="text-muted-foreground">{localize('Clearance Stage', 'مرحلة التخليص')}</dt>
            <dd className="text-end font-medium text-foreground">
              {localize(slot.clearanceStepLabelEn, slot.clearanceStepLabelAr ?? slot.clearanceStepLabelEn)}
            </dd>
          </div>
        )}
      </dl>

      {slot.holdReasonEn && !slot.isCommercialRedacted && (
        <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200 dark:text-rose-200">
          <span className="font-semibold text-status-critical">
            {localize('Hold Notice:', 'سبب الإيقاف:')}
          </span>{' '}
          <span className="text-foreground">{localize(slot.holdReasonEn, slot.holdReasonAr ?? slot.holdReasonEn)}</span>
        </div>
      )}

      {/* Interactive Stowage Shift & Discharge Simulator */}
      <div className="rounded-md border border-border bg-muted/20 p-3">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          <Move className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <span>{localize('Simulate Stowage Shift (Updates CoG)', 'محاكاة نقل الحاوية وتحديث مركز الثقل')}</span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <select
            aria-label={localize('Target Bay', 'الخانة المستهدفة')}
            value={shiftBay}
            onChange={(e) => onChangeShiftBay(e.target.value)}
            className="rounded border border-input bg-background px-2 py-1.5 font-mono text-xs text-foreground"
          >
            {bays.map((b) => (
              <option key={b.bay} value={b.bay}>
                Bay {b.bay}
              </option>
            ))}
          </select>

          <select
            aria-label={localize('Target Row', 'الصف المستهدف')}
            value={shiftRow}
            onChange={(e) => onChangeShiftRow(e.target.value)}
            className="rounded border border-input bg-background px-2 py-1.5 font-mono text-xs text-foreground"
          >
            {(targetBaySpec?.rows ?? ['02', '01']).map((r) => (
              <option key={r} value={r}>
                Row {r} ({getRowSideLabel(r) === 'port' ? 'P' : 'S'})
              </option>
            ))}
          </select>

          <select
            aria-label={localize('Target Tier', 'الارتفاع المستهدف')}
            value={shiftTier}
            onChange={(e) => onChangeShiftTier(e.target.value)}
            className="rounded border border-input bg-background px-2 py-1.5 font-mono text-xs text-foreground"
          >
            {[...(targetBaySpec?.holdTiers ?? []), ...(targetBaySpec?.deckTiers ?? [])].map((t) => (
              <option key={t} value={t}>
                Tier {t}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onApplyShift}
            className="flex-1 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
          >
            {localize('Shift to Selected Slot', 'نقل إلى الموقع المحدد')}
          </button>

          <button
            type="button"
            onClick={onToggleDischarge}
            className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:border-primary/50 hover:text-primary"
          >
            {slot.isDischarged
              ? localize('Restore Onboard', 'إعادة للسفينة')
              : localize('Simulate Discharge', 'محاكاة التفريغ')}
          </button>
        </div>
      </div>
    </div>
  );
}

function MachineryZoneInspector({
  zone,
  ballastOverrides,
  onChangeBallast,
  localize,
}: {
  zone: MachineryZone;
  ballastOverrides: BallastOverrides;
  onChangeBallast: (key: 'aftBallastFactor' | 'fwdBallastFactor', factor: number) => void;
  localize: (en: string, ar: string) => string;
}) {
  const Icon =
    zone.category === 'power'
      ? Zap
      : zone.category === 'ballast' || zone.category === 'bunker'
        ? Droplets
        : zone.category === 'navigation'
          ? Compass
          : Wrench;

  const isAftBallast = zone.id === 'mach-ballast-aft';
  const isFwdBallast = zone.id === 'mach-ballast-fwd';
  const ballastKey = isAftBallast ? 'aftBallastFactor' : isFwdBallast ? 'fwdBallastFactor' : null;

  return (
    <div className="space-y-3.5 text-xs">
      <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-primary">
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-mono" dir="ltr">{zone.code}</span>
            <span>·</span>
            <span>{localize(zone.deckLevelEn, zone.deckLevelAr)}</span>
          </div>
          <h3 className="mt-1 text-base font-semibold text-foreground">
            {localize(zone.nameEn, zone.nameAr)}
          </h3>
        </div>
        <span
          className={cn(
            'font-semibold',
            zone.status === 'nominal' ? 'text-status-normal' : 'text-status-info'
          )}
        >
          {zone.status === 'nominal'
            ? localize('Operational', 'قيد التشغيل')
            : localize('Standby', 'استعداد')}
        </span>
      </div>

      <p className="leading-relaxed text-muted-foreground">
        {localize(zone.specsEn, zone.specsAr)}
      </p>

      <dl className="divide-y divide-border rounded-md border border-border">
        <div className="flex justify-between px-3 py-2">
          <dt className="text-muted-foreground">{localize('Longitudinal Station', 'الموقع الطولي')}</dt>
          <dd className="font-mono tabular-nums text-foreground" dir="ltr">
            {zone.xStartPct}% – {zone.xEndPct}% LOA
          </dd>
        </div>
        {zone.powerRatingKw !== undefined && (
          <div className="flex justify-between px-3 py-2">
            <dt className="text-muted-foreground">{localize('Rated Power', 'القدرة المقننة')}</dt>
            <dd className="font-mono tabular-nums text-foreground" dir="ltr">
              {zone.powerRatingKw.toLocaleString('en-US')} kW
            </dd>
          </div>
        )}
        {zone.capacityMt !== undefined && (
          <div className="flex justify-between px-3 py-2">
            <dt className="text-muted-foreground">{localize('Tank Load / Capacity', 'الحمولة / السعة')}</dt>
            <dd className="font-mono tabular-nums text-foreground" dir="ltr">
              {(zone.currentLoadMt ?? 0).toLocaleString('en-US')} / {zone.capacityMt.toLocaleString('en-US')} MT
            </dd>
          </div>
        )}
        {zone.temperatureC !== undefined && (
          <div className="flex justify-between px-3 py-2">
            <dt className="text-muted-foreground">{localize('Compartment Temp', 'حرارة القسم')}</dt>
            <dd className="font-mono tabular-nums text-foreground" dir="ltr">
              {zone.temperatureC} °C
            </dd>
          </div>
        )}
      </dl>

      {ballastKey && (
        <label className="block rounded-md border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between font-medium text-foreground">
            <span>{localize('Adjust Ballast Fill Level', 'ضبط نسبة امتلاء خزان الصابورة')}</span>
            <span className="font-mono text-primary" dir="ltr">
              {Math.round((ballastOverrides[ballastKey] ?? 1) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={20}
            max={140}
            step={5}
            value={Math.round((ballastOverrides[ballastKey] ?? 1) * 100)}
            onChange={(e) => onChangeBallast(ballastKey, Number(e.target.value) / 100)}
            className="mt-2 w-full accent-primary"
          />
        </label>
      )}
    </div>
  );
}

function BulkOrTankInspector({
  slot,
  isDischarged,
  onToggleDischarge,
  localize,
}: {
  slot: BulkHoldOrTankSlot;
  isDischarged: boolean;
  onToggleDischarge: () => void;
  localize: (en: string, ar: string) => string;
}) {
  const clearanceMeta = getClearanceBadgeMeta(slot.clearanceStatus, localize);
  const ClearanceIcon = clearanceMeta.icon;

  return (
    <div className="space-y-3.5 text-xs">
      <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
        <div>
          <div className="font-mono text-[11px] font-semibold text-primary" dir="ltr">
            {slot.code} · {slot.fillPct}% {localize('Filled', 'ممتلئ')}
          </div>
          <h3 className="mt-1 text-base font-semibold text-foreground">
            {localize(slot.nameEn, slot.nameAr)}
          </h3>
        </div>
        <span className={cn('inline-flex items-center gap-1 text-[11px] font-semibold', clearanceMeta.textClass)}>
          <ClearanceIcon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{clearanceMeta.label}</span>
        </span>
      </div>

      <dl className="divide-y divide-border rounded-md border border-border">
        <div className="flex justify-between gap-3 px-3 py-2">
          <dt className="text-muted-foreground">{localize('Commodity / Grade', 'نوع الشحنة')}</dt>
          <dd className="text-end font-medium text-foreground">
            {localize(slot.commodityEn, slot.commodityAr)}
          </dd>
        </div>
        <div className="flex justify-between gap-3 px-3 py-2">
          <dt className="text-muted-foreground">{localize('Loaded / Max Capacity', 'الكمية المحملة / السعة')}</dt>
          <dd className="font-mono tabular-nums text-foreground" dir="ltr">
            {slot.loadedMt.toLocaleString('en-US')} / {slot.capacityMt.toLocaleString('en-US')} MT
          </dd>
        </div>
        <div className="flex justify-between gap-3 px-3 py-2">
          <dt className="text-muted-foreground">{localize('Manifest / B/L', 'المنافيست / البوليصة')}</dt>
          <dd className="font-mono text-foreground" dir="ltr">
            {slot.isCommercialRedacted
              ? localize('Protected B/L', 'بوليصة محمية')
              : `${slot.manifestNumber ?? '—'} · ${slot.billOfLadingNumber ?? '—'}`}
          </dd>
        </div>
        <div className="flex justify-between gap-3 px-3 py-2">
          <dt className="text-muted-foreground">{localize('Route', 'المسار')}</dt>
          <dd className="font-mono text-foreground" dir="ltr">
            {slot.originPortCode ?? '—'} → {slot.destinationPortCode ?? 'YEADE'}
          </dd>
        </div>
        <div className="flex justify-between gap-3 px-3 py-2">
          <dt className="text-muted-foreground">{localize('Station LCG / VCG', 'مركز ثقل العنبر')}</dt>
          <dd className="font-mono tabular-nums text-foreground" dir="ltr">
            X {slot.xMetersFromMidship >= 0 ? '+' : ''}
            {slot.xMetersFromMidship}m · Z {slot.zMetersAboveKeel}m
          </dd>
        </div>
      </dl>

      <button
        type="button"
        onClick={onToggleDischarge}
        className="w-full rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90"
      >
        {isDischarged
          ? localize('Restore Cargo Load', 'استعادة الشحنة داخل العنبر')
          : localize('Simulate Hold / Tank Discharge', 'محاكاة تفريغ العنبر / الخزان')}
      </button>
    </div>
  );
}
