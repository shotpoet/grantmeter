import { useState } from 'react'
import { basePath } from '@/lib/api'
import { useI18n } from '@/context/i18n-provider'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CopyButton } from '@/features/accounts/components/copy-button'

// Docker Compose 网络里后台的访问地址
const INTERNAL_ORIGIN = 'http://grantmeter:2921'
const NETWORKS = ['internal', 'external'] as const

type Network = (typeof NETWORKS)[number]

type APIUsageDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 刚生成的完整密钥，未提供时使用占位文字 */
  apiKey?: string
}

/** 展示余额查询接口的请求地址、请求头与 curl 示例，支持切换内网与外网地址 */
export function APIUsageDialog({
  open,
  onOpenChange,
  apiKey,
}: APIUsageDialogProps) {
  const { t } = useI18n()
  const [network, setNetwork] = useState<Network>('internal')
  const [addresses, setAddresses] = useState<Record<Network, string>>(() => ({
    internal: `${INTERNAL_ORIGIN}${basePath}`,
    external: `${window.location.origin}${basePath}`,
  }))

  const address = addresses[network]
  const url = `${address.replace(/\/+$/, '')}/api/balances`
  const authorization = `Bearer ${apiKey ?? '<Admin API Key>'}`
  const example = `curl -H 'Authorization: ${authorization}' ${url}`
  const fields = [
    { label: t('apiKey.url'), value: url },
    { label: t('newapi.auth'), value: t('newapi.authValue'), plain: true },
    { label: t('newapi.headerName'), value: 'Authorization' },
    { label: t('newapi.headerValue'), value: authorization },
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-xl'>
        <DialogHeader className='text-start'>
          <DialogTitle>{t('apiKey.usageTitle')}</DialogTitle>
          <DialogDescription>{t('apiKey.usageDescription')}</DialogDescription>
        </DialogHeader>

        <div className='grid gap-4 text-sm'>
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
        </div>

        <DialogFooter>
          <Button variant='outline' onClick={() => onOpenChange(false)}>
            {t('common.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
