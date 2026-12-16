import { Descriptions, Typography } from 'antd'
import { copyAction } from './controlIcons.tsx'

export type CopyField = { label: string; value: string; plain?: boolean }

// 逐项列出要填写的值，可以单独复制，`plain` 的值只用于对照
export function CopyFields({ items }: { items: CopyField[] }) {
  return (
    <Descriptions
      size="small"
      column={1}
      className="copy-fields"
      items={items.map(({ label, value, plain }) => ({
        key: label,
        label,
        children: plain ? (
          value
        ) : (
          <div className="flex min-w-0 items-start gap-1">
            <span className="font-mono text-xs leading-[22px] break-all">{value}</span>
            <Typography.Text copyable={{ ...copyAction, text: value }} className="flex-none" />
          </div>
        ),
      }))}
    />
  )
}

// 可以整段复制的代码
export function CodeBlock({ label, code }: { label: string; code: string }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2 text-[13px] font-medium text-muted-foreground">
        {label}
        <Typography.Text copyable={{ ...copyAction, text: code }} />
      </div>
      <pre
        className="m-0 max-h-64 overflow-auto rounded-lg p-4 font-mono text-xs break-all whitespace-pre-wrap"
        style={{ background: 'var(--ant-color-fill-quaternary)' }}
      >
        {code}
      </pre>
    </div>
  )
}
