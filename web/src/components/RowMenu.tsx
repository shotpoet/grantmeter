import { Button, Dropdown, type MenuProps } from 'antd'
import { Ellipsis } from 'lucide-react'
import { useRef } from 'react'
import { useI18n } from '../lib/i18n.ts'

// 操作菜单保留记录标识，打开后也能核对操作对象
export function RowMenu({ label, menu, loading, disabled }: { label: string; menu: MenuProps; loading?: boolean; disabled?: boolean }) {
  const { t } = useI18n()
  const trigger = useRef<HTMLButtonElement>(null)
  if (!menu.items?.some(Boolean)) return null

  return (
    <Dropdown
      trigger={['click']}
      placement="bottomRight"
      classNames={{ root: 'admin-row-menu' }}
      menu={{
        ...menu,
        items: [{ type: 'group', label: <span className="admin-row-menu-label">{label}</span>, children: menu.items }],
        onKeyDown: (event) => {
          menu.onKeyDown?.(event)
          if (event.key === 'Escape') trigger.current?.focus()
        },
      }}
      autoFocus
      disabled={disabled || loading}
    >
      <Button
        ref={trigger}
        type="text"
        size="small"
        className="admin-row-more"
        aria-label={t('common.moreActions', { name: label })}
        aria-haspopup="menu"
        disabled={disabled}
        loading={loading}
        icon={<Ellipsis size={16} />}
      />
    </Dropdown>
  )
}
