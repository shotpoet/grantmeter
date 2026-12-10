import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useI18n } from '@/context/i18n-provider'
import { Button } from '@/components/ui/button'

type CopyButtonProps = {
  value: string
  className?: string
}

/** 把一段文字复制到剪贴板，复制后短暂显示对勾 */
export function CopyButton({ value, className }: CopyButtonProps) {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    await navigator.clipboard.writeText(value)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <Button
      type='button'
      variant='ghost'
      size='icon'
      className={cn('size-7 shrink-0 text-muted-foreground', className)}
      onClick={copy}
    >
      {copied ? <Check className='text-emerald-500' /> : <Copy />}
      <span className='sr-only'>
        {copied ? t('common.copied') : t('common.copy')}
      </span>
    </Button>
  )
}
