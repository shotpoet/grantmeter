import logo from '../assets/logo.svg?no-inline'
import { useI18n } from '../lib/i18n.ts'

export function Logo() {
  const { t } = useI18n()

  return (
    <>
      <svg width={32} height={32} viewBox="-54 -34 308 308" fill="currentColor" className="admin-logo" aria-hidden>
        <use href={`${logo}#mark`} />
      </svg>
      <span>{t('brand.name')}</span>
      <span className="admin-wordmark-label">{t('brand.label')}</span>
    </>
  )
}
