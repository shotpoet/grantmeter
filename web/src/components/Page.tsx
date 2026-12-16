import { Card, Typography } from 'antd'
import type { ReactNode } from 'react'

export function PageHeader({ title, description, extra }: { title: ReactNode; description?: ReactNode; extra?: ReactNode }) {
  return (
    <header className="admin-page-header">
      <div className="admin-title-group">
        <h1>{title}</h1>
        {description && <div className="admin-page-meta">{description}</div>}
      </div>
      {extra && <div className="admin-page-actions">{extra}</div>}
    </header>
  )
}

// 设置分区的标题置于顶部，编辑区域占满面板宽度
export function SettingsSection({
  title,
  description,
  extra,
  children,
  loading,
}: {
  title: string
  description?: ReactNode
  extra?: ReactNode
  children: ReactNode
  loading?: boolean
}) {
  return (
    <Card title={<h2>{title}</h2>} extra={extra} loading={loading} className="admin-settings-section" data-section={title} tabIndex={-1}>
      {description && <Typography.Paragraph type="secondary">{description}</Typography.Paragraph>}
      {children}
    </Card>
  )
}

// 设置分区中的一行：左侧是名称与当前值，右侧是操作，放不下时操作换到下一行
export function SettingsRow({ icon, title, detail, children }: { icon: ReactNode; title: ReactNode; detail: ReactNode; children?: ReactNode }) {
  return (
    <div className="settings-row">
      <div className="flex min-w-0 flex-auto items-center gap-3.5">
        <span className="settings-row-icon">{icon}</span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 font-medium text-foreground">{title}</div>
          <div className="text-[13px] wrap-anywhere text-muted-foreground">{detail}</div>
        </div>
      </div>
      {children && <div className="ms-auto flex items-center gap-2">{children}</div>}
    </div>
  )
}
