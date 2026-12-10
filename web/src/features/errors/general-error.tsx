import { useNavigate, useRouter } from '@tanstack/react-router'
import { useI18n } from '@/context/i18n-provider'
import { Button } from '@/components/ui/button'

export function GeneralError() {
  const navigate = useNavigate()
  const { history } = useRouter()
  const { t } = useI18n()
  return (
    <div className='h-svh w-full'>
      <div className='m-auto flex h-full w-full flex-col items-center justify-center gap-2'>
        <h1 className='text-[7rem] leading-tight font-bold'>500</h1>
        <span className='font-medium'>{t('error.title')}</span>
        <p className='text-center text-muted-foreground'>
          {t('error.description')}
        </p>
        <div className='mt-6 flex gap-4'>
          <Button variant='outline' onClick={() => history.go(-1)}>
            {t('error.back')}
          </Button>
          <Button onClick={() => navigate({ to: '/' })}>
            {t('error.home')}
          </Button>
        </div>
      </div>
    </div>
  )
}
