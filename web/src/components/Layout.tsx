import { App, Button, Result } from 'antd'
import { CircleAlert, Gift, LogOut, Settings, SlidersHorizontal, WalletCards } from 'lucide-react'
import { useState } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { api, type Session } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.ts'
import { queryClient, setSession, useSession } from '../lib/session.ts'
import { AppSwitcher } from './AppSwitcher.tsx'
import { LanguageMenu } from './LanguageMenu.tsx'
import { type NavigationGroup, Shell } from './Shell.tsx'

// 登录后的页面框架，未登录时跳转到登录页，登录后回到当前页面
export default function Layout() {
  const { t } = useI18n()
  const { pathname, search, hash } = useLocation()
  const session = useSession()
  // 退出登录后的登录页地址，启用 OpenID Connect 登录时注明刚退出，登录页不自动跳转
  const [signedOut, setSignedOut] = useState<string>()

  if (session.isPending) {
    return (
      <div className="admin-startup" role="status">
        {t('common.loading')}
      </div>
    )
  }

  if (session.error) {
    return (
      <div className="admin-page-error">
        <Result
          icon={<CircleAlert />}
          title={t('error.session')}
          subTitle={session.error.message}
          extra={
            <Button type="primary" loading={session.isFetching} onClick={() => void session.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      </div>
    )
  }

  if (!session.data) return <Navigate to={signedOut ?? `/sign-in?${new URLSearchParams({ redirect: pathname + search + hash })}`} replace />

  // 退出登录后清空缓存，回到登录页
  const signOut = async () => {
    await api('/logout', { method: 'POST' }).catch(() => undefined)
    setSignedOut(session.data?.single_sign_on ? '/sign-in?signed_out=1' : '/sign-in')
    setSession(null)
    queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== 'session' })
  }

  return <Frame session={session.data} current={pathname.replace(/\/+$/, '') || '/'} onSignOut={signOut} />
}

function Frame({ session, current, onSignOut }: { session: Session; current: string; onSignOut: () => Promise<void> }) {
  const { t } = useI18n()
  const { modal } = App.useApp()
  const navigate = useNavigate()

  const groups: NavigationGroup[] = [
    { key: 'grants', label: t('nav.grants'), icon: <Gift />, children: [{ key: '/', label: t('nav.accounts'), icon: <WalletCards /> }] },
    { key: 'system', label: t('nav.system'), icon: <Settings />, children: [{ key: '/settings', label: t('nav.settings'), icon: <SlidersHorizontal /> }] },
  ]

  const confirmSignOut = () =>
    void modal.confirm({
      title: t('signOut.title'),
      content: t('signOut.description'),
      okText: t('nav.signOut'),
      cancelText: t('common.cancel'),
      okButtonProps: { danger: true },
      onOk: onSignOut,
    })

  return (
    <Shell
      id="grantmeter"
      name="Grantmeter"
      groups={groups}
      current={current}
      account={{
        title: t('settings.account'),
        email: session.email,
        detail: t('nav.version', { version: session.version }),
        menu: [
          { key: 'settings', icon: <SlidersHorizontal size={16} />, label: t('nav.settings'), onClick: () => void navigate('/settings') },
          { key: 'signOut', icon: <LogOut size={16} />, label: t('nav.signOut'), onClick: confirmSignOut },
        ],
      }}
      tools={
        <>
          <LanguageMenu />
          {session.switcher && <AppSwitcher {...session.switcher} />}
        </>
      }
    >
      <Outlet />
    </Shell>
  )
}
