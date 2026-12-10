import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { type Account, type SyncResult, api } from '@/lib/api'
import { formatMoneyExact } from '@/lib/format'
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
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

const CREDIT_GRANTS_URL =
  'https://platform.openai.com/settings/organization/billing/credit-grants'

type CalibrateDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  account: Account
}

export function CalibrateDialog({
  open,
  onOpenChange,
  account,
}: CalibrateDialogProps) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const [response, setResponse] = useState('')

  const calibrate = useMutation({
    mutationFn: async () =>
      (
        await api.post<SyncResult>(
          `/accounts/${encodeURIComponent(account.name)}/sync`,
          { response }
        )
      ).data,
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ['accounts'] })
      toast.success(
        t('calibrate.done', {
          name: account.name,
          page: formatMoneyExact(result.page_used),
          computed: formatMoneyExact(result.account.used),
        })
      )
      setResponse('')
      onOpenChange(false)
    },
  })

  const steps = [
    t('calibrate.step1'),
    t('calibrate.step2'),
    t('calibrate.step3'),
  ]
  const empty = response.trim() === ''

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-xl'>
        <DialogHeader className='text-start'>
          <DialogTitle>
            {t('calibrate.title', { name: account.name })}
          </DialogTitle>
          <DialogDescription>{t('calibrate.description')}</DialogDescription>
        </DialogHeader>

        <ol className='grid gap-2 text-sm'>
          {steps.map((step, index) => (
            <li key={step} className='flex gap-3'>
              <span className='flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium'>
                {index + 1}
              </span>
              <span className='text-muted-foreground'>{step}</span>
            </li>
          ))}
        </ol>
        <div>
          <Button variant='outline' size='sm' asChild>
            <a href={CREDIT_GRANTS_URL} target='_blank' rel='noreferrer'>
              {t('calibrate.open')}
              <ExternalLink />
            </a>
          </Button>
        </div>

        <div className='grid gap-2'>
          <Label htmlFor='credit-grants-response'>
            {t('calibrate.response')}
          </Label>
          <Textarea
            id='credit-grants-response'
            value={response}
            onChange={(event) => setResponse(event.target.value)}
            placeholder='{ "object": "credit_summary", ... }'
            spellCheck={false}
            className='[field-sizing:fixed] h-40 resize-none font-mono text-xs'
          />
        </div>

        <DialogFooter>
          <Button variant='outline' onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            disabled={calibrate.isPending || empty}
            onClick={() => calibrate.mutate()}
          >
            {calibrate.isPending && <Loader2 className='animate-spin' />}
            {t('calibrate.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
