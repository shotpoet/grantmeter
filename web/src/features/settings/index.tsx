import { useState } from 'react'
import { useAuthStore } from '@/stores/auth-store'
import { useI18n } from '@/context/i18n-provider'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Main } from '@/components/layout/main'
import { PageHeader } from '@/components/layout/page-header'
import { APIKeySection } from './api-key-section'
import { EmailDialog } from './email-dialog'
import { PasswordDialog } from './password-dialog'

type ActiveDialog = 'email' | 'password' | null

export function Settings() {
  const { t } = useI18n()
  const session = useAuthStore((state) => state.session)
  const [dialog, setDialog] = useState<ActiveDialog>(null)

  const close = (open: boolean) => {
    if (!open) setDialog(null)
  }

  return (
    <>
      <PageHeader />
      <Main>
        <div>
          <h1 className='text-2xl font-bold tracking-tight'>
            {t('settings.title')}
          </h1>
          <p className='text-muted-foreground'>{t('settings.description')}</p>
        </div>

        <Separator className='my-6' />

        <div className='max-w-4xl space-y-8'>
          <section className='grid gap-x-10 gap-y-4 md:grid-cols-[240px_1fr]'>
            <div className='space-y-1'>
              <h2 className='text-base font-medium'>{t('settings.account')}</h2>
              <p className='text-sm text-muted-foreground'>
                {t('settings.accountDescription')}
              </p>
            </div>

            <div className='divide-y rounded-lg border bg-card'>
              <div className='flex flex-wrap items-center justify-between gap-4 px-4 py-3.5'>
                <div className='min-w-0 space-y-0.5'>
                  <p className='text-sm font-medium'>{t('settings.email')}</p>
                  <p className='truncate text-sm text-muted-foreground'>
                    {session?.email}
                  </p>
                </div>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  onClick={() => setDialog('email')}
                >
                  {t('settings.emailEdit')}
                </Button>
              </div>

              <div className='flex flex-wrap items-center justify-between gap-4 px-4 py-3.5'>
                <div className='space-y-0.5'>
                  <p className='text-sm font-medium'>
                    {t('settings.password')}
                  </p>
                  <p className='text-sm tracking-widest text-muted-foreground'>
                    ••••••••••••
                  </p>
                </div>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  onClick={() => setDialog('password')}
                >
                  {t('settings.passwordEdit')}
                </Button>
              </div>
            </div>
          </section>

          <Separator />

          <APIKeySection />
        </div>
      </Main>

      <EmailDialog open={dialog === 'email'} onOpenChange={close} />
      <PasswordDialog open={dialog === 'password'} onOpenChange={close} />
    </>
  )
}
