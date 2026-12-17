import { Alert, Button, Progress, Tag, Typography } from 'antd'
import { Info, Pencil, Plug, ScanLine, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Account } from '../lib/api.ts'
import { formatMoney, formatMoneyExact, formatRemaining, formatTime } from '../lib/format.ts'
import { useI18n } from '../lib/i18n.ts'
import type { MessageKey } from '../lib/locales.ts'
import { copyAction } from './controlIcons.tsx'
import { OverviewPanel } from './Dashboard.tsx'
import { RowMenu } from './RowMenu.tsx'

export type AccountAction = 'calibrate' | 'edit' | 'newapi' | 'delete'

// 账户的状态与标签颜色，出错优先于其他状态
function stateOf(account: Account): { key: MessageKey; color?: string } {
  if (account.error) return { key: 'badge.error', color: 'error' }
  if (!account.calibrated) return { key: 'badge.notCalibrated' }
  if (account.remaining !== undefined && account.remaining <= 0) return { key: 'badge.exhausted', color: 'error' }
  if (account.estimated) return { key: 'badge.estimated', color: 'warning' }

  return { key: 'badge.calibrated', color: 'success' }
}

function Row({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="admin-overview-row">
      <span className="flex-none text-muted-foreground">{label}</span>
      <span className="py-2 text-end font-medium tabular-nums">
        {children}
        {hint && <span className="block text-xs font-normal text-muted-foreground">{hint}</span>}
      </span>
    </div>
  )
}

// 已校准账户的剩余额度、消耗进度与发放时间
function Balance({ account }: { account: Account }) {
  const { t, language } = useI18n()
  const grant = account.grant_amount ?? 0
  const percent = grant > 0 ? Math.min(100, ((account.used ?? 0) / grant) * 100) : 0
  // 消耗达到 70% 与 90% 时依次用警告色和危险色
  const color = percent >= 90 ? 'var(--destructive)' : percent >= 70 ? 'var(--warning)' : 'var(--primary)'

  return (
    <>
      <div className="account-balance">
        <strong title={formatMoneyExact(account.remaining)}>{formatMoney(account.remaining)}</strong>
        <span>{t('card.remaining', { amount: formatMoney(grant) })}</span>
        <Progress aria-label={t('card.used')} percent={percent} showInfo={false} size="small" strokeColor={color} status="normal" />
      </div>
      <div>
        <Row label={t('card.used')}>{formatMoneyExact(account.used)}</Row>
        <Row label={t('card.granted')}>{formatTime(account.granted_at, language)}</Row>
        <Row label={t('card.nextGrant')} hint={t('card.in', { time: formatRemaining(account.next_grant_at, language) })}>
          {formatTime(account.next_grant_at, language)}
        </Row>
        <Row label={t('card.nextAmount')}>{formatMoney(account.next_grant_amount)}</Row>
        {(account.overage ?? 0) > 0 && (
          <Row label={t('card.overage')}>
            <Typography.Text type="danger">{formatMoneyExact(account.overage)}</Typography.Text>
          </Row>
        )}
      </div>
      {account.estimated && (
        <p className="m-0 flex gap-2 text-[13px] text-muted-foreground">
          <Info size={15} className="mt-0.5" />
          {t('note.estimated')}
        </p>
      )}
    </>
  )
}

export function AccountCard({ account, onAction }: { account: Account; onAction: (action: AccountAction, account: Account) => void }) {
  const { t, language } = useI18n()
  const state = stateOf(account)

  return (
    <OverviewPanel
      className="account-card"
      title={
        <span className="block truncate" title={account.name}>
          {account.name}
        </span>
      }
      action={
        <div className="flex flex-none items-center gap-1">
          <Tag color={state.color} className="m-0">
            {t(state.key)}
          </Tag>
          <RowMenu
            label={account.name}
            menu={{
              items: [
                { key: 'calibrate', icon: <ScanLine size={16} />, label: t('menu.calibrate') },
                { key: 'edit', icon: <Pencil size={16} />, label: t('menu.edit') },
                { key: 'newapi', icon: <Plug size={16} />, label: t('menu.newapi') },
                { type: 'divider' },
                { key: 'delete', icon: <Trash2 size={16} />, label: t('menu.delete'), danger: true },
              ],
              onClick: ({ key }) => onAction(key as AccountAction, account),
            }}
          />
        </div>
      }
    >
      <Typography.Text type="secondary" copyable={{ ...copyAction, text: account.id }} className="font-mono text-xs break-all">
        {account.id}
      </Typography.Text>
      {account.remaining !== undefined ? (
        <>
          {account.error && (
            <Alert
              type="warning"
              showIcon
              title={t('note.updateFailed')}
              description={<span className="wrap-anywhere">{account.error}</span>}
            />
          )}
          <Balance account={account} />
        </>
      ) : account.error ? (
        <Alert type="error" showIcon title={<span className="wrap-anywhere">{account.error}</span>} />
      ) : (
        <div className="grid justify-items-start gap-4 text-muted-foreground">
          {t('note.notCalibrated')}
          <Button icon={<ScanLine size={16} />} onClick={() => onAction('calibrate', account)}>
            {t('menu.calibrate')}
          </Button>
        </div>
      )}
      <dl className="account-source">
        <div>
          <dt>{t('card.organization')}</dt>
          <dd>{account.organization_id || '—'}</dd>
        </div>
        <div>
          <dt>{t('card.key')}</dt>
          <dd>{account.key_hint}</dd>
        </div>
        {account.updated_at && (
          <div>
            <dt>{t('card.updated')}</dt>
            <dd>{formatTime(account.updated_at, language)}</dd>
          </div>
        )}
      </dl>
    </OverviewPanel>
  )
}
