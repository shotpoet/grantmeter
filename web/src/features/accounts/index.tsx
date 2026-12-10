import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, RefreshCw, WalletCards } from 'lucide-react'
import { toast } from 'sonner'
import { type Account, api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useI18n } from '@/context/i18n-provider'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Main } from '@/components/layout/main'
import { PageHeader } from '@/components/layout/page-header'
import { type AccountAction, AccountCard } from './components/account-card'
import { AccountFormDialog } from './components/account-form-dialog'
import { CalibrateDialog } from './components/calibrate-dialog'
import { NewAPIDialog } from './components/newapi-dialog'
import { SummaryCards } from './components/summary-cards'

type DialogState =
  | { type: 'add' }
  | { type: AccountAction; account: Account }
  | null

async function fetchAccounts(refresh: boolean) {
  const { data } = await api.get<{ accounts: Account[] }>('/accounts', {
    params: refresh ? { refresh: 1 } : undefined,
  })
  return data.accounts
}

export function Accounts() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const [dialog, setDialog] = useState<DialogState>(null)

  const accounts = useQuery({
    queryKey: ['accounts'],
    queryFn: () => fetchAccounts(false),
  })

  // 手动刷新时跳过服务端的缓存，重新向 OpenAI 读取
  const refresh = useMutation({
    mutationFn: () => fetchAccounts(true),
    onSuccess: (data) => queryClient.setQueryData(['accounts'], data),
  })

  const remove = useMutation({
    mutationFn: (name: string) =>
      api.delete(`/accounts/${encodeURIComponent(name)}`),
    onSuccess: async (_, name) => {
      await queryClient.invalidateQueries({ queryKey: ['accounts'] })
      toast.success(t('delete.done', { name }))
      setDialog(null)
    },
  })

  const close = (open: boolean) => {
    if (!open) setDialog(null)
  }
  const list = accounts.data ?? []
  const target = dialog && dialog.type !== 'add' ? dialog.account : undefined

  return (
    <>
      <PageHeader />
      <Main>
        <div className='mb-6 flex flex-wrap items-end justify-between gap-3'>
          <div>
            <h1 className='text-2xl font-bold tracking-tight'>
              {t('accounts.title')}
            </h1>
            <p className='text-muted-foreground'>{t('accounts.description')}</p>
          </div>
          <div className='flex items-center gap-2'>
            <Button
              variant='outline'
              disabled={refresh.isPending || accounts.isLoading}
              onClick={() => refresh.mutate()}
            >
              <RefreshCw className={cn(refresh.isPending && 'animate-spin')} />
              {t('common.refresh')}
            </Button>
            <Button onClick={() => setDialog({ type: 'add' })}>
              <Plus />
              {t('accounts.add')}
            </Button>
          </div>
        </div>

        {accounts.isLoading ? (
          <div className='grid gap-4'>
            <div className='grid grid-cols-2 gap-4 xl:grid-cols-4'>
              {[0, 1, 2, 3].map((index) => (
                <Skeleton key={index} className='h-28 rounded-xl' />
              ))}
            </div>
            <div className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>
              {[0, 1, 2].map((index) => (
                <Card key={index}>
                  <CardHeader>
                    <Skeleton className='h-5 w-32' />
                  </CardHeader>
                  <CardContent className='grid gap-3'>
                    <Skeleton className='h-9 w-40' />
                    <Skeleton className='h-2 w-full' />
                    <Skeleton className='h-20 w-full' />
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        ) : list.length === 0 ? (
          <div className='flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed py-20 text-center'>
            <div className='flex size-12 items-center justify-center rounded-full bg-muted'>
              <WalletCards className='size-6 text-muted-foreground' />
            </div>
            <div>
              <p className='font-medium'>{t('accounts.emptyTitle')}</p>
              <p className='text-sm text-muted-foreground'>
                {t('accounts.emptyDescription')}
              </p>
            </div>
            <Button onClick={() => setDialog({ type: 'add' })}>
              <Plus />
              {t('accounts.add')}
            </Button>
          </div>
        ) : (
          <div className='grid gap-4'>
            <SummaryCards accounts={list} />
            <div className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>
              {list.map((account) => (
                <AccountCard
                  key={account.name}
                  account={account}
                  onAction={(type, selected) =>
                    setDialog({ type, account: selected })
                  }
                />
              ))}
            </div>
          </div>
        )}
      </Main>

      <AccountFormDialog
        open={dialog?.type === 'add' || dialog?.type === 'edit'}
        onOpenChange={close}
        account={dialog?.type === 'edit' ? dialog.account : undefined}
      />
      {target && (
        <>
          <CalibrateDialog
            open={dialog?.type === 'calibrate'}
            onOpenChange={close}
            account={target}
          />
          <NewAPIDialog
            open={dialog?.type === 'newapi'}
            onOpenChange={close}
            account={target}
          />
          <ConfirmDialog
            open={dialog?.type === 'delete'}
            onOpenChange={close}
            title={t('delete.title', { name: target.name })}
            desc={t('delete.description')}
            confirmText={t('delete.confirm')}
            cancelBtnText={t('common.cancel')}
            destructive
            isLoading={remove.isPending}
            handleConfirm={() => remove.mutate(target.name)}
          />
        </>
      )}
    </>
  )
}
