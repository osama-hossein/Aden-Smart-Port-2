import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Languages,
  Menu,
  Moon,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { useTheme } from '../../app/providers/ThemeProvider';
import { buildBreadcrumbs } from '../../lib/navigation/routes';
import { cn } from '../../lib/utils';
import { RBAC_ROLES, UserRole } from '../../types/database';

interface TopHeaderProps {
  onOpenMobileSidebar: () => void;
  onOpenSearch: () => void;
  onOpenCopilot: () => void;
  onOpenNotifications: () => void;
  unreadCount: number;
}

export function TopHeader({
  onOpenMobileSidebar,
  onOpenSearch,
  onOpenCopilot,
  onOpenNotifications,
  unreadCount,
}: TopHeaderProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { t, locale, toggleLocale, localize } = useLocale();
  const { theme, toggleTheme } = useTheme();
  const { role, roleDefinition, user, switchRole, canAccess } = useAuth();

  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  const breadcrumbs = buildBreadcrumbs(pathname, t);
  const currentBreadcrumb = breadcrumbs[breadcrumbs.length - 1];

  useEffect(() => {
    if (!profileOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [profileOpen]);

  const handleSelectRole = (nextRole: UserRole) => {
    switchRole(nextRole);
    setProfileOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 h-16 shrink-0 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
      <div className="flex h-full items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
        {/* Start Zone: Mobile Sidebar Trigger + Breadcrumbs */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label={t.header.openSidebar}
            className="inline-flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>

          {/* Desktop Breadcrumb Trail */}
          <nav
            aria-label="Breadcrumb"
            className="hidden md:flex min-w-0 items-center gap-1.5 text-sm"
          >
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <div key={`${crumb.label}-${idx}`} className="flex min-w-0 items-center gap-1.5">
                  {idx > 0 && (
                    <ChevronRight
                      className="h-3.5 w-3.5 shrink-0 text-muted-foreground rtl:rotate-180"
                      aria-hidden="true"
                    />
                  )}
                  {crumb.path && !isLast ? (
                    <Link
                      to={crumb.path}
                      className="truncate whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:underline"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span
                      className={cn(
                        'truncate whitespace-nowrap',
                        isLast ? 'font-medium text-foreground' : 'text-muted-foreground'
                      )}
                    >
                      {crumb.label}
                    </span>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Compact Mobile Current Route Title */}
          <span className="truncate text-sm font-medium text-foreground md:hidden">
            {currentBreadcrumb?.label ?? t.brand.name}
          </span>
        </div>

        {/* End Zone: Search (Cmd+K), Notifications, Language, Theme, Profile/RBAC */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {/* Operations Copilot Trigger */}
          <button
            type="button"
            onClick={onOpenCopilot}
            aria-label={localize('Open Operations Copilot', 'فتح المساعد التشغيلي')}
            className="inline-flex h-8 w-8 sm:h-9 sm:w-auto items-center justify-center sm:gap-1.5 rounded-md border border-primary/40 bg-primary/10 sm:px-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
            <span className="hidden lg:inline">
              {localize('Copilot', 'المساعد')}
            </span>
          </button>

          {/* Global Search Trigger */}
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label={t.header.searchTrigger}
            className="inline-flex h-8 w-8 sm:h-9 sm:w-auto items-center justify-center sm:gap-2 rounded-md border border-border bg-card sm:px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring whitespace-nowrap shrink-0"
          >
            <Search className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">{t.header.searchPlaceholder}</span>
            <kbd
              dir="ltr"
              className="hidden lg:inline-flex items-center rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground"
            >
              ⌘K
            </kbd>
          </button>

          {/* Notification Center Drawer Trigger */}
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label={t.header.notifications}
            className="relative inline-flex h-8 sm:h-9 items-center gap-1 rounded-md border border-border bg-card px-2 sm:px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring whitespace-nowrap shrink-0"
          >
            <Bell className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
            {unreadCount > 0 && (
              <span
                className="font-mono text-[11px] font-semibold tabular-nums text-primary"
                dir="ltr"
              >
                {unreadCount}
              </span>
            )}
          </button>

          {/* Language Switcher (AR/EN) */}
          <button
            type="button"
            onClick={toggleLocale}
            aria-label={t.header.languageSwitch}
            className="inline-flex h-8 sm:h-9 items-center gap-1 sm:gap-1.5 rounded-md border border-border bg-card px-2 sm:px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring whitespace-nowrap shrink-0"
          >
            <Languages className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{t.header.languageSwitch}</span>
            <span className="sm:hidden font-mono text-[11px]">
              {locale === 'en' ? 'AR' : 'EN'}
            </span>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? t.header.themeToLight : t.header.themeToDark}
            title={theme === 'dark' ? t.header.themeToLight : t.header.themeToDark}
            className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-md border border-border bg-card text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-primary" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 text-primary" aria-hidden="true" />
            )}
          </button>

          {/* User Profile & RBAC Role Switcher */}
          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => setProfileOpen((prev) => !prev)}
              aria-expanded={profileOpen}
              aria-haspopup="menu"
              aria-label={t.header.profileMenu}
              className="inline-flex h-8 sm:h-9 items-center gap-1.5 sm:gap-2 rounded-md border border-border bg-card ps-1.5 pe-2 sm:ps-2 sm:pe-2.5 text-start transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring whitespace-nowrap shrink-0"
            >
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-primary/15 font-mono text-[11px] font-semibold text-primary"
                dir="ltr"
              >
                {user.initials}
              </span>
              <span className="hidden xl:flex flex-col leading-tight">
                <span className="text-xs font-medium text-foreground">
                  {localize(user.fullNameEn, user.fullNameAr)}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {localize(roleDefinition.labelEn, roleDefinition.labelAr)}
                </span>
              </span>
              <ChevronDown
                className={cn(
                  'h-3.5 w-3.5 text-muted-foreground transition-transform duration-150',
                  profileOpen && 'rotate-180'
                )}
                aria-hidden="true"
              />
            </button>

            {profileOpen && (
              <div
                role="menu"
                aria-label={t.header.profileMenu}
                className="absolute end-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-xl"
              >
                {/* Active User Identity */}
                <div className="border-b border-border px-4 py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground">
                      {t.profileMenu.signedInAs}
                    </span>
                    <span className="text-[11px] font-medium text-primary">
                      {roleDefinition.isInternalStaff
                        ? t.profileMenu.internalStaff
                        : t.profileMenu.externalPartner}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-foreground">
                    {localize(user.fullNameEn, user.fullNameAr)}
                  </p>
                  <p className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                    {user.email}
                  </p>
                </div>

                {/* Quick RBAC Role Switcher */}
                <div className="p-2">
                  <div className="flex items-center gap-1.5 px-2 py-1.5">
                    <Shield className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
                    <span className="text-xs font-medium text-foreground">
                      {t.profileMenu.switchRoleLabel}
                    </span>
                  </div>
                  <p className="px-2 pb-2 text-[11px] leading-snug text-muted-foreground">
                    {t.profileMenu.roleSimulationNote}
                  </p>

                  <div className="max-h-60 overflow-y-auto space-y-0.5">
                    {RBAC_ROLES.map((item) => {
                      const active = item.role === role;
                      return (
                        <button
                          key={item.role}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => handleSelectRole(item.role)}
                          className={cn(
                            'flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-start text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            active
                              ? 'bg-primary/15 text-foreground font-medium'
                              : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                          )}
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">
                              {localize(item.labelEn, item.labelAr)}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {localize(item.scopeSummaryEn, item.scopeSummaryAr)}
                            </p>
                          </div>
                          {active && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Footer Shortcuts */}
                <div className="flex items-center gap-1 border-t border-border p-2">
                  {canAccess({
                    module: 'admin',
                    anyAction: ['read'],
                    capability: 'canModifySystemSettings',
                  }) && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/admin/settings');
                      }}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.profileMenu.goToSettings}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/portal');
                    }}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.profileMenu.goToPortal}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
