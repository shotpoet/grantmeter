import { Button } from 'antd'
import { LockKeyhole, Mail } from 'lucide-react'
import { useState } from 'react'
import { APIKeySection } from '../components/APIKeySection.tsx'
import { EmailDialog } from '../components/EmailDialog.tsx'
import { PageHeader, SettingsRow, SettingsSection } from '../components/Page.tsx'
import { PasswordDialog } from '../components/PasswordDialog.tsx'
import { useI18n } from '../lib/i18n.ts'
import { useSession } from '../lib/session.ts'

// 设置：管理员的邮箱与密码，以及 Admin API Key；启用 OpenID Connect 登录后邮箱不能修改，密码只有应急管理员可以修改
export default function Settings() {
  const { t } = useI18n()
  const session = useSession().data
  const email = session?.email ?? ''
  const emailEditable = !session?.single_sign_on
  const passwordEditable = emailEditable || session.emergency
  const [dialog, setDialog] = useState<'email' | 'password'>()
  const close = () => setDialog(undefined)

  return (
    <section className="admin-page">
      <PageHeader title={t('settings.title')} description={t('settings.description')} />
      <SettingsSection title={t('settings.account')} description={t(passwordEditable ? 'settings.accountDescription' : 'settings.accountSignedIn')}>
        <SettingsRow icon={<Mail size={18} />} title={t('settings.email')} detail={email}>
          {emailEditable && <Button onClick={() => setDialog('email')}>{t('settings.emailTitle')}</Button>}
          {session?.directory && <span className="text-[13px] text-muted-foreground">{t('settings.emailManaged')}</span>}
        </SettingsRow>
        {passwordEditable && (
          <SettingsRow icon={<LockKeyhole size={18} />} title={t('settings.password')} detail="••••••••••••">
            <Button onClick={() => setDialog('password')}>{t('settings.passwordTitle')}</Button>
          </SettingsRow>
        )}
      </SettingsSection>
      <APIKeySection />
      <EmailDialog open={dialog === 'email'} email={email} onClose={close} />
      <PasswordDialog open={dialog === 'password'} email={email} onClose={close} />
    </section>
  )
}
