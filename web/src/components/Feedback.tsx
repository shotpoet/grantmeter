import { Alert, Button, Result } from 'antd'
import { RefreshCw } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useI18n } from '../lib/i18n.ts'

export function RefreshButton({ loading, disabled, onClick }: { loading: boolean; disabled?: boolean; onClick: () => void }) {
  const { t } = useI18n()

  return (
    <Button icon={<RefreshCw size={16} />} loading={loading} disabled={disabled} onClick={onClick}>
      {t('common.refresh')}
    </Button>
  )
}

export function ListFeedback({ error, onRetry, retrying = false }: { error: Error | null; onRetry: () => void; retrying?: boolean }) {
  const { t } = useI18n()
  if (!error) return null

  return (
    <Alert
      type="error"
      showIcon
      title={t('common.loadFailed')}
      description={error.message}
      action={
        <Button size="small" loading={retrying} onClick={onRetry}>
          {t('common.retry')}
        </Button>
      }
      className="admin-list-feedback mb-4"
    />
  )
}

// 整页的错误，可以返回上一页或回到账户
export function PageError({ icon, title, description }: { icon: ReactNode; title: string; description: string }) {
  const navigate = useNavigate()
  const { t } = useI18n()

  return (
    <div className="admin-page-error">
      <Result
        icon={icon}
        title={title}
        subTitle={description}
        extra={[
          <Button key="back" onClick={() => void navigate(-1)}>
            {t('error.back')}
          </Button>,
          <Button key="home" type="primary" onClick={() => void navigate('/')}>
            {t('error.home')}
          </Button>,
        ]}
      />
    </div>
  )
}
