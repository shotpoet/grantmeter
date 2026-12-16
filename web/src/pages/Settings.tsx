import { Button } from 'antd'
import { LockKeyhole, Mail } from 'lucide-react'
import { useState } from 'react'
import { APIKeySection } from '../components/APIKeySection.tsx'
import { EmailDialog } from '../components/EmailDialog.tsx'
import { PageHeader, SettingsRow, SettingsSection } from '../components/Page.tsx'
import { PasswordDialog } from '../components/PasswordDialog.tsx'
import { useI18n } from '../lib/i18n.ts'
import { useSession } from '../lib/session.ts'

// 设置：管理员的邮箱与密码，以及 Admin API Key
export default function Settings() {
  const { t } = useI18n()
  const email = useSession().data?.email ?? ''
  const [dialog, setDialog] = useState<'email' | 'password'>()
  const close = () => setDialog(undefined)

  return (
    <section className="admin-page">
      <PageHeader title={t('settings.title')} description={t('settings.description')} />
      <SettingsSection title={t('settings.account')} description={t('settings.accountDescription')}>
        <SettingsRow icon={<Mail size={18} />} title={t('settings.email')} detail={email}>
          <Button onClick={() => setDialog('email')}>{t('settings.emailTitle')}</Button>
        </SettingsRow>
        <SettingsRow icon={<LockKeyhole size={18} />} title={t('settings.password')} detail="••••••••••••">
          <Button onClick={() => setDialog('password')}>{t('settings.passwordTitle')}</Button>
        </SettingsRow>
      </SettingsSection>
      <APIKeySection />
      <EmailDialog open={dialog === 'email'} email={email} onClose={close} />
      <PasswordDialog open={dialog === 'password'} email={email} onClose={close} />
    </section>
  )
}
