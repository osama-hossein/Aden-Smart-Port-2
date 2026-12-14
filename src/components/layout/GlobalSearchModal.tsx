import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Container, Search, Ship, X } from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { APP_ROUTES } from '../../lib/navigation/routes';
import { cn } from '../../lib/utils';
import { UserRole } from '../../types/database';
import { NavIcon } from './NavIcon';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

interface SearchHit {
  id: string;
  title: string;
  subtitle: string;
  path: string;
  category: 'navigation' | 'vessels' | 'containers';
  iconKey?: (typeof APP_ROUTES)[number]['icon'];
  mono?: string;
}

const SAMPLE_VESSELS = [
  {
    id: 'vsl-01',
    nameEn: 'MV Aden Horizon',
    nameAr: 'سفينة أفق عدن',
    imo: 'IMO 9481204',
    berth: 'ACT-B1',
  },
  {
    id: 'vsl-02',
    nameEn: 'MT Bab Al-Mandab',
    nameAr: 'ناقلة باب المندب',
    imo: 'IMO 9612489',
    berth: 'OH-B2',
  },
];

const SAMPLE_CONTAINERS = [
  {
    id: 'cnt-01',
    code: 'MSCU 4829104',
    ownerOrgId: 'org-redsea-trading',
    detailEn: '40HC · Reefer · Yard Block C2',
    detailAr: '40HC · مبردة · ساحة C2',
  },
  {
    id: 'cnt-02',
    code: 'MAEU 7710293',
    ownerOrgId: 'org-almadina-pharma',
    detailEn: '20GP · Customs Hold · Inspection Bay',
    detailAr: '20GP · قيد جمركي · ساحة المعاينة',
  },
];

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const navigate = useNavigate();
  const { t, localize } = useLocale();
  const { canAccess, hasCap, role, user } = useAuth();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const allEntries = useMemo<SearchHit[]>(() => {
    const routeEntries: SearchHit[] = APP_ROUTES.filter((route) =>
      canAccess(route.access)
    ).map((route) => ({
      id: `route-${route.id}`,
      title: t.routes[route.id].label,
      subtitle: `${t.navGroups[route.group]} · ${route.path}`,
      path: route.path,
      category: 'navigation',
      iconKey: route.icon,
    }));

    const vesselEntries: SearchHit[] = hasCap('canViewVessels')
      ? SAMPLE_VESSELS.map((v) => ({
          id: v.id,
          title: localize(v.nameEn, v.nameAr),
          subtitle: `${v.imo} · ${v.berth}`,
          path: '/vessels',
          category: 'vessels',
          mono: v.imo,
        }))
      : [];

    const containerEntries: SearchHit[] = hasCap('canViewContainers')
      ? SAMPLE_CONTAINERS.filter((c) =>
          role === UserRole.TRADER_IMPORTER
            ? Boolean(user.organizationId && c.ownerOrgId === user.organizationId)
            : true
        ).map((c) => ({
          id: c.id,
          title: c.code,
          subtitle: localize(c.detailEn, c.detailAr),
          path: '/containers',
          category: 'containers',
          mono: c.code,
        }))
      : [];

    return [...routeEntries, ...vesselEntries, ...containerEntries];
  }, [canAccess, hasCap, role, user.organizationId, t, localize]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allEntries.slice(0, 10);

    return allEntries.filter((entry) => {
      const routeMatch = APP_ROUTES.find((r) => `route-${r.id}` === entry.id);
      const keywordsText = routeMatch ? routeMatch.keywords.join(' ').toLowerCase() : '';
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.subtitle.toLowerCase().includes(q) ||
        keywordsText.includes(q)
      );
    });
  }, [allEntries, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleSelect = (hit: SearchHit) => {
    onClose();
    navigate(hit.path);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        results.length > 0 ? (prev - 1 + results.length) % results.length : 0
      );
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      handleSelect(results[activeIndex]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-16 sm:pt-24 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.searchModal.title}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-xl overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-2xl"
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchModal.inputPlaceholder}
            aria-label={t.searchModal.title}
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={t.searchModal.resetQuery}
              className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t.notificationsDrawer.close}
            className="rounded-md border border-border px-2 py-1 font-mono text-[11px] text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            Esc
          </button>
        </div>

        {/* Results */}
        <div className="max-h-96 overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="px-4 py-10 text-center space-y-2">
              <p className="text-sm font-medium text-foreground">{t.searchModal.noResults}</p>
              <p className="text-xs text-muted-foreground">{t.searchModal.noResultsHint}</p>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="mt-2 inline-flex items-center rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary"
              >
                {t.searchModal.resetQuery}
              </button>
            </div>
          ) : (
            <ul className="space-y-0.5">
              {results.map((hit, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <li key={hit.id}>
                    <button
                      type="button"
                      onClick={() => handleSelect(hit)}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 rounded-md px-3 py-2.5 text-start transition-colors',
                        isSelected
                          ? 'bg-primary/15 text-foreground'
                          : 'text-muted-foreground hover:bg-secondary/70 hover:text-foreground'
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-card text-primary">
                          {hit.iconKey ? (
                            <NavIcon name={hit.iconKey} className="h-4 w-4" />
                          ) : hit.category === 'vessels' ? (
                            <Ship className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Container className="h-4 w-4" aria-hidden="true" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p
                            className={cn(
                              'truncate text-sm font-medium text-foreground',
                              hit.mono && 'font-mono tabular-nums'
                            )}
                          >
                            {hit.title}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">{hit.subtitle}</p>
                        </div>
                      </div>
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0 text-muted-foreground rtl:rotate-180"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Keyboard Footer */}
        <div className="flex items-center justify-between border-t border-border bg-secondary/40 px-4 py-2 text-[11px] text-muted-foreground">
          <span>{t.searchModal.enterHint}</span>
          <span>{t.searchModal.escHint}</span>
        </div>
      </div>
    </div>
  );
}
