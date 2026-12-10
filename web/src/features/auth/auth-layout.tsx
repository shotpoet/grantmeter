import { Logo } from '@/assets/logo'
import { LanguageSwitch } from '@/components/language-switch'
import { ThemeSwitch } from '@/components/theme-switch'

type AuthLayoutProps = {
  children: React.ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className='relative grid min-h-svh place-items-center bg-muted/40 px-4'>
      <div className='absolute end-4 top-4 flex items-center gap-1'>
        <LanguageSwitch />
        <ThemeSwitch />
      </div>
      <div className='flex w-full max-w-sm flex-col gap-6 py-8'>
        <div className='flex items-center justify-center gap-2'>
          <div className='flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground'>
            <Logo className='size-5' />
          </div>
          <h1 className='text-xl font-semibold tracking-tight'>grantmeter</h1>
        </div>
        {children}
      </div>
    </div>
  )
}
