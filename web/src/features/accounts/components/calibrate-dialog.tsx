import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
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
import { CalibrationInput } from './calibration-input'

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
          `/accounts/${encodeURIComponent(account.id)}/sync`,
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

        <CalibrationInput
          label={t('calibrate.response')}
          value={response}
          onChange={setResponse}
        />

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
