import { useMutation } from '@tanstack/react-query'
import { App, Form, Input } from 'antd'
import { api, type Session } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.ts'
import { setSession } from '../lib/session.ts'
import { FormDialog } from './FormDialog.tsx'

type Fields = { email: string; current_password: string }

// 修改管理员的登录邮箱，须核对当前密码
export function EmailDialog({ open, email, onClose }: { open: boolean; email: string; onClose: () => void }) {
  const { t } = useI18n()
  const { message } = App.useApp()
  const [form] = Form.useForm<Fields>()

  const save = useMutation({
    mutationFn: (fields: Fields) => api<Session>('/profile', { method: 'PUT', body: { ...fields, new_password: '' } }),
    onSuccess: (session) => {
      setSession(session)
      message.success(t('settings.emailDone'))
      onClose()
    },
  })

  return (
    <FormDialog<Fields>
      name="email"
      form={form}
      open={open}
      title={t('settings.emailTitle')}
      okText={t('settings.submit')}
      width={480}
      initialValues={{ email }}
      save={save}
      onClose={onClose}
    >
      <Form.Item name="email" label={t('settings.email')} rules={[{ required: true, type: 'email', message: t('settings.emailInvalid') }]}>
        <Input type="email" autoComplete="username" autoFocus />
      </Form.Item>
      <Form.Item name="current_password" label={t('settings.current')} rules={[{ required: true, message: t('settings.currentRequired') }]}>
        <Input.Password autoComplete="current-password" />
      </Form.Item>
    </FormDialog>
  )
}
