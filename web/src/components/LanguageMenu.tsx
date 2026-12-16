import { Button, Dropdown } from 'antd'
import { Languages } from 'lucide-react'
import { setLanguage, useI18n } from '../lib/i18n.ts'
import type { Language } from '../lib/locales.ts'

const languages: { key: Language; label: string }[] = [
  { key: 'en', label: 'English' },
  { key: 'zh', label: '简体中文' },
]

export function LanguageMenu() {
  const { language, t } = useI18n()

  return (
    <Dropdown menu={{ items: languages, selectable: true, selectedKeys: [language], onClick: ({ key }) => setLanguage(key as Language) }} trigger={['click']}>
      <Button type="text" aria-label={t('common.language')} icon={<Languages size={17} />} />
    </Dropdown>
  )
}
