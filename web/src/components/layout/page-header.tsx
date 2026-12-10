import { LanguageSwitch } from '@/components/language-switch'
import { Header } from '@/components/layout/header'
import { ThemeSwitch } from '@/components/theme-switch'

/** 各页面共用的顶栏：左侧是侧边栏开关，右侧是语言与主题 */
export function PageHeader() {
  return (
    <Header fixed>
      <div className='ms-auto flex items-center gap-1'>
        <LanguageSwitch />
        <ThemeSwitch />
      </div>
    </Header>
  )
}
