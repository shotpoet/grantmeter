import { useState } from 'react'
import { type Account } from '@/lib/api'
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
import { CopyButton } from './copy-button'

const STORAGE_KEY = 'grantmeter-api-address'
const BALANCE_PATH = '/v1/dashboard/billing/credit_grants'
const ORGANIZATION_HEADER = 'OpenAI-Organization'

type NewAPIDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  account: Account
}

/** 给出在 NewAPI 的「余额查询」路由里要填的值，余额接口的地址可按实际部署修改 */
export function NewAPIDialog({
  open,
  onOpenChange,
  account,
}: NewAPIDialogProps) {
  const { t } = useI18n()
  const [address, setAddress] = useState(
    () => localStorage.getItem(STORAGE_KEY) ?? 'http://grantmeter:2920'
  )

  const upstream = `${address.replace(/\/+$/, '')}${BALANCE_PATH}`
  const route = JSON.stringify(
    {
      incoming_path: BALANCE_PATH,
      upstream_path: upstream,
      converter: 'none',
      auth: {
        type: 'header',
        name: ORGANIZATION_HEADER,
        value: account.organization_id,
      },
    },
    null,
    2
  )

  const fields = [
    { label: t('newapi.upstream'), value: upstream },
    { label: t('newapi.auth'), value: t('newapi.authValue'), plain: true },
    { label: t('newapi.headerName'), value: ORGANIZATION_HEADER },
    { label: t('newapi.headerValue'), value: account.organization_id },
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-xl'>
        <DialogHeader className='text-start'>
          <DialogTitle>{t('newapi.title', { name: account.name })}</DialogTitle>
          <DialogDescription>{t('newapi.description')}</DialogDescription>
        </DialogHeader>

        <div className='grid gap-2'>
          <Label htmlFor='api-address'>{t('newapi.address')}</Label>
          <Input
            id='api-address'
            value={address}
            spellCheck={false}
            onChange={(event) => {
              setAddress(event.target.value)
              localStorage.setItem(STORAGE_KEY, event.target.value)
            }}
          />
        </div>

        <dl className='grid gap-3 rounded-lg border p-3 text-sm'>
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
            <Label>{t('newapi.json')}</Label>
            <CopyButton value={route} />
          </div>
          <pre className='max-h-56 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs'>
            {route}
          </pre>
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
