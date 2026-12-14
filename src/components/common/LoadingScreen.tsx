import { Anchor } from 'lucide-react';
import { useLocale } from '../../app/providers/LocaleProvider';

export function LoadingScreen() {
  const { t } = useLocale();

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[60vh] flex-col items-center justify-center px-6 py-16 text-center"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-primary">
        <Anchor className="h-5 w-5 animate-pulse" aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-base font-semibold text-foreground">
        {t.states.loadingTitle}
      </h2>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
        {t.states.loadingDesc}
      </p>

      {/* Geometry-matched skeleton strip */}
      <div className="mt-8 w-full max-w-md space-y-3">
        <div className="h-3 w-2/3 mx-auto rounded bg-secondary" />
        <div className="h-10 w-full rounded-md border border-border bg-card" />
        <div className="h-10 w-full rounded-md border border-border bg-card" />
      </div>
    </div>
  );
}
