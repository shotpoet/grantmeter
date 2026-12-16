import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Tag, Typography } from 'antd'
import { KeyRound, RefreshCw, Terminal, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { api, type APIKey } from '../lib/api.ts'
import { formatTime } from '../lib/format.ts'
import { useI18n } from '../lib/i18n.ts'
import { APIUsageDialog } from './APIUsageDialog.tsx'
import { copyAction } from './controlIcons.tsx'
import { ListFeedback } from './Feedback.tsx'
import { SettingsRow, SettingsSection } from './Page.tsx'
import { RowMenu } from './RowMenu.tsx'

const queryKey = ['api-key']

// 管理只读的 Admin API Key，完整密钥只在生成后显示一次
export function APIKeySection() {
  const { t, language } = useI18n()
  const { message, modal } = App.useApp()
  const client = useQueryClient()
  const [created, setCreated] = useState<string>()
  const [usageOpen, setUsageOpen] = useState(false)

  const current = useQuery({ queryKey, queryFn: async () => (await api<{ api_key: APIKey | null }>('/api-key')).api_key })
  const record = current.data

  const generate = useMutation({
    mutationFn: () => api<APIKey & { key: string }>('/api-key', { method: 'POST' }),
    onSuccess: ({ key, ...saved }) => {
      setCreated(key)
      client.setQueryData(queryKey, saved)
    },
    onError: (error) => message.error(error.message),
  })

  const revoke = useMutation({
    mutationFn: () => api('/api-key', { method: 'DELETE' }),
    onSuccess: () => {
      setCreated(undefined)
      client.setQueryData(queryKey, null)
      message.success(t('apiKey.revoked'))
    },
    onError: (error) => message.error(error.message),
  })

  // 重新生成与吊销都会让现有密钥立即失效
  const confirm = (action: 'regenerate' | 'revoke') =>
    void modal.confirm({
      title: t(`apiKey.${action}Title`),
      content: t('apiKey.invalidate'),
      okText: t(`apiKey.${action}`),
      cancelText: t('common.cancel'),
      okButtonProps: { danger: true },
      onOk: () => (action === 'revoke' ? revoke.mutateAsync() : generate.mutateAsync()),
    })

  return (
    <SettingsSection title={t('apiKey.title')} description={t('apiKey.description')} loading={current.isPending}>
      <ListFeedback error={current.error} onRetry={() => void current.refetch()} retrying={current.isFetching} />
      {created && (
        <Alert
          type="success"
          showIcon
          className="mb-4"
          title={t('apiKey.once')}
          description={
            <Typography.Text code copyable={copyAction} className="break-all">
              {created}
            </Typography.Text>
          }
          closable={{ 'aria-label': t('common.close'), onClose: () => setCreated(undefined) }}
        />
      )}
      {record && (
        <SettingsRow
          icon={<KeyRound size={18} />}
          title={
            <>
              <span className="font-mono">•••• {record.hint}</span>
              <Tag className="m-0">{t('apiKey.readOnly')}</Tag>
            </>
          }
          detail={t('apiKey.createdAt', { time: formatTime(record.created_at, language) })}
        >
          <Button icon={<Terminal size={16} />} onClick={() => setUsageOpen(true)}>
            {t('apiKey.usage')}
          </Button>
          <RowMenu
            label={`•••• ${record.hint}`}
            menu={{
              items: [
                { key: 'regenerate', icon: <RefreshCw size={16} />, label: t('apiKey.regenerate') },
                { type: 'divider' },
                { key: 'revoke', icon: <Trash2 size={16} />, label: t('apiKey.revoke'), danger: true },
              ],
              onClick: ({ key }) => confirm(key as 'regenerate' | 'revoke'),
            }}
          />
        </SettingsRow>
      )}
      {record === null && (
        <SettingsRow icon={<KeyRound size={18} />} title={t('apiKey.empty')} detail={t('apiKey.emptyHint')}>
          <Button type="primary" loading={generate.isPending} onClick={() => generate.mutate()}>
            {t('apiKey.generate')}
          </Button>
        </SettingsRow>
      )}
      <APIUsageDialog open={usageOpen} apiKey={created} onClose={() => setUsageOpen(false)} />
    </SettingsSection>
  )
}
