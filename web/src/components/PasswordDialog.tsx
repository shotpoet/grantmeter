import { useMutation } from '@tanstack/react-query'
import { App, Form, Input } from 'antd'
import { api, type Session } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.ts'
import { setSession } from '../lib/session.ts'
import { FormDialog } from './FormDialog.tsx'

type Fields = { current_password: string; new_password: string; confirm_password: string }

// 修改管理员的登录密码，须核对当前密码
export function PasswordDialog({ open, email, onClose }: { open: boolean; email: string; onClose: () => void }) {
  const { t } = useI18n()
  const { message } = App.useApp()
  const [form] = Form.useForm<Fields>()

  const save = useMutation({
    mutationFn: ({ current_password, new_password }: Fields) => api<Session>('/profile', { method: 'PUT', body: { email, current_password, new_password } }),
    onSuccess: (session) => {
      setSession(session)
      message.success(t('settings.passwordDone'))
      onClose()
    },
  })

  return (
    <FormDialog<Fields>
      name="password"
      form={form}
      open={open}
      title={t('settings.passwordTitle')}
      okText={t('settings.submit')}
      width={480}
      save={save}
      onClose={onClose}
    >
      <Form.Item name="current_password" label={t('settings.current')} rules={[{ required: true, message: t('settings.currentRequired') }]}>
        <Input.Password autoComplete="current-password" autoFocus />
      </Form.Item>
      <Form.Item
        name="new_password"
        label={t('settings.new')}
        extra={t('settings.newHint')}
        rules={[
          { required: true, message: t('settings.newShort') },
          { min: 8, message: t('settings.newShort') },
        ]}
      >
        <Input.Password autoComplete="new-password" />
      </Form.Item>
      <Form.Item
        name="confirm_password"
        label={t('settings.confirm')}
        dependencies={['new_password']}
        rules={[
          ({ getFieldValue }) => ({
            validator: (_, value) =>
              (value ?? '') === (getFieldValue('new_password') ?? '') ? Promise.resolve() : Promise.reject(new Error(t('settings.mismatch'))),
          }),
        ]}
      >
        <Input.Password autoComplete="new-password" />
      </Form.Item>
    </FormDialog>
  )
}
