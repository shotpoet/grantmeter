import { Button, Spinner } from '@heroui/react'
import { useMutation } from '@tanstack/react-query'
import { Alert, Form, Input } from 'antd'
import { ArrowRight, LockKeyhole, Mail } from 'lucide-react'
import { useEffect } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { LanguageMenu } from '../components/LanguageMenu.tsx'
import { Logo } from '../components/Logo.tsx'
import { SingleSignOn } from '../components/SingleSignOn.tsx'
import { ThemeMenu } from '../components/ThemeMenu.tsx'
import { api, basePath, type Session } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.ts'
import { setSession, useOIDC, useSession } from '../lib/session.ts'

// 登录后回到的页面，只接受站内路径，其他形式一律回首页
function localPath(path: string | null) {
  return path && /^\/(?![/\\])/.test(path) && !path.startsWith('/sign-in') ? path : '/'
}

type Credentials = { email: string; password: string }

// 登录页：用邮箱与密码登录，已登录时回到 `redirect` 指定的页面；启用 OpenID Connect 登录后，密码表单只在带 `local=1` 的应急地址显示
export default function Login() {
  const { t } = useI18n()
  const [params] = useSearchParams()
  const session = useSession()
  const oidc = useOIDC()
  const signIn = useMutation({
    mutationFn: (credentials: Credentials) => api<Session>('/login', { method: 'POST', body: credentials }),
    onSuccess: setSession,
  })

  useEffect(() => {
    document.title = `${t('signIn.submit')} · ShotPoet Grantmeter`
  }, [t])

  if (session.isPending || (!session.data && oidc.isPending)) {
    return (
      <div className="admin-startup" role="status">
        {t('common.loading')}
      </div>
    )
  }

  const target = localPath(params.get('redirect'))
  if (session.data) return <Navigate to={target} replace />

  const singleSignOn = params.get('local') === '1' ? null : oidc.data
  const address = `${basePath}/api/oidc/login?${new URLSearchParams({ redirect: target })}`

  return (
    <main className="admin-login grid min-h-dvh place-items-center px-4 py-12">
      <div className="admin-login-theme flex gap-[3px]">
        <LanguageMenu />
        <ThemeMenu />
      </div>
      <section className="admin-login-box">
        <div className="admin-wordmark">
          <Logo size={44} />
        </div>
        <h1>{t('signIn.title')}</h1>
        {singleSignOn ? (
          <SingleSignOn name={singleSignOn.name} address={address} error={params.get('error')} signedOut={params.get('signed_out') === '1'} />
        ) : (
          <Form<Credentials>
            layout="vertical"
            requiredMark={false}
            onFinish={(credentials) => signIn.mutate(credentials)}
            onValuesChange={() => signIn.reset()}
          >
            <Form.Item name="email" label={t('signIn.email')} rules={[{ required: true, message: t('signIn.emailRequired') }]}>
              <Input prefix={<Mail size={17} />} size="large" placeholder={t('signIn.emailRequired')} type="email" autoComplete="username" autoFocus />
            </Form.Item>
            <Form.Item name="password" label={t('signIn.password')} rules={[{ required: true, message: t('signIn.passwordRequired') }]}>
              <Input.Password prefix={<LockKeyhole size={17} />} size="large" placeholder={t('signIn.passwordRequired')} autoComplete="current-password" />
            </Form.Item>
            {signIn.error && <Alert type="error" showIcon title={signIn.error.message} className="mb-6" />}
            <Button variant="primary" type="submit" isPending={signIn.isPending}>
              {t('signIn.submit')}
              {signIn.isPending ? <Spinner size="sm" color="current" /> : <ArrowRight size={16} />}
            </Button>
          </Form>
        )}
      </section>
    </main>
  )
}
