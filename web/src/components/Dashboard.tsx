import { Card } from '@heroui/react'
import { Skeleton } from 'antd'
import type { ReactNode } from 'react'

export function Metric({ label, icon, value, detail, loading }: { label: string; icon: ReactNode; value?: ReactNode; detail: ReactNode; loading?: boolean }) {
  return (
    <div className="admin-metric" aria-busy={loading}>
      <div className="admin-metric-heading">
        {icon}
        {label}
      </div>
      {loading ? <Skeleton.Input active size="small" /> : <strong>{value ?? '—'}</strong>}
      <span>{detail}</span>
    </div>
  )
}

export function OverviewPanel({ title, action, children, className = '' }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={`admin-overview-panel ${className}`}>
      <Card.Header>
        <h2>{title}</h2>
        {action}
      </Card.Header>
      <Card.Content>{children}</Card.Content>
    </Card>
  )
}
