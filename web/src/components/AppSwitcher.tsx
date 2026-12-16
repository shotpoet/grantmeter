import { createElement, useEffect } from 'react'
import type { Session } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.ts'

// 外部的应用切换器：脚本在页面里只加载一次，由它定义的元素负责显示；脚本按根元素的 `lang` 选择语言，切换语言后重新创建元素
export function AppSwitcher({ script, element }: NonNullable<Session['switcher']>) {
  const { language } = useI18n()

  useEffect(() => {
    if ([...document.scripts].some((loaded) => loaded.getAttribute('src') === script)) return

    const tag = document.createElement('script')
    tag.src = script
    tag.defer = true
    document.head.append(tag)
  }, [script])

  return createElement(element, { key: language, className: 'app-switcher' })
}
