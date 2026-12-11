import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { copy, type Copy, type Locale } from '../content/profile'

const STORAGE_KEY = 'locale'

function initialLocale(): Locale {
  const params = new URLSearchParams(window.location.search).get('lang')
  if (params === 'pt' || params === 'en') return params
  const stored = window.localStorage.getItem(STORAGE_KEY)
  if (stored === 'pt' || stored === 'en') return stored
  return navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en'
}

type LocaleState = { locale: Locale; t: Copy; toggle: () => void }

const LocaleContext = createContext<LocaleState | null>(null)

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(initialLocale)

  useEffect(() => {
    document.documentElement.lang = copy[locale].htmlLang
    window.localStorage.setItem(STORAGE_KEY, locale)
  }, [locale])

  const toggle = useCallback(() => setLocale((current) => (current === 'pt' ? 'en' : 'pt')), [])
  const value = useMemo(() => ({ locale, t: copy[locale], toggle }), [locale, toggle])

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLocale(): LocaleState {
  const value = useContext(LocaleContext)
  if (!value) throw new Error('useLocale must be used inside LocaleProvider')
  return value
}
