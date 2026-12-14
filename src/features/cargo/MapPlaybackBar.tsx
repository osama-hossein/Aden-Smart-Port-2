import { Crosshair, Pause, Play, RotateCcw } from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import { useLocale } from '../../app/providers/LocaleProvider';
import { cn } from '../../lib/utils';
import {
  formatSimulationClockOffset,
  type PlaybackSpeed,
  type SimulatedVesselFrame,
} from './vesselSimulationLogic';

interface MapPlaybackBarProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  onReset: () => void;
  speed: PlaybackSpeed;
  onSpeedChange: (speed: PlaybackSpeed) => void;
  progress: number;
  onProgressChange: (nextProgress: number) => void;
  followSelected: boolean;
  onToggleFollow: () => void;
  frames: SimulatedVesselFrame[];
  activeVesselId?: string;
  onSelectVessel: (vesselId: string) => void;
}

const SPEED_OPTIONS: PlaybackSpeed[] = [1, 2, 5];

export function MapPlaybackBar({
  isPlaying,
  onTogglePlay,
  onReset,
  speed,
  onSpeedChange,
  progress,
  onProgressChange,
  followSelected,
  onToggleFollow,
  frames,
  activeVesselId,
  onSelectVessel,
}: MapPlaybackBarProps) {
  const { localize, locale } = useLocale();
  const activeFrame = frames.find((f) => f.vesselId === activeVesselId) ?? frames[0];
  const progressPercent = Math.round(progress * 100);

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-testid="map-playback-bar"
        className="border-t bg-surface-sunken/70 px-4 py-3"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Transport Controls: Play/Pause, Reset, Speed Multiplier */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={
                isPlaying
                  ? localize('Pause simulation', 'إيقاف المحاكاة مؤقتاً')
                  : localize('Play simulation', 'تشغيل المحاكاة')
              }
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95 whitespace-nowrap shrink-0"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{localize('Pause', 'إيقاف')}</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{localize('Play', 'تشغيل')}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onReset}
              aria-label={localize('Reset timeline', 'إعادة ضبط الخط الزمني')}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{localize('Reset', 'إعادة')}</span>
            </button>

            {/* Speed Multiplier Segmented Control */}
            <div
              role="group"
              aria-label={localize('Simulation playback speed', 'سرعة تشغيل المحاكاة')}
              className="inline-flex items-center rounded-md border bg-background p-0.5"
            >
              {SPEED_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => onSpeedChange(option)}
                  aria-pressed={speed === option}
                  className={cn(
                    'rounded px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors whitespace-nowrap shrink-0',
                    speed === option
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {option}x
                </button>
              ))}
            </div>

            {/* Follow Vessel Camera Lock */}
            <button
              type="button"
              onClick={onToggleFollow}
              aria-pressed={followSelected}
              className={cn(
                'inline-flex min-h-[36px] items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0',
                followSelected
                  ? 'border-primary bg-primary/15 text-primary'
                  : 'bg-background text-muted-foreground hover:text-foreground'
              )}
            >
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{localize('Follow Vessel', 'تتبع الكاميرا')}</span>
            </button>
          </div>

          {/* Interactive Timeline Slider & Simulated Clock */}
          <div className="flex flex-1 flex-col gap-1 lg:max-w-md">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-muted-foreground">
                {localize('Voyage Timeline', 'الخط الزمني للمسار')}
              </span>
              <span
                dir="ltr"
                data-testid="simulation-clock-readout"
                className="font-mono font-semibold tabular-nums text-foreground"
              >
                {formatSimulationClockOffset(progress)} · {progressPercent}%
              </span>
            </div>

            <div dir="ltr" className="relative flex items-center">
              <div className="pointer-events-none absolute inset-x-0 h-1.5 overflow-hidden rounded-full bg-border">
                <motion.div
                  className="h-full origin-left bg-primary"
                  style={{ scaleX: progress }}
                  transition={{ duration: 0.08, ease: 'linear' }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={0.5}
                value={progress * 100}
                onChange={(e) => onProgressChange(Number(e.target.value) / 100)}
                aria-label={localize('Simulation timeline slider', 'شريط التقدم الزمني للمحاكاة')}
                className="relative z-10 h-5 w-full cursor-pointer appearance-none bg-transparent accent-primary"
              />
            </div>
          </div>

          {/* Tracked Vessel Selector & Live Telemetry Readout */}
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="sim-vessel-select" className="sr-only">
              {localize('Focus simulated vessel', 'اختيار السفينة المتتبعة')}
            </label>
            <select
              id="sim-vessel-select"
              value={activeFrame?.vesselId ?? ''}
              onChange={(e) => onSelectVessel(e.target.value)}
              className="min-h-[36px] max-w-[230px] rounded-md border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground focus:border-ring focus:outline-none"
            >
              {frames.map((frame) => {
                const name =
                  locale === 'ar' && frame.vesselNameAr
                    ? frame.vesselNameAr
                    : frame.vesselName.replace(' (Sim)', '');
                const status = locale === 'ar' ? frame.statusLabelAr : frame.statusLabelEn;
                return (
                  <option key={frame.vesselId} value={frame.vesselId}>
                    {name} ({status})
                  </option>
                );
              })}
            </select>

            {activeFrame && (
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="active-voyage-leg-status"
                  className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1.5 text-[11px] font-semibold text-primary whitespace-nowrap shrink-0"
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: activeFrame.colorHex }}
                    aria-hidden="true"
                  />
                  <span>
                    {locale === 'ar'
                      ? activeFrame.voyageLegLabelAr
                      : activeFrame.voyageLegLabelEn}
                  </span>
                </span>
                <div
                  dir="ltr"
                  data-testid="active-vessel-telemetry"
                  className="flex items-center gap-2 rounded-md border bg-background px-2.5 py-1.5 font-mono text-[11px] tabular-nums text-muted-foreground"
                >
                  <span className="font-semibold text-foreground">
                    {activeFrame.speedKnots.toFixed(1)} kn
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{String(activeFrame.headingDegrees).padStart(3, '0')}°</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}
