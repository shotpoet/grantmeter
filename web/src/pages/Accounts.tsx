import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { App, Button, Card, Empty, Skeleton } from 'antd'
import { CalendarClock, ChartPie, Gift, Plus, Wallet, WalletCards } from 'lucide-react'
import { useState } from 'react'
import { type AccountAction, AccountCard } from '../components/AccountCard.tsx'
import { AccountDialog } from '../components/AccountDialog.tsx'
import { CalibrateDialog } from '../components/CalibrateDialog.tsx'
import { Metric, OverviewPanel } from '../components/Dashboard.tsx'
import { ListFeedback, RefreshButton } from '../components/Feedback.tsx'
import { NewAPIDialog } from '../components/NewAPIDialog.tsx'
import { PageHeader } from '../components/Page.tsx'
import { type Account, api } from '../lib/api.ts'
import { formatMoney, formatRemaining } from '../lib/format.ts'
import { useI18n } from '../lib/i18n.ts'

const queryKey = ['accounts']

const fetchAccounts = async (refresh: boolean) => (await api<{ accounts: Account[] }>(`/accounts${refresh ? '?refresh=1' : ''}`)).accounts

// 全部账户的合计：剩余、本期赠金、本期消耗与最近的一次发放，读取中时 `accounts` 为空
function Summary({ accounts }: { accounts?: Account[] }) {
  const { t, language } = useI18n()
  const loading = !accounts
  const measured = (accounts ?? []).filter((account) => account.remaining !== undefined)
  const sum = (value: (account: Account) => number) => measured.reduce((total, account) => total + value(account), 0)

  const granted = sum((account) => account.grant_amount ?? 0)
  const used = sum((account) => Math.min(account.used ?? 0, account.grant_amount ?? 0))
  const [next] = measured.filter((account) => account.next_grant_at).sort((a, b) => a.next_grant_at!.localeCompare(b.next_grant_at!))

  return (
    <div className="admin-dashboard-metrics" aria-busy={loading}>
      <Metric
        label={t('summary.remaining')}
        icon={<Wallet />}
        value={formatMoney(sum((account) => account.remaining ?? 0))}
        detail={loading ? '—' : t('summary.remainingHint', { count: measured.length })}
        loading={loading}
      />
      <Metric
        label={t('summary.granted')}
        icon={<Gift />}
        value={formatMoney(granted)}
        detail={loading ? '—' : t('summary.grantedHint', { count: accounts.length })}
        loading={loading}
      />
      <Metric
        label={t('summary.used')}
        icon={<ChartPie />}
        value={formatMoney(used)}
        detail={loading ? '—' : t('summary.usedHint', { percent: granted > 0 ? ((used / granted) * 100).toFixed(1) : '0' })}
        loading={loading}
      />
      <Metric
        label={t('summary.next')}
        icon={<CalendarClock />}
        value={next ? formatRemaining(next.next_grant_at, language) : '—'}
        detail={next ? t('summary.nextHint', { account: next.name, amount: formatMoney(next.next_grant_amount) }) : '—'}
        loading={loading}
      />
    </div>
  )
}

// 打开的弹窗与对应的账户，关闭后保留账户，关闭动画期间内容不变
type Dialog = { type?: 'add' | Exclude<AccountAction, 'delete'>; account?: Account }

// 账户：各账户的赠金余额，添加、编辑、校准与删除账户
export default function Accounts() {
  const { t } = useI18n()
  const { message, modal } = App.useApp()
  const client = useQueryClient()
  const [{ type, account }, setDialog] = useState<Dialog>({})
  const close = () => setDialog({ account })

  // 服务端每分钟获取一次额度，页面按相同间隔读取
  const accounts = useQuery({ queryKey, queryFn: () => fetchAccounts(false), refetchInterval: 60_000 })
  const list = accounts.data

  // 手动刷新时由服务端重新向 OpenAI 获取
  const refresh = useMutation({
    mutationFn: () => fetchAccounts(true),
    onSuccess: (data) => client.setQueryData(queryKey, data),
    onError: (error) => message.error(error.message),
  })

  const remove = useMutation({
    mutationFn: ({ id }: Account) => api(`/accounts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: async (_, { name }) => {
      await client.invalidateQueries({ queryKey })
      message.success(t('delete.done', { name }))
    },
    onError: (error) => message.error(error.message),
  })

  const open = (action: AccountAction, selected: Account) => {
    if (action !== 'delete') {
      setDialog({ type: action, account: selected })
      return
    }

    modal.confirm({
      title: t('delete.title', { name: selected.name }),
      content: t('delete.description'),
      okText: t('delete.confirm'),
      cancelText: t('common.cancel'),
      okButtonProps: { danger: true },
      onOk: () => remove.mutateAsync(selected),
    })
  }

  const add = (
    <Button type="primary" icon={<Plus size={16} />} onClick={() => setDialog({ type: 'add' })}>
      {t('accounts.add')}
    </Button>
  )

  return (
    <section className="admin-page">
      <PageHeader
        title={t('accounts.title')}
        description={t('accounts.description')}
        extra={
          <>
            <RefreshButton loading={refresh.isPending} disabled={accounts.isPending} onClick={() => refresh.mutate()} />
            {add}
          </>
        }
      />
      <ListFeedback error={accounts.error} onRetry={() => void accounts.refetch()} retrying={accounts.isFetching} />
      {accounts.isPending && (
        <>
          <Summary />
          <div className="account-grid">
            {[0, 1, 2].map((key) => (
              <OverviewPanel key={key} title={<Skeleton.Input active size="small" />}>
                <Skeleton active title={false} paragraph={{ rows: 6 }} />
              </OverviewPanel>
            ))}
          </div>
        </>
      )}
      {list?.length === 0 && (
        <Card>
          <Empty
            image={<WalletCards size={22} strokeWidth={1.75} />}
            description={
              <>
                <div className="mb-1 text-sm font-medium text-foreground">{t('accounts.emptyTitle')}</div>
                {t('accounts.emptyDescription')}
              </>
            }
          >
            {add}
          </Empty>
        </Card>
      )}
      {list && list.length > 0 && (
        <>
          <Summary accounts={list} />
          <div className="account-grid">
            {list.map((item) => (
              <AccountCard key={item.id} account={item} onAction={open} />
            ))}
          </div>
        </>
      )}
      <AccountDialog open={type === 'add' || type === 'edit'} account={account} onClose={close} />
      {account && (
        <>
          <CalibrateDialog open={type === 'calibrate'} account={account} onClose={close} />
          <NewAPIDialog open={type === 'newapi'} account={account} onClose={close} />
        </>
      )}
    </section>
  )
}
