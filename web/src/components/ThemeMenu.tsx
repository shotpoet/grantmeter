import { Button, Dropdown } from 'antd'
import { Monitor, Moon, Sun } from 'lucide-react'
import type { ReactNode } from 'react'
import { useI18n } from '../lib/i18n.ts'
import { setTheme, type Theme, useTheme } from '../theme.ts'

const themes: { key: Theme; icon: ReactNode }[] = [
  { key: 'light', icon: <Sun size={17} /> },
  { key: 'dark', icon: <Moon size={17} /> },
  { key: 'system', icon: <Monitor size={17} /> },
]

export function ThemeMenu() {
  const { theme } = useTheme()
  const { t } = useI18n()
  const items = themes.map((item) => ({ ...item, label: t(`theme.${item.key}`) }))

  return (
    <Dropdown menu={{ items, selectable: true, selectedKeys: [theme], onClick: ({ key }) => setTheme(key as Theme) }} trigger={['click']}>
      <Button type="text" aria-label={t('theme.toggle')} icon={themes.find((item) => item.key === theme)?.icon} />
    </Dropdown>
  )
}
