import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { DICTIONARIES, type AppDictionary } from '../../lib/i18n/dictionaries';
import type { Direction, Locale } from '../../types/database';

const LOCALE_STORAGE_KEY = 'aden-port-locale';

interface LocaleContextValue {
  locale: Locale;
  dir: Direction;
  isRtl: boolean;
  t: AppDictionary;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  localize: (en: string, ar: string) => string;
}

const LocaleContext = createContext<LocaleContextValue | undefined>(undefined);

function readInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
  return stored === 'ar' || stored === 'en' ? stored : 'en';
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(readInitialLocale);

  const dir: Direction = locale === 'ar' ? 'rtl' : 'ltr';
  const isRtl = locale === 'ar';

  useEffect(() => {
    const root = document.documentElement;
    root.lang = locale;
    root.dir = dir;
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  }, [locale, dir]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => (prev === 'en' ? 'ar' : 'en'));
  }, []);

  const localize = useCallback(
    (en: string, ar: string) => (locale === 'ar' ? ar : en),
    [locale]
  );

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      dir,
      isRtl,
      t: DICTIONARIES[locale],
      setLocale,
      toggleLocale,
      localize,
    }),
    [locale, dir, isRtl, setLocale, toggleLocale, localize]
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error('useLocale must be used within a LocaleProvider');
  }
  return ctx;
}
