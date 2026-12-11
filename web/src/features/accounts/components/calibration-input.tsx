import { ExternalLink } from 'lucide-react'
import { useI18n } from '@/context/i18n-provider'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

const CREDIT_GRANTS_URL =
  'https://platform.openai.com/settings/organization/billing/credit-grants'

type CalibrationInputProps = {
  label: string
  value: string
  onChange: (value: string) => void
}

/** 取得 Credit grants 响应的步骤与粘贴框 */
export function CalibrationInput({
  label,
  value,
  onChange,
}: CalibrationInputProps) {
  const { t } = useI18n()
  const steps = [
    t('calibrate.step1'),
    t('calibrate.step2'),
    t('calibrate.step3'),
  ]

  return (
    <div className='grid gap-4'>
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
        <Label htmlFor='credit-grants-response'>{label}</Label>
        <Textarea
          id='credit-grants-response'
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder='{ "object": "credit_summary", ... }'
          spellCheck={false}
          className='[field-sizing:fixed] h-40 resize-none font-mono text-xs'
        />
      </div>
    </div>
  )
}
