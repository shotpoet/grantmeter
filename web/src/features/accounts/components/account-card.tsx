import {
  CircleAlert,
  Info,
  MoreHorizontal,
  Pencil,
  Plug,
  ScanLine,
  Trash2,
} from 'lucide-react'
import { type Account } from '@/lib/api'
import {
  formatMoney,
  formatMoneyExact,
  formatRemaining,
  formatTime,
} from '@/lib/format'
import { cn } from '@/lib/utils'
import { useI18n } from '@/context/i18n-provider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { CopyButton } from './copy-button'

export type AccountAction = 'calibrate' | 'edit' | 'newapi' | 'delete'

type AccountCardProps = {
  account: Account
  onAction: (action: AccountAction, account: Account) => void
}

export function AccountCard({ account, onAction }: AccountCardProps) {
  const { t, language } = useI18n()
  const measured = account.remaining !== undefined
  const grant = account.grant_amount ?? 0
  const usedShare =
    grant > 0 ? Math.min(((account.used ?? 0) / grant) * 100, 100) : 0
  const exhausted = measured && (account.remaining ?? 0) <= 0

  let badge = (
    <Badge
      variant='outline'
      className='border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
    >
      {t('badge.calibrated')}
    </Badge>
  )
  if (account.error) {
    badge = <Badge variant='destructive'>{t('badge.error')}</Badge>
  } else if (!account.calibrated) {
    badge = <Badge variant='secondary'>{t('badge.notCalibrated')}</Badge>
  } else if (exhausted) {
    badge = <Badge variant='destructive'>{t('badge.exhausted')}</Badge>
  } else if (account.estimated) {
    badge = (
      <Badge
        variant='outline'
        className='border-amber-500/40 text-amber-600 dark:text-amber-400'
      >
        {t('badge.estimated')}
      </Badge>
    )
  }

  const rows = [
    {
      label: t('card.used'),
      value: formatMoneyExact(account.used),
    },
    {
      label: t('card.granted'),
      value: formatTime(account.granted_at, language),
    },
    {
      label: t('card.nextGrant'),
      value: formatTime(account.next_grant_at, language),
      extra: t('card.in', {
        time: formatRemaining(account.next_grant_at, language),
      }),
    },
    {
      label: t('card.nextAmount'),
      value: formatMoney(account.next_grant_amount),
    },
  ]

  return (
    <Card className='gap-4'>
      <CardHeader className='flex flex-row items-start justify-between gap-2 space-y-0'>
        <div className='min-w-0'>
          <CardTitle className='truncate text-base'>{account.name}</CardTitle>
          <div className='mt-1 flex items-center gap-1'>
            <code className='truncate font-mono text-xs text-muted-foreground'>
              {account.id}
            </code>
            <CopyButton value={account.id} className='size-6' />
          </div>
        </div>
        <div className='flex shrink-0 items-center gap-1'>
          {badge}
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button variant='ghost' size='icon' className='size-8'>
                <MoreHorizontal />
                <span className='sr-only'>{t('card.actions')}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='w-44'>
              <DropdownMenuItem onClick={() => onAction('calibrate', account)}>
                <ScanLine />
                {t('menu.calibrate')}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAction('edit', account)}>
                <Pencil />
                {t('menu.edit')}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAction('newapi', account)}>
                <Plug />
                {t('menu.newapi')}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant='destructive'
                onClick={() => onAction('delete', account)}
              >
                <Trash2 />
                {t('menu.delete')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardHeader>

      <CardContent className='grid gap-4'>
        {measured ? (
          <>
            <div>
              <div className='flex items-baseline gap-2'>
                <span
                  className='text-3xl font-bold tracking-tight tabular-nums'
                  title={formatMoneyExact(account.remaining)}
                >
                  {formatMoney(account.remaining)}
                </span>
                <span className='text-sm text-muted-foreground'>
                  {t('card.remaining', { amount: formatMoney(grant) })}
                </span>
              </div>
              <div className='mt-3 h-2 overflow-hidden rounded-full bg-muted'>
                <div
                  className={cn(
                    'h-full rounded-full transition-all',
                    usedShare >= 90
                      ? 'bg-destructive'
                      : usedShare >= 70
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                  )}
                  style={{ width: `${Math.max(usedShare, 1)}%` }}
                />
              </div>
            </div>

            <dl className='grid gap-2 text-sm'>
              {rows.map((row) => (
                <div
                  key={row.label}
                  className='flex items-baseline justify-between gap-3'
                >
                  <dt className='shrink-0 text-muted-foreground'>
                    {row.label}
                  </dt>
                  <dd className='text-end tabular-nums'>
                    {row.value}
                    {row.extra && (
                      <span className='block text-xs text-muted-foreground'>
                        {row.extra}
                      </span>
                    )}
                  </dd>
                </div>
              ))}
              {(account.overage ?? 0) > 0 && (
                <div className='flex items-baseline justify-between gap-3'>
                  <dt className='text-muted-foreground'>{t('card.overage')}</dt>
                  <dd className='text-destructive tabular-nums'>
                    {formatMoneyExact(account.overage)}
                  </dd>
                </div>
              )}
            </dl>

            {(account.estimated || account.start_day_split) && (
              <div className='grid gap-1 text-xs text-muted-foreground'>
                {account.estimated && (
                  <p className='flex gap-1.5'>
                    <Info className='mt-0.5 size-3.5 shrink-0' />
                    {t('note.estimated')}
                  </p>
                )}
                {account.start_day_split && (
                  <p className='flex gap-1.5'>
                    <Info className='mt-0.5 size-3.5 shrink-0' />
                    {t('note.split')}
                  </p>
                )}
              </div>
            )}
          </>
        ) : account.error ? (
          <p className='flex gap-2 text-sm text-destructive'>
            <CircleAlert className='mt-0.5 size-4 shrink-0' />
            <span className='break-words'>{account.error}</span>
          </p>
        ) : (
          <div className='grid gap-3'>
            <p className='text-sm text-muted-foreground'>
              {t('note.notCalibrated')}
            </p>
            <div>
              <Button
                size='sm'
                variant='outline'
                onClick={() => onAction('calibrate', account)}
              >
                <ScanLine />
                {t('menu.calibrate')}
              </Button>
            </div>
          </div>
        )}

        <div className='grid gap-1 border-t pt-3 text-xs text-muted-foreground'>
          <p className='break-all'>
            {t('card.organization')} {account.organization_id || '—'}
          </p>
          <p>{t('card.key', { hint: account.key_hint })}</p>
        </div>
      </CardContent>
    </Card>
  )
}
