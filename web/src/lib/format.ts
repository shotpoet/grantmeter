import { type Language } from '@/lib/locales'

/** 金额按美元显示，默认两位小数 */
export function formatMoney(value: number | undefined, digits = 2): string {
  if (value === undefined) return '—'
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`
}

/** 金额的完整精度，去掉多余的尾零，至少两位小数 */
export function formatMoneyExact(value: number | undefined): string {
  if (value === undefined) return '—'
  const text = value.toFixed(8).replace(/0+$/, '')
  const decimals = text.length - text.indexOf('.') - 1
  return `$${decimals < 2 ? value.toFixed(2) : text}`
}

/** 时间按浏览器时区显示 */
export function formatTime(value: string | undefined, language: Language) {
  if (!value) return '—'
  return new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(new Date(value))
}

/** 距某一时刻还有多久，取两级单位 */
export function formatRemaining(
  value: string | undefined,
  language: Language,
  now = Date.now()
): string {
  if (!value) return '—'
  const minutes = Math.max(
    0,
    Math.floor((new Date(value).getTime() - now) / 60000)
  )
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const rest = minutes % 60
  if (language === 'zh') {
    if (days > 0) return `${days} 天 ${hours} 小时`
    if (hours > 0) return `${hours} 小时 ${rest} 分钟`
    return `${rest} 分钟`
  }
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${rest}m`
  return `${rest}m`
}
