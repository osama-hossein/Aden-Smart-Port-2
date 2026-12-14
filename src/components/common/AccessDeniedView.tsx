import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import type { RouteAccessRequirement } from '../../lib/rbac/permissions';

export function AccessDeniedView({
  requirement,
}: {
  requirement?: RouteAccessRequirement;
}) {
  const { t, localize } = useLocale();
  const { roleDefinition } = useAuth();

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 py-14 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-status-critical/30 bg-status-critical/10 text-status-critical">
        <ShieldAlert className="h-5 w-5" aria-hidden="true" />
      </div>

      <h1 className="mt-4 text-xl font-semibold text-foreground">
        {t.states.accessDeniedTitle}
      </h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
        {t.states.accessDeniedDesc}
      </p>

      <div className="mt-6 w-full max-w-md divide-y divide-border overflow-hidden rounded-lg border border-border bg-card text-start text-xs">
        <div className="flex items-center justify-between gap-4 px-4 py-3">
          <span className="text-muted-foreground">{t.states.accessDeniedRoleLabel}</span>
          <span className="font-medium text-foreground">
            {localize(roleDefinition.labelEn, roleDefinition.labelAr)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 px-4 py-3">
          <span className="text-muted-foreground">
            {t.states.accessDeniedRequiredLabel}
          </span>
          <code className="font-mono text-primary" dir="ltr">
            {requirement?.module
              ? `${requirement.module} (${(requirement.anyAction ?? ['read']).join(' | ')})`
              : 'internal_staff'}
          </code>
        </div>
      </div>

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
          <span>{t.states.openPublicPortal}</span>
        </Link>
      </div>
    </div>
  );
}
