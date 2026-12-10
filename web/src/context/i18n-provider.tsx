import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react'
import { type Language, type MessageKey, messages } from '@/lib/locales'

const STORAGE_KEY = 'grantmeter-language'

type I18nState = {
  language: Language
  setLanguage: (language: Language) => void
  /** 取当前语言的文案，{name} 形式的占位符由 params 替换 */
  t: (key: MessageKey, params?: Record<string, string | number>) => string
}

const I18nContext = createContext<I18nState | null>(null)

/** 首次访问按浏览器语言选择，之后记住用户的选择 */
function initialLanguage(): Language {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (stored === 'en' || stored === 'zh') return stored
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(initialLanguage)

  const setLanguage = useCallback((next: Language) => {
    localStorage.setItem(STORAGE_KEY, next)
    document.documentElement.lang = next === 'zh' ? 'zh-CN' : 'en'
    setLanguageState(next)
  }, [])

  const value = useMemo<I18nState>(
    () => ({
      language,
      setLanguage,
      t: (key, params) =>
        messages[language][key].replace(/\{(\w+)\}/g, (placeholder, name) =>
          params && name in params ? String(params[name]) : placeholder
        ),
    }),
    [language, setLanguage]
  )

  return <I18nContext value={value}>{children}</I18nContext>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useI18n() {
  const context = useContext(I18nContext)
  if (!context) throw new Error('useI18n must be used within I18nProvider')
  return context
}
