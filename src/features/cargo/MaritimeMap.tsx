import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from 'react-leaflet';
import { Box, Building2, Compass, LocateFixed, Lock, Radio } from 'lucide-react';
import { useLocale } from '../../app/providers/LocaleProvider';
import { useTheme } from '../../app/providers/ThemeProvider';
import { cn } from '../../lib/utils';
import type {
  Berth,
  CargoItem,
  ClearanceWorkflow,
  Container,
  Manifest,
  PortCall,
  Shipment,
  Terminal,
  Vessel,
  Voyage,
} from '../../types/database';
import { PortYard3DVisualizerDrawer } from '../infrastructure/yard3d/PortYard3DVisualizerDrawer';
import { Vessel3DInspectorDrawer } from '../maritime/vessel3d/Vessel3DInspectorDrawer';
import { MapPlaybackBar } from './MapPlaybackBar';
import {
  ADEN_HARBOR_FAIRWAY_POLYLINE,
  buildVesselSimulationTracks,
  clampProgress,
  evaluateTrackAtTimeline,
  toLeafletLatLng,
  type PlaybackSpeed,
  type SimulatedVesselFrame,
} from './vesselSimulationLogic';

export interface MaritimeMapProps {
  terminals: Terminal[];
  berths: Berth[];
  vessels: Vessel[];
  voyages: Voyage[];
  portCalls: PortCall[];
  manifests?: Manifest[];
  shipments?: Shipment[];
  containers?: Container[];
  cargoItems?: CargoItem[];
  clearanceWorkflows?: ClearanceWorkflow[];
  activeVesselId?: string;
  activeVoyageId?: string;
  activeTerminalCode?: string;
  isPublicSafe?: boolean;
  onSelectVessel?: (vesselId: string) => void;
}

type ViewportCommand =
  | { kind: 'harbor'; seq: number }
  | { kind: 'regional'; seq: number }
  | { kind: 'route'; seq: number }
  | { kind: 'focus_vessel'; vesselId: string; seq: number };

const BASE_SWEEP_SECONDS = 24;

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function createTerminalIcon(code: string, isActive: boolean, isDark: boolean): L.DivIcon {
  return L.divIcon({
    className: 'aden-terminal-icon',
    html: `<div style="transform:translate(-50%, 10px);display:inline-flex;align-items:center;gap:4px;background:${isActive ? '#9a7b3c' : isDark ? '#0f1a2e' : '#ffffff'};color:${isActive ? '#ffffff' : isDark ? '#dfd0ae' : '#0b1322'};border:1.5px solid #c8ab6f;border-radius:5px;padding:2px 6px;font-family:monospace;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.35)">${escapeHtml(code)}</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createVesselIcon(
  frame: SimulatedVesselFrame,
  isSelected: boolean,
  isDark: boolean,
  displayName: string
): L.DivIcon {
  const size = isSelected ? 28 : 22;
  const ringBorder = isSelected ? '#c8ab6f' : '#ffffff';
  const labelHtml = isSelected
    ? `<div style="position:absolute;top:${size + 6}px;left:50%;transform:translateX(-50%);background:${isDark ? 'rgba(7,13,24,0.94)' : 'rgba(255,255,255,0.96)'};color:${isDark ? '#eef1f6' : '#0b1322'};border:1px solid #c8ab6f;border-radius:4px;padding:1px 7px;font-size:10px;font-weight:600;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.35);pointer-events:none">
        ${escapeHtml(displayName)} <span style="color:${isDark ? '#c8ab6f' : '#9a7b3c'};font-family:monospace">· ${frame.speedKnots.toFixed(1)}kn</span>
      </div>`
    : '';

  return L.divIcon({
    className: 'aden-vessel-marker',
    html: `<div style="position:relative;width:${size}px;height:${size}px">
      ${labelHtml}
      <div style="width:${size}px;height:${size}px;transform:rotate(${frame.headingDegrees}deg);border-radius:9999px;background:${frame.colorHex};border:2px solid ${ringBorder};display:flex;align-items:center;justify-content:center;box-shadow:0 2px 10px rgba(0,0,0,0.45);transition:background-color 180ms ease">
        <svg width="${isSelected ? 13 : 11}" height="${isSelected ? 13 : 11}" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 19 21 12 17 5 21 12 2"/></svg>
      </div>
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -Math.round(size / 2)],
  });
}

interface CameraControllerProps {
  viewportCommand: ViewportCommand;
  activeSeaLane: [number, number][];
  activeFrame?: SimulatedVesselFrame;
  followSelected: boolean;
  isPlaying: boolean;
}

function VesselCameraController({
  viewportCommand,
  activeSeaLane,
  activeFrame,
  followSelected,
  isPlaying,
}: CameraControllerProps) {
  const map = useMap();
  const lastCommandSeqRef = useRef<number>(0);
  const lastPanTimeRef = useRef<number>(0);
  const lastFocusVesselRef = useRef<string | undefined>(undefined);

  // Explicit camera commands (Harbor / Fit Route / Sea Corridor / Select Vessel)
  useEffect(() => {
    if (viewportCommand.seq === lastCommandSeqRef.current) return;
    lastCommandSeqRef.current = viewportCommand.seq;

    if (viewportCommand.kind === 'harbor') {
      map.flyTo([12.775, 44.962], 12, { animate: true, duration: 0.7 });
      return;
    }
    if (viewportCommand.kind === 'regional') {
      map.flyTo([16.5, 48.0], 5, { animate: true, duration: 0.8 });
      return;
    }
    if (viewportCommand.kind === 'route') {
      if (activeSeaLane.length >= 2) {
        map.fitBounds(L.latLngBounds(activeSeaLane), { padding: [44, 44], animate: true });
      } else {
        map.flyTo([12.75, 44.96], 11, { animate: true, duration: 0.7 });
      }
      return;
    }
    if (viewportCommand.kind === 'focus_vessel' && activeFrame) {
      map.flyTo(toLeafletLatLng(activeFrame.position), Math.max(map.getZoom(), 12), {
        animate: true,
        duration: 0.65,
      });
    }
  }, [viewportCommand, activeSeaLane, activeFrame, map]);

  // Fluid Leaflet follow-cam during playback or timeline scrubbing
  useEffect(() => {
    if (!followSelected || !activeFrame) return;

    const now = Date.now();
    const vesselChanged = lastFocusVesselRef.current !== activeFrame.vesselId;
    lastFocusVesselRef.current = activeFrame.vesselId;

    if (vesselChanged) {
      // Allow popup autoPan to finish cleanly on initial click before smooth follow panning kicks in
      lastPanTimeRef.current = now;
      return;
    }

    const minIntervalMs = isPlaying ? 260 : 120;
    if (now - lastPanTimeRef.current >= minIntervalMs) {
      map.panTo([activeFrame.position.lat, activeFrame.position.lng], {
        animate: true,
        duration: 0.35,
        easeLinearity: 0.3,
      });
      lastPanTimeRef.current = now;
    }
  }, [followSelected, activeFrame, isPlaying, map]);

  return null;
}

export function MaritimeMap({
  terminals,
  berths,
  vessels,
  voyages,
  portCalls,
  manifests,
  shipments,
  containers,
  cargoItems,
  clearanceWorkflows,
  activeVesselId,
  activeVoyageId,
  activeTerminalCode,
  isPublicSafe = false,
  onSelectVessel,
}: MaritimeMapProps) {
  const { localize, locale } = useLocale();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [internalSelectedVesselId, setInternalSelectedVesselId] = useState<string | undefined>(
    activeVesselId
  );
  const [open3DVesselId, setOpen3DVesselId] = useState<string | null>(null);
  const [open3DYardZone, setOpen3DYardZone] = useState<string | null>(null);
  const [viewportMode, setViewportMode] = useState<'harbor' | 'regional' | 'route'>('harbor');
  const [viewportCommand, setViewportCommand] = useState<ViewportCommand>({
    kind: 'harbor',
    seq: 0,
  });

  // Playback simulation state
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [progress, setProgress] = useState(0);
  const [followSelected, setFollowSelected] = useState(true);

  const tracks = useMemo(
    () =>
      buildVesselSimulationTracks({
        vessels,
        voyages,
        portCalls,
        terminals,
        berths,
        isPublicSafe,
      }),
    [vessels, voyages, portCalls, terminals, berths, isPublicSafe]
  );

  // Sync external selected vessel id while honoring public filtering
  useEffect(() => {
    if (activeVesselId && tracks.some((t) => t.vesselId === activeVesselId)) {
      setInternalSelectedVesselId(activeVesselId);
    } else if (!tracks.some((t) => t.vesselId === internalSelectedVesselId)) {
      const preferred =
        tracks.find((t) => t.motionProfile === 'round_trip_inbound_first') ?? tracks[0];
      setInternalSelectedVesselId(preferred?.vesselId);
    }
    // Only re-sync when external activeVesselId prop or track availability changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVesselId, tracks.length]);

  const effectiveVesselId =
    internalSelectedVesselId && tracks.some((t) => t.vesselId === internalSelectedVesselId)
      ? internalSelectedVesselId
      : tracks.find((t) => t.voyageId === activeVoyageId)?.vesselId ?? tracks[0]?.vesselId;

  // Smooth requestAnimationFrame simulation loop
  useEffect(() => {
    if (!isPlaying) return;

    let rafId = 0;
    let lastTimestamp = performance.now();

    const step = (now: number) => {
      const dtSeconds = Math.min(0.1, (now - lastTimestamp) / 1000);
      lastTimestamp = now;

      setProgress((prev) => {
        const next = prev + (dtSeconds * speed) / BASE_SWEEP_SECONDS;
        if (next >= 1) {
          setIsPlaying(false);
          return 1;
        }
        return clampProgress(next);
      });

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, speed]);

  const frames = useMemo(
    () => tracks.map((track) => evaluateTrackAtTimeline(track, progress)),
    [tracks, progress]
  );

  const activeTrack = useMemo(
    () =>
      tracks.find((t) => t.vesselId === effectiveVesselId) ??
      tracks.find((t) => t.voyageId === activeVoyageId) ??
      tracks[0],
    [tracks, effectiveVesselId, activeVoyageId]
  );

  const activeFrame = useMemo(
    () => frames.find((f) => f.vesselId === (activeTrack?.vesselId ?? effectiveVesselId)),
    [frames, activeTrack, effectiveVesselId]
  );

  const handleSelectVessel = useCallback(
    (vesselId: string, focusCamera = true) => {
      setInternalSelectedVesselId(vesselId);
      onSelectVessel?.(vesselId);
      if (focusCamera) {
        setViewportCommand((prev) => ({
          kind: 'focus_vessel',
          vesselId,
          seq: prev.seq + 1,
        }));
      }
    },
    [onSelectVessel]
  );

  const handleTogglePlay = () => {
    if (!isPlaying && progress >= 0.995) {
      setProgress(0);
    }
    setIsPlaying((prev) => !prev);
  };

  const handleReset = () => {
    setIsPlaying(false);
    setProgress(0);
  };

  const handleProgressChange = (nextProgress: number) => {
    setProgress(clampProgress(nextProgress));
  };

  const publicSafeBerths = isPublicSafe
    ? berths.filter((b) => b.isPublicSchedule !== false)
    : berths;
  const publicSafeTerminals = isPublicSafe
    ? terminals.filter((t) => t.isPublicSchedule !== false)
    : terminals;

  return (
    <div
      data-testid="maritime-map-module"
      className="overflow-hidden rounded-lg border bg-card"
    >
      {/* Map Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-surface-sunken/50 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-primary" aria-hidden="true" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs font-semibold text-foreground">
                {localize(
                  'Port of Aden Interactive Maritime Chart',
                  'الخريطة البحرية التفاعلية لميناء عدن'
                )}
              </h3>
              {isPublicSafe && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-primary">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  <span>{localize('Public-Safe', 'عرض عام آمن')}</span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {localize(
                'Simulated vessel movement along Voyage & Port Call waypoints — not live AIS telemetry.',
                'محاكاة حركة السفن عبر نقاط مسار الرحلات والزيارات — بيانات محاكاة وليست بث AIS مباشر.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setViewportMode('harbor');
              setViewportCommand((prev) => ({ kind: 'harbor', seq: prev.seq + 1 }));
            }}
            className={cn(
              'inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0',
              viewportMode === 'harbor'
                ? 'border-primary bg-primary text-primary-foreground'
                : 'bg-background text-muted-foreground hover:text-foreground'
            )}
          >
            <LocateFixed className="h-3 w-3" aria-hidden="true" />
            <span>{localize('Aden Harbor', 'مرفأ عدن')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setViewportMode('route');
              setViewportCommand((prev) => ({ kind: 'route', seq: prev.seq + 1 }));
            }}
            className={cn(
              'inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0',
              viewportMode === 'route'
                ? 'border-primary bg-primary text-primary-foreground'
                : 'bg-background text-muted-foreground hover:text-foreground'
            )}
          >
            <Compass className="h-3 w-3" aria-hidden="true" />
            <span>{localize('Fit Voyage Route', 'مسار الرحلة')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setViewportMode('regional');
              setViewportCommand((prev) => ({ kind: 'regional', seq: prev.seq + 1 }));
            }}
            className={cn(
              'rounded border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0',
              viewportMode === 'regional'
                ? 'border-primary bg-primary text-primary-foreground'
                : 'bg-background text-muted-foreground hover:text-foreground'
            )}
          >
            {localize('Sea Corridor', 'الممر البحري')}
          </button>
          <button
            type="button"
            data-testid="map-launch-3d-yard-btn"
            onClick={() => setOpen3DYardZone(activeTerminalCode || 'all')}
            className="inline-flex items-center gap-1 rounded border border-primary/60 bg-primary/15 px-2.5 py-1 text-[11px] font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground whitespace-nowrap shrink-0"
          >
            <Building2 className="h-3 w-3" aria-hidden="true" />
            <span>{localize('3D Port Yard', 'ساحة الميناء 3D')}</span>
          </button>
        </div>
      </div>

      {/* React Leaflet Map Canvas */}
      <div
        className={cn(
          'aden-leaflet-container relative z-0 h-[380px] w-full sm:h-[440px]',
          isDark ? 'aden-map-dark bg-[#070d18]' : 'aden-map-light bg-[#dbe5f0]'
        )}
      >
        <MapContainer
          center={[12.775, 44.962]}
          zoom={12}
          minZoom={3}
          maxZoom={17}
          className="h-full w-full"
          attributionControl
          zoomControl
        >
          <TileLayer
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={18}
            attribution="© OpenStreetMap"
          />

          <VesselCameraController
            viewportCommand={viewportCommand}
            activeSeaLane={activeTrack?.seaLaneCoordinates ?? []}
            activeFrame={activeFrame}
            followSelected={followSelected}
            isPlaying={isPlaying}
          />

          {/* Aden Deep-Water Shipping Channel Reference */}
          <Polyline
            positions={ADEN_HARBOR_FAIRWAY_POLYLINE}
            pathOptions={{
              color: isDark ? '#38bdf8' : '#0284c7',
              weight: 1.5,
              opacity: 0.35,
              dashArray: '4 8',
              interactive: false,
            }}
          />

          {/* Voyage Sea-Lane Polylines */}
          {tracks.map((track) => {
            if (track.seaLaneCoordinates.length < 2) return null;
            const isHighlighted = track.vesselId === activeTrack?.vesselId;
            return (
              <Polyline
                key={`lane-${track.vesselId}`}
                positions={track.seaLaneCoordinates}
                pathOptions={{
                  color: isHighlighted ? '#c8ab6f' : isDark ? '#60a5fa' : '#1d4ed8',
                  weight: isHighlighted ? 2.5 : 1.25,
                  opacity: isHighlighted ? 0.85 : 0.35,
                  dashArray: isHighlighted ? undefined : '6 6',
                }}
              />
            );
          })}

          {/* Bidirectional Harbor Approach & Departure Channels for Active Vessel */}
          {activeTrack && activeTrack.inboundWaypoints.length >= 2 && (
            <Polyline
              positions={activeTrack.inboundWaypoints.map(toLeafletLatLng)}
              pathOptions={{
                color: '#c8ab6f',
                weight: activeFrame?.voyageLegStatus === 'inbound_to_berth' ? 3 : 1.75,
                opacity: activeFrame?.voyageLegStatus === 'inbound_to_berth' ? 0.95 : 0.45,
                dashArray: '4 6',
              }}
            />
          )}

          {activeTrack && activeTrack.outboundWaypoints.length >= 2 && (
            <Polyline
              positions={activeTrack.outboundWaypoints.map(toLeafletLatLng)}
              pathOptions={{
                color: '#38bdf8',
                weight: activeFrame?.voyageLegStatus === 'outbound_departing' ? 3 : 1.75,
                opacity: activeFrame?.voyageLegStatus === 'outbound_departing' ? 0.95 : 0.4,
                dashArray: '6 5',
              }}
            />
          )}

          {/* Terminal Markers */}
          {publicSafeTerminals.map((term) => {
            const isActiveTerm = term.code === activeTerminalCode;
            const icon = createTerminalIcon(term.code, isActiveTerm, isDark);
            return (
              <Marker
                key={term.id}
                position={toLeafletLatLng(term.coordinates)}
                icon={icon}
              >
                <Popup>
                  <div className="min-w-[170px] space-y-1 text-xs">
                    <p className="font-semibold text-foreground">
                      {locale === 'ar' ? term.nameAr : term.nameEn}
                    </p>
                    <p className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                      {term.code} · {term.maxDraftMeters}m {localize('max draft', 'أقصى غاطس')}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {localize('Utilization:', 'الإشغال:')}{' '}
                      <span className="font-mono font-semibold text-foreground">
                        {term.currentUtilizationPercent}%
                      </span>
                    </p>
                    <div className="border-t border-border pt-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpen3DYardZone(term.code);
                        }}
                        className="flex w-full items-center justify-center gap-1.5 rounded-md bg-primary px-2.5 py-1.5 text-[11px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 whitespace-nowrap"
                      >
                        <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{localize('Inspect Yard in 3D', 'معاينة الساحة 3D')}</span>
                      </button>
                    </div>
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {/* Berth Markers */}
          {publicSafeBerths.map((berth) => {
            const berthColor =
              berth.status === 'available'
                ? '#10b981'
                : berth.status === 'occupied'
                  ? '#3b82f6'
                  : berth.status === 'reserved'
                    ? '#f59e0b'
                    : '#ef4444';
            return (
              <CircleMarker
                key={berth.id}
                center={toLeafletLatLng(berth.coordinates)}
                radius={5}
                pathOptions={{
                  color: '#070d18',
                  weight: 1.5,
                  fillColor: berthColor,
                  fillOpacity: 0.95,
                }}
              >
                <Popup>
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold text-foreground">
                      <span dir="ltr" className="font-mono">
                        {berth.code}
                      </span>{' '}
                      — {locale === 'ar' ? berth.nameAr : berth.nameEn}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {localize('Status:', 'الحالة:')} {berth.status} · {berth.maxDraftMeters}m
                    </p>
                    {!isPublicSafe && berth.currentVesselName && (
                      <p className="text-[11px] font-medium text-primary">
                        {berth.currentVesselName}
                      </p>
                    )}
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}

          {/* Animated Simulated Vessel Markers */}
          {frames.map((frame) => {
            const isSelected = frame.vesselId === activeTrack?.vesselId;
            const displayName =
              locale === 'ar' && frame.vesselNameAr
                ? frame.vesselNameAr.replace(' (محاكاة)', '')
                : frame.vesselName.replace(' (Sim)', '');
            const vesselIcon = createVesselIcon(frame, isSelected, isDark, displayName);

            const statusLabel = locale === 'ar' ? frame.statusLabelAr : frame.statusLabelEn;
            const legLabel = locale === 'ar' ? frame.voyageLegLabelAr : frame.voyageLegLabelEn;
            const markerLabel = `${displayName} (${legLabel} · ${statusLabel})`;

            return (
              <Marker
                key={frame.vesselId}
                position={toLeafletLatLng(frame.position)}
                icon={vesselIcon}
                title={markerLabel}
                alt={markerLabel}
                eventHandlers={{
                  click: () => handleSelectVessel(frame.vesselId, false),
                }}
              >
                <Popup autoPanPaddingTopLeft={[28, 36]} autoPanPaddingBottomRight={[28, 28]}>
                  <div className="min-w-[225px] space-y-2 text-xs">
                    <div className="border-b border-border pb-1.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                        {localize('Simulated Position', 'موقع محاكاة')}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-foreground">
                        {locale === 'ar' && frame.vesselNameAr
                          ? frame.vesselNameAr
                          : frame.vesselName}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="inline-block h-2 w-2 rounded-full"
                            style={{ backgroundColor: frame.colorHex }}
                          />
                          <span className="font-medium text-foreground">{statusLabel}</span>
                        </span>
                        <span className="text-muted-foreground" aria-hidden="true">·</span>
                        <span
                          data-testid="popup-voyage-leg-status"
                          className="font-semibold text-primary"
                        >
                          {legLabel}
                        </span>
                      </div>
                    </div>

                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                      <div>
                        <dt className="text-muted-foreground">IMO</dt>
                        <dd dir="ltr" className="font-mono font-semibold text-foreground tabular-nums">
                          {frame.imoNumber}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">
                          {localize('Speed', 'السرعة')}
                        </dt>
                        <dd dir="ltr" className="font-mono font-semibold text-foreground tabular-nums">
                          {frame.speedKnots.toFixed(1)} kn
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">
                          {localize('Course', 'الاتجاه')}
                        </dt>
                        <dd dir="ltr" className="font-mono font-semibold text-foreground tabular-nums">
                          {String(frame.headingDegrees).padStart(3, '0')}°
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">
                          {localize('Destination', 'الوجهة')}
                        </dt>
                        <dd className="font-medium text-foreground">
                          {locale === 'ar'
                            ? frame.destinationLabelAr
                            : frame.destinationLabelEn}
                        </dd>
                      </div>
                    </dl>

                    {frame.isPublicSafe ? (
                      <p className="border-t border-border pt-1.5 text-[10px] text-muted-foreground">
                        {localize(
                          'Public view · Commercial cargo & agent data hidden.',
                          'عرض عام · بيانات الوكلاء والحمولة التجارية محجوبة.'
                        )}
                      </p>
                    ) : (
                      (frame.voyageNumber || frame.agentNameEn) && (
                        <div className="space-y-0.5 border-t border-border pt-1.5 text-[11px] text-muted-foreground">
                          {frame.voyageNumber && (
                            <p>
                              {localize('Voyage:', 'الرحلة:')}{' '}
                              <span dir="ltr" className="font-mono text-foreground">
                                {frame.voyageNumber}
                              </span>
                            </p>
                          )}
                          {frame.agentNameEn && (
                            <p className="truncate">
                              {localize('Agent:', 'الوكيل:')}{' '}
                              <span className="text-foreground">
                                {locale === 'ar' && frame.agentNameAr
                                  ? frame.agentNameAr
                                  : frame.agentNameEn}
                              </span>
                            </p>
                          )}
                        </div>
                      )
                    )}

                    <div className="border-t border-border pt-2">
                      <button
                        type="button"
                        data-testid="map-launch-3d-view-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpen3DVesselId(frame.vesselId);
                        }}
                        className="flex w-full items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-[11px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 whitespace-nowrap"
                      >
                        <Box className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{localize('Launch 3D Cargo View', 'عرض الشحنة ثلاثي الأبعاد')}</span>
                      </button>
                    </div>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>

      {/* Dedicated Interactive Playback Control Bar */}
      <MapPlaybackBar
        isPlaying={isPlaying}
        onTogglePlay={handleTogglePlay}
        onReset={handleReset}
        speed={speed}
        onSpeedChange={setSpeed}
        progress={progress}
        onProgressChange={handleProgressChange}
        followSelected={followSelected}
        onToggleFollow={() => setFollowSelected((prev) => !prev)}
        frames={frames}
        activeVesselId={activeTrack?.vesselId}
        onSelectVessel={handleSelectVessel}
      />

      {/* Color-Coded Status & Coordinates Legend Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-background px-4 py-2 text-[11px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#10b981]" />
            <span>{localize('Berthed / Cargo Ops', 'راسية / عمليات تفريغ')}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#3b82f6]" />
            <span>{localize('In Transit', 'في المسار البحري')}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#f59e0b]" />
            <span>{localize('Anchored', 'في المخطاف')}</span>
          </span>
        </div>
        <span dir="ltr" className="font-mono tabular-nums">
          {activeFrame
            ? `${activeFrame.position.lat.toFixed(4)}°N, ${activeFrame.position.lng.toFixed(4)}°E · YEADE`
            : '12.7855°N, 44.9745°E · YEADE'}
        </span>
      </div>

      {/* Dedicated Slide-Over 3D Vessel & Container Cargo Visualizer (mounts WebGL only when open) */}
      <Vessel3DInspectorDrawer
        isOpen={Boolean(open3DVesselId)}
        onClose={() => setOpen3DVesselId(null)}
        vessel={vessels.find((v) => v.id === open3DVesselId) ?? null}
        vesselId={open3DVesselId}
        voyages={voyages}
        portCalls={portCalls}
        manifests={manifests}
        shipments={shipments}
        containers={containers}
        cargoItems={cargoItems}
        clearanceWorkflows={clearanceWorkflows}
        isPublicSafe={isPublicSafe}
      />

      {/* Dedicated Slide-Over 3D Port Terminal & Yard Cargo Visualizer (mounts WebGL only when open) */}
      <PortYard3DVisualizerDrawer
        isOpen={Boolean(open3DYardZone)}
        initialZoneKey={open3DYardZone ?? 'all'}
        terminals={terminals}
        containers={containers}
        shipments={shipments}
        cargoItems={cargoItems}
        clearanceWorkflows={clearanceWorkflows}
        isPublicSafe={isPublicSafe}
        onClose={() => setOpen3DYardZone(null)}
      />
    </div>
  );
}
