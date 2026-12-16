import { useMutation, useQueryClient } from '@tanstack/react-query'
import { App, Form, Input, Typography } from 'antd'
import { ExternalLink } from 'lucide-react'
import { type Account, api } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.ts'
import { CalibrationField } from './CalibrationField.tsx'
import { FormDialog } from './FormDialog.tsx'
import { SecretInput } from './SecretInput.tsx'

const adminKeysURL = 'https://platform.openai.com/settings/organization/admin-keys'

type Fields = { name: string; admin_key?: string; response?: string }

// 添加或编辑账户，`account` 为空时为添加，可以同时校准；编辑时密钥留空则不更换
export function AccountDialog({ open, account, onClose }: { open: boolean; account?: Account; onClose: () => void }) {
  const { t } = useI18n()
  const { message } = App.useApp()
  const [form] = Form.useForm<Fields>()
  const client = useQueryClient()

  const save = useMutation({
    mutationFn: ({ name, admin_key = '', response = '' }: Fields) => {
      const body = { name: name.trim(), admin_key: admin_key.trim() }
      if (account) return api(`/accounts/${encodeURIComponent(account.id)}`, { method: 'PUT', body })
      return api('/accounts', { method: 'POST', body: { ...body, response: response.trim() } })
    },
    onSuccess: async (_, { name }) => {
      await client.invalidateQueries({ queryKey: ['accounts'] })
      message.success(t(account ? 'edit.done' : 'add.done', { name: name.trim() }))
      onClose()
    },
  })

  return (
    <FormDialog<Fields>
      name="account"
      form={form}
      open={open}
      title={account ? t('edit.title', { name: account.name }) : t('add.title')}
      okText={t(account ? 'edit.submit' : 'add.submit')}
      width={account ? 480 : 600}
      initialValues={{ name: account?.name }}
      save={save}
      onClose={onClose}
    >
      {!account && <Typography.Paragraph type="secondary">{t('add.description')}</Typography.Paragraph>}
      <Form.Item name="name" label={t('add.name')} rules={[{ required: true, whitespace: true, message: t('add.nameRequired') }]}>
        <Input placeholder="main" autoComplete="off" autoFocus />
      </Form.Item>
      <Form.Item
        name="admin_key"
        label={t(account ? 'edit.key' : 'add.key')}
        rules={account ? undefined : [{ required: true, whitespace: true, message: t('add.keyRequired') }]}
        extra={
          account ? (
            t('edit.keyHint')
          ) : (
            <>
              {t('add.keyHint')}{' '}
              <a href={adminKeysURL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline underline-offset-4">
                {t('add.keyLink')}
                <ExternalLink size={13} />
              </a>
            </>
          )
        }
      >
        <SecretInput placeholder="sk-admin-..." />
      </Form.Item>
      {!account && (
        <div className="mt-2 border-t border-border pt-5">
          <CalibrationField label={t('add.response')} />
        </div>
      )}
    </FormDialog>
  )
}
