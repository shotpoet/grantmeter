import { useCallback, useSyncExternalStore } from 'react'
import { type Language, type MessageKey, messages } from './locales.ts'

const listeners = new Set<() => void>()

// `index.html` 在首次绘制前按保存的选择或浏览器语言设置 `lang`
let current: Language = document.documentElement.lang.startsWith('zh') ? 'zh' : 'en'

export function setLanguage(language: Language) {
  current = language
  document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en'
  try {
    localStorage.setItem('grantmeter-language', language)
  } catch {
    // 存储不可用时只对当前页面生效
  }

  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export type Params = Record<string, string | number>

// 取语言包中的文案，`{name}` 形式的占位符由 `params` 替换
export function translate(language: Language, key: MessageKey, params: Params = {}) {
  return messages[language][key].replace(/\{(\w+)\}/g, (placeholder, name: string) => String(params[name] ?? placeholder))
}

// 当前的界面语言，以及取该语言文案的 `t`
export function useI18n() {
  const language = useSyncExternalStore(subscribe, () => current)
  const t = useCallback((key: MessageKey, params?: Params) => translate(language, key, params), [language])

  return { language, t }
}

// 在组件之外取当前语言的文案
export function text(key: MessageKey, params?: Params) {
  return translate(current, key, params)
}
