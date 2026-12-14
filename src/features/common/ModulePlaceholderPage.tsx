import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { NavIcon } from '../../components/layout/NavIcon';
import type { AppRouteMeta } from '../../lib/navigation/routes';
import { getPermissionsSummaryForModule } from '../../lib/rbac/permissions';

export function ModulePlaceholderPage({ route }: { route: AppRouteMeta }) {
  const { t, localize } = useLocale();
  const { role, roleDefinition } = useAuth();

  const copy = t.routes[route.id];
  const grantedActions = getPermissionsSummaryForModule(role, route.access?.module);

  return (
    <div className="space-y-6">
      <section className="space-y-3 border-b border-border pb-6">
        <div className="flex items-center gap-2 text-xs font-medium text-primary">
          <span>{t.navGroups[route.group]}</span>
          <span aria-hidden="true">·</span>
          <span>{t.modulePlaceholder.kicker}</span>
        </div>

        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-primary">
            <NavIcon name={route.icon} className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {copy.label}
            </h1>
            <code className="font-mono text-xs text-muted-foreground" dir="ltr">
              {route.path}
            </code>
          </div>
        </div>

        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {copy.description}
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-lg border border-border bg-card p-4 space-y-1">
          <p className="text-xs text-muted-foreground">{t.modulePlaceholder.statusLabel}</p>
          <p className="text-sm font-medium text-status-nominal">
            {t.modulePlaceholder.statusValue}
          </p>
        </div>

        <div className="rounded-lg border border-border bg-card p-4 space-y-1">
          <p className="text-xs text-muted-foreground">{t.profileMenu.currentRole}</p>
          <p className="text-sm font-medium text-foreground">
            {localize(roleDefinition.labelEn, roleDefinition.labelAr)}
          </p>
        </div>

        <div className="rounded-lg border border-border bg-card p-4 space-y-1 sm:col-span-2 lg:col-span-1">
          <p className="text-xs text-muted-foreground">
            {t.modulePlaceholder.roleScopeLabel}
          </p>
          <code className="font-mono text-xs text-primary" dir="ltr">
            {grantedActions.length > 0 ? grantedActions.join(' · ') : 'staff_access'}
          </code>
        </div>
      </section>

      <div>
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-4 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring whitespace-nowrap"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
          <span>{t.modulePlaceholder.backToDashboard}</span>
        </Link>
      </div>
    </div>
  );
}
