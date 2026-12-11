import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { type APIKey, api, basePath } from '@/lib/api'
import { formatTime } from '@/lib/format'
import { useI18n } from '@/context/i18n-provider'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { CopyButton } from '@/features/accounts/components/copy-button'

// Docker Compose 网络里后台的访问地址
const INTERNAL_ORIGIN = 'http://grantmeter:2921'
const NETWORKS = ['internal', 'external'] as const

type Network = (typeof NETWORKS)[number]
type Confirmation = 'regenerate' | 'revoke' | null

/** 生成与吊销读取全部账户余额的 Admin API Key，完整密钥只在生成后显示一次 */
export function APIKeyCard() {
  const { t, language } = useI18n()
  const queryClient = useQueryClient()
  const [created, setCreated] = useState<string>()
  const [network, setNetwork] = useState<Network>('internal')
  const [addresses, setAddresses] = useState<Record<Network, string>>(() => ({
    internal: `${INTERNAL_ORIGIN}${basePath}`,
    external: `${window.location.origin}${basePath}`,
  }))
  const address = addresses[network]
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

  const url = `${address.replace(/\/+$/, '')}/api/balances`
  // 完整密钥只在生成后可得，其余时候用占位文字
  const authorization = `Bearer ${created ?? '<Admin API Key>'}`
  const example = `curl -H 'Authorization: ${authorization}' ${url}`
  const fields = [
    { label: t('apiKey.url'), value: url },
    { label: t('newapi.auth'), value: t('newapi.authValue'), plain: true },
    { label: t('newapi.headerName'), value: 'Authorization' },
    { label: t('newapi.headerValue'), value: authorization },
  ]
  const record = current.data

  return (
    <Card className='max-w-xl'>
      <CardHeader>
        <CardTitle>{t('apiKey.title')}</CardTitle>
        <CardDescription>{t('apiKey.description')}</CardDescription>
      </CardHeader>
      <CardContent className='grid gap-4 text-sm'>
        {record && (
          <p className='text-muted-foreground'>
            {t('apiKey.current', {
              hint: record.hint,
              time: formatTime(record.created_at, language),
            })}
          </p>
        )}

        {created && (
          <div className='grid gap-2 rounded-lg border p-3'>
            <p>{t('apiKey.once')}</p>
            <div className='flex items-center justify-between gap-2'>
              <code className='font-mono text-xs break-all'>{created}</code>
              <CopyButton value={created} />
            </div>
          </div>
        )}

        <div className='grid gap-2'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <Label htmlFor='balances-address'>{t('apiKey.address')}</Label>
            <div className='flex gap-1 rounded-lg bg-muted p-1'>
              {NETWORKS.map((item) => (
                <Button
                  key={item}
                  type='button'
                  size='sm'
                  variant={item === network ? 'outline' : 'ghost'}
                  className='h-7'
                  aria-pressed={item === network}
                  onClick={() => setNetwork(item)}
                >
                  {t(`apiKey.${item}`)}
                </Button>
              ))}
            </div>
          </div>
          <Input
            id='balances-address'
            value={address}
            spellCheck={false}
            onChange={(event) =>
              setAddresses({ ...addresses, [network]: event.target.value })
            }
          />
        </div>

        <dl className='grid gap-3 rounded-lg border p-3'>
          {fields.map((field) => (
            <div key={field.label} className='grid gap-1'>
              <dt className='text-xs text-muted-foreground'>{field.label}</dt>
              <dd className='flex items-center justify-between gap-2'>
                {field.plain ? (
                  <span>{field.value}</span>
                ) : (
                  <>
                    <code className='font-mono text-xs break-all'>
                      {field.value}
                    </code>
                    <CopyButton value={field.value} />
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>

        <div className='grid gap-2'>
          <div className='flex items-center justify-between'>
            <Label>{t('apiKey.example')}</Label>
            <CopyButton value={example} />
          </div>
          <pre className='rounded-lg bg-muted p-3 font-mono text-xs break-all whitespace-pre-wrap'>
            {example}
          </pre>
        </div>

        <div className='flex gap-2'>
          {record ? (
            <>
              <Button
                variant='outline'
                onClick={() => setConfirmation('regenerate')}
              >
                {t('apiKey.regenerate')}
              </Button>
              <Button
                variant='outline'
                onClick={() => setConfirmation('revoke')}
              >
                {t('apiKey.revoke')}
              </Button>
            </>
          ) : (
            <Button
              disabled={current.isLoading || generate.isPending}
              onClick={() => generate.mutate()}
            >
              {generate.isPending && <Loader2 className='animate-spin' />}
              {t('apiKey.generate')}
            </Button>
          )}
        </div>
      </CardContent>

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
    </Card>
  )
}
