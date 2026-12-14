import { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { Anchor, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { getGroupedRoutes } from '../../lib/navigation/routes';
import { cn } from '../../lib/utils';
import { NavIcon } from './NavIcon';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { t, locale, localize } = useLocale();
  const { canAccess, roleDefinition } = useAuth();

  const groupedRoutes = getGroupedRoutes()
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canAccess(item.access)),
    }))
    .filter((group) => group.items.length > 0);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileOpen, onCloseMobile]);

  const renderNavContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col bg-surface-sidebar text-surface-sidebar-foreground">
      {/* Brand Row */}
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-surface-sidebar-border px-3',
          isCompact ? 'justify-center' : 'justify-between gap-2'
        )}
      >
        <NavLink
          to="/dashboard"
          onClick={onCloseMobile}
          className={cn(
            'flex items-center gap-2.5 overflow-hidden rounded-md px-1.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            isCompact && 'justify-center px-0'
          )}
          title={t.brand.name}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-primary/35 bg-primary/15 text-primary">
            <Anchor className="h-4 w-4" aria-hidden="true" />
          </span>
          {!isCompact && (
            <span className="truncate text-[13.5px] font-semibold tracking-tight text-surface-sidebar-foreground">
              {t.brand.name}
            </span>
          )}
        </NavLink>

        {/* Desktop collapse button (only mounted when expanded) */}
        {!isCompact && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={t.header.collapseSidebar}
            title={t.header.collapseSidebar}
            className="hidden lg:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-surface-sidebar-muted transition-colors hover:bg-white/10 hover:text-surface-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <PanelLeftClose className="h-4 w-4 rtl:scale-x-[-1]" aria-hidden="true" />
          </button>
        )}

        {/* Mobile close button */}
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label={t.header.closeSidebar}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-surface-sidebar-muted transition-colors hover:bg-white/10 hover:text-surface-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Expand button when collapsed on desktop */}
      {isCompact && (
        <div className="hidden lg:flex justify-center border-b border-surface-sidebar-border py-2">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={t.header.expandSidebar}
            title={t.header.expandSidebar}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-surface-sidebar-muted transition-colors hover:bg-white/10 hover:text-surface-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <PanelLeftOpen className="h-4 w-4 rtl:scale-x-[-1]" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Navigation Groups */}
      <nav
        aria-label={t.brand.name}
        className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5"
      >
        {groupedRoutes.map((group) => (
          <div key={group.key} className="space-y-1">
            {!isCompact ? (
              <div className="px-2.5 pb-1 text-[11px] font-medium tracking-wider text-surface-sidebar-muted">
                {t.navGroups[group.key]}
              </div>
            ) : (
              <div className="mx-auto my-2 h-px w-6 bg-surface-sidebar-border" />
            )}

            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const label = t.routes[item.id].label;
                return (
                  <li key={item.path}>
                    <NavLink
                      to={item.path}
                      onClick={onCloseMobile}
                      title={isCompact ? label : undefined}
                      aria-label={label}
                      className={({ isActive }) =>
                        cn(
                          'group flex h-9 items-center rounded-md text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          isCompact ? 'justify-center px-0' : 'gap-2.5 px-2.5',
                          isActive
                            ? 'bg-primary/15 text-champagne-300 font-medium border border-primary/25'
                            : 'text-surface-sidebar-muted hover:bg-white/5 hover:text-surface-sidebar-foreground border border-transparent'
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <NavIcon
                            name={item.icon}
                            className={cn(
                              'h-4 w-4 shrink-0 transition-colors',
                              isActive
                                ? 'text-primary'
                                : 'text-surface-sidebar-muted group-hover:text-surface-sidebar-foreground'
                            )}
                          />
                          {!isCompact && (
                            <span className="truncate whitespace-nowrap">{label}</span>
                          )}
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Role Footer */}
      <div className="shrink-0 border-t border-surface-sidebar-border p-3">
        {isCompact ? (
          <div
            className="mx-auto flex h-8 w-8 items-center justify-center rounded-md bg-white/5 font-mono text-[11px] font-medium text-primary"
            title={localize(roleDefinition.labelEn, roleDefinition.labelAr)}
          >
            {locale === 'ar' ? 'د' : roleDefinition.labelEn.slice(0, 2).toUpperCase()}
          </div>
        ) : (
          <div className="rounded-md border border-surface-sidebar-border bg-white/[0.03] px-2.5 py-2">
            <p className="text-[11px] text-surface-sidebar-muted">
              {t.profileMenu.currentRole}
            </p>
            <p className="truncate text-xs font-medium text-surface-sidebar-foreground">
              {localize(roleDefinition.labelEn, roleDefinition.labelAr)}
            </p>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside
        data-testid="desktop-sidebar"
        data-collapsed={collapsed ? 'true' : 'false'}
        className={cn(
          'hidden lg:block shrink-0 border-e border-surface-sidebar-border transition-[width] duration-200 ease-out',
          collapsed ? 'w-[68px]' : 'w-[276px]'
        )}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(collapsed)}</div>
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            data-testid="mobile-sidebar"
            className="fixed inset-y-0 start-0 z-50 w-[272px] max-w-[85vw] border-e border-surface-sidebar-border shadow-2xl"
          >
            {renderNavContent(false)}
          </aside>
        </div>
      )}
    </>
  );
}
