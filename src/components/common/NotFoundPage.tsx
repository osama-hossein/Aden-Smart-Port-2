import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { useLocale } from '../../app/providers/LocaleProvider';

export function NotFoundPage() {
  const { t } = useLocale();

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 py-16 text-center">
      <p className="font-mono text-5xl font-semibold tabular-nums text-primary" dir="ltr">
        {t.states.notFoundCode}
      </p>
      <h1 className="mt-4 text-balance text-2xl font-semibold text-foreground">
        {t.states.notFoundTitle}
      </h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
        {t.states.notFoundDesc}
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring whitespace-nowrap"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
          <span>{t.states.returnDashboard}</span>
        </Link>
        <Link
          to="/portal"
          className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-4 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring whitespace-nowrap"
        >
          <Compass className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <span>{t.states.openPublicPortal}</span>
        </Link>
      </div>
    </div>
  );
}
