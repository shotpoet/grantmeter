import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  KeyRound,
  Loader2,
  MoreHorizontal,
  RefreshCw,
  Terminal,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { type APIKey, api } from '@/lib/api'
import { formatTime } from '@/lib/format'
import { useI18n } from '@/context/i18n-provider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { CopyButton } from '@/features/accounts/components/copy-button'
import { APIUsageDialog } from './api-usage-dialog'

type Confirmation = 'regenerate' | 'revoke' | null

/** 管理只读 Admin API Key，完整密钥只在生成后展示一次 */
export function APIKeySection() {
  const { t, language } = useI18n()
  const queryClient = useQueryClient()
  const [created, setCreated] = useState<string>()
  const [usageOpen, setUsageOpen] = useState(false)
  const [confirmation, setConfirmation] = useState<Confirmation>(null)

  const current = useQuery({
    queryKey: ['api-key'],
    queryFn: async () =>
      (await api.get<{ api_key: APIKey | null }>('/api-key')).data.api_key,
  })

  const generate = useMutation({
    mutationFn: async () =>
      (await api.post<APIKey & { key: string }>('/api-key')).data,
    onSuccess: ({ key, ...record }) => {
      setCreated(key)
      setConfirmation(null)
      queryClient.setQueryData(['api-key'], record)
    },
  })

  const revoke = useMutation({
    mutationFn: () => api.delete('/api-key'),
    onSuccess: () => {
      setCreated(undefined)
      setConfirmation(null)
      queryClient.setQueryData(['api-key'], null)
      toast.success(t('apiKey.revoked'))
    },
  })

  const record = current.data

  return (
    <section className='grid gap-x-10 gap-y-4 md:grid-cols-[240px_1fr]'>
      <div className='space-y-1'>
        <h2 className='text-base font-medium'>{t('apiKey.title')}</h2>
        <p className='text-sm text-muted-foreground'>
          {t('apiKey.description')}
        </p>
      </div>

      <div className='space-y-3'>
        {created && (
          <div className='rounded-lg border bg-muted/40 p-4 text-sm'>
            <div className='mb-2 flex items-start justify-between gap-2'>
              <p className='font-medium'>{t('apiKey.once')}</p>
              <Button
                type='button'
                variant='ghost'
                size='icon'
                className='-me-1 -mt-1 size-7 text-muted-foreground'
                onClick={() => setCreated(undefined)}
              >
                <X className='size-4' />
                <span className='sr-only'>{t('common.close')}</span>
              </Button>
            </div>
            <div className='flex items-center justify-between gap-2 rounded-md border bg-background px-3 py-2'>
              <code className='font-mono text-xs break-all'>{created}</code>
              <CopyButton value={created} />
            </div>
          </div>
        )}

        <div className='rounded-lg border bg-card'>
          {current.isLoading ? (
            <div className='flex items-center justify-between gap-4 px-4 py-4'>
              <div className='flex items-center gap-3'>
                <Skeleton className='size-9 rounded-md' />
                <div className='space-y-1.5'>
                  <Skeleton className='h-4 w-32' />
                  <Skeleton className='h-3 w-44' />
                </div>
              </div>
              <Skeleton className='h-8 w-24' />
            </div>
          ) : record ? (
            <div className='flex flex-wrap items-center justify-between gap-4 px-4 py-4'>
              <div className='flex min-w-0 items-center gap-3'>
                <div className='flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground'>
                  <KeyRound className='size-4' />
                </div>
                <div className='min-w-0 space-y-0.5'>
                  <div className='flex items-center gap-2'>
                    <code className='font-mono text-sm font-medium'>
                      •••• {record.hint}
                    </code>
                    <Badge variant='secondary'>{t('apiKey.readOnly')}</Badge>
                  </div>
                  <p className='text-xs text-muted-foreground'>
                    {t('apiKey.createdAt', {
                      time: formatTime(record.created_at, language),
                    })}
                  </p>
                </div>
              </div>
              <div className='flex items-center gap-2'>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  onClick={() => setUsageOpen(true)}
                >
                  <Terminal className='size-3.5' />
                  {t('apiKey.usage')}
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon'
                      className='size-8 text-muted-foreground'
                    >
                      <MoreHorizontal className='size-4' />
                      <span className='sr-only'>{t('card.actions')}</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align='end'>
                    <DropdownMenuItem
                      onClick={() => setConfirmation('regenerate')}
                    >
                      <RefreshCw />
                      {t('apiKey.regenerate')}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className='text-destructive focus:text-destructive'
                      onClick={() => setConfirmation('revoke')}
                    >
                      <Trash2 />
                      {t('apiKey.revoke')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          ) : (
            <div className='flex flex-wrap items-center justify-between gap-4 px-4 py-4'>
              <div className='flex items-center gap-3'>
                <div className='flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground'>
                  <KeyRound className='size-4' />
                </div>
                <div className='space-y-0.5'>
                  <p className='text-sm font-medium'>{t('apiKey.empty')}</p>
                  <p className='text-xs text-muted-foreground'>
                    {t('apiKey.emptyHint')}
                  </p>
                </div>
              </div>
              <Button
                type='button'
                size='sm'
                disabled={generate.isPending}
                onClick={() => generate.mutate()}
              >
                {generate.isPending && <Loader2 className='animate-spin' />}
                {t('apiKey.generate')}
              </Button>
            </div>
          )}
        </div>
      </div>

      <APIUsageDialog
        open={usageOpen}
        onOpenChange={setUsageOpen}
        apiKey={created}
      />

      <ConfirmDialog
        open={confirmation !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmation(null)
        }}
        title={t(
          confirmation === 'revoke'
            ? 'apiKey.revokeTitle'
            : 'apiKey.regenerateTitle'
        )}
        desc={t('apiKey.invalidate')}
        cancelBtnText={t('common.cancel')}
        confirmText={t(
          confirmation === 'revoke' ? 'apiKey.revoke' : 'apiKey.regenerate'
        )}
        destructive
        isLoading={generate.isPending || revoke.isPending}
        handleConfirm={() =>
          confirmation === 'revoke' ? revoke.mutate() : generate.mutate()
        }
      />
    </section>
  )
}
