import { CalendarClock, Gift, PiggyBank, TrendingDown } from 'lucide-react'
import { type Account } from '@/lib/api'
import { formatMoney, formatRemaining } from '@/lib/format'
import { useI18n } from '@/context/i18n-provider'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

type SummaryCardsProps = {
  accounts: Account[]
}

/** 全部账户的合计：剩余、本期赠金、本期消耗与最近的一次发放 */
export function SummaryCards({ accounts }: SummaryCardsProps) {
  const { t, language } = useI18n()
  const measured = accounts.filter((account) => account.remaining !== undefined)

  const remaining = measured.reduce((sum, a) => sum + (a.remaining ?? 0), 0)
  const granted = measured.reduce((sum, a) => sum + (a.grant_amount ?? 0), 0)
  const used = measured.reduce(
    (sum, a) => sum + Math.min(a.used ?? 0, a.grant_amount ?? 0),
    0
  )
  const next = measured
    .filter((account) => account.next_grant_at)
    .sort((a, b) => a.next_grant_at!.localeCompare(b.next_grant_at!))[0]

  const items = [
    {
      title: t('summary.remaining'),
      value: formatMoney(remaining),
      hint: t('summary.remainingHint', { count: measured.length }),
      icon: PiggyBank,
    },
    {
      title: t('summary.granted'),
      value: formatMoney(granted),
      hint: t('summary.grantedHint', { count: accounts.length }),
      icon: Gift,
    },
    {
      title: t('summary.used'),
      value: formatMoney(used),
      hint: t('summary.usedHint', {
        percent: granted > 0 ? ((used / granted) * 100).toFixed(1) : '0',
      }),
      icon: TrendingDown,
    },
    {
      title: t('summary.next'),
      value: next ? formatRemaining(next.next_grant_at, language) : '—',
      hint: next
        ? t('summary.nextHint', {
            account: next.name,
            amount: formatMoney(next.next_grant_amount),
          })
        : '—',
      icon: CalendarClock,
    },
  ]

  return (
    <div className='grid grid-cols-2 gap-4 xl:grid-cols-4'>
      {items.map((item) => (
        <Card key={item.title} className='gap-2'>
          <CardHeader className='flex flex-row items-center justify-between space-y-0'>
            <CardTitle className='text-sm font-medium text-muted-foreground'>
              {item.title}
            </CardTitle>
            <item.icon className='size-4 text-muted-foreground' />
          </CardHeader>
          <CardContent>
            <div className='text-2xl font-bold tracking-tight tabular-nums'>
              {item.value}
            </div>
            <p className='truncate text-xs text-muted-foreground'>
              {item.hint}
            </p>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
