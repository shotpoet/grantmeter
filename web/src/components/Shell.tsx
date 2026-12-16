import { Button as HeroButton, Modal } from '@heroui/react'
import { Button, Drawer, Dropdown, type MenuProps, Tooltip } from 'antd'
import { Command } from 'cmdk'
import { ChevronDown, ChevronRight, ChevronsUpDown, Menu, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react'
import { type ReactNode, useEffect, useState, useSyncExternalStore } from 'react'
import { Link, useHref, useLocation, useNavigate } from 'react-router'
import { useI18n } from '../lib/i18n.ts'
import { Logo } from './Logo.tsx'
import { ThemeMenu } from './ThemeMenu.tsx'

export type NavigationItem = { key: string; icon: ReactNode; label: string }
export type NavigationGroup = { key: string; label: string; icon: ReactNode; children: NavigationItem[] }

// 侧栏底部的账户：菜单依次显示邮箱、`detail` 与 `menu` 中的操作
export type ShellAccount = { title: string; email: string; detail?: string; menu: MenuProps['items'] }

function PageSearch({ groups }: { groups: NavigationGroup[] }) {
  const navigate = useNavigate()
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const exact = new Map<string, string>()
  for (const { children } of groups) {
    for (const { key, label } of children) {
      exact.set(key, key)
      exact.set(label.toLowerCase(), key)
    }
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k')
        return
      if (!open && [...document.querySelectorAll('[role="dialog"]')].some((dialog) => dialog.getClientRects().length)) return
      event.preventDefault()
      if (!event.repeat) setOpen(!open)
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  return (
    <Modal isOpen={open} onOpenChange={setOpen}>
      <HeroButton variant="ghost" className="admin-page-search" aria-keyshortcuts="Meta+K Control+K">
        <Search size={16} />
        <span className="flex-1 text-start max-md:sr-only">{t('search.title')}</span>
        <kbd className="hidden md:flex">{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'} K</kbd>
      </HeroButton>
      <Modal.Backdrop className="admin-search-backdrop">
        <Modal.Container placement="top" size="lg">
          <Modal.Dialog aria-label={t('search.title')} className="admin-search-dialog">
            <Command
              loop
              label={t('search.title')}
              filter={(key, search, keywords = []) => {
                const term = search.trim().toLowerCase()
                const match = exact.get(term)
                if (match) return key === match ? 1 : 0
                return [key, ...keywords].some((value) => value.toLowerCase().includes(term)) ? 1 : 0
              }}
            >
              <div className="admin-command-input">
                <Search size={18} />
                <Command.Input placeholder={t('search.placeholder')} autoFocus />
                <Modal.CloseTrigger aria-label={t('search.close')} />
              </div>
              <Command.List>
                <Command.Empty>{t('search.empty')}</Command.Empty>
                {groups.map((group) => (
                  <Command.Group key={group.key} heading={group.label}>
                    {group.children.map(({ key, label, icon }) => (
                      <Command.Item
                        key={key}
                        value={key}
                        keywords={[label, group.label]}
                        onSelect={() => {
                          setOpen(false)
                          void navigate(key)
                        }}
                      >
                        {icon}
                        <span>{label}</span>
                        <span className="admin-command-path">{key}</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                ))}
              </Command.List>
              <div className="admin-command-keys">
                <kbd>↑ ↓</kbd> {t('search.keySelect')} <kbd>Enter</kbd> {t('search.keyOpen')} <kbd>Esc</kbd> {t('search.keyClose')}
              </div>
            </Command>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  )
}

function Navigation({
  label,
  groups,
  current,
  compact,
  onSelect,
}: {
  label: string
  groups: NavigationGroup[]
  current: string
  compact: boolean
  onSelect?: () => void
}) {
  const active = groups.find((group) => group.children.some((item) => item.key === current))?.key
  const [sections, setSections] = useState<{ current: string; folded: string[] }>({ current, folded: [] })
  const { folded } = sections

  if (current !== sections.current) setSections({ current, folded: folded.filter((key) => key !== active) })

  useEffect(() => {
    const link = document.querySelector('.admin-nav [aria-current="page"]')
    const items = link?.closest('.admin-nav-items')
    const reveal = () => link?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    reveal()
    items?.addEventListener('transitionend', reveal, { once: true })
    return () => items?.removeEventListener('transitionend', reveal)
  }, [current, compact])

  return (
    <nav className="admin-nav" aria-label={label}>
      {groups.map(({ key, label, icon, children }) => {
        const expanded = compact || !folded.includes(key)
        return (
          <section className="admin-nav-group" aria-label={label} key={key}>
            <button
              type="button"
              className="admin-group-toggle"
              aria-expanded={expanded}
              aria-controls={`nav-${key}`}
              onClick={() => setSections({ current, folded: expanded ? [...folded, key] : folded.filter((id) => id !== key) })}
            >
              {icon}
              {label}
              <ChevronDown size={14} />
            </button>
            <div className="admin-nav-items" id={`nav-${key}`} inert={!expanded}>
              <div>
                {children.map((item) => (
                  <Tooltip key={item.key} title={compact ? item.label : null} placement="right">
                    <Link
                      to={item.key}
                      aria-current={current === item.key ? 'page' : undefined}
                      aria-label={item.label}
                      className="admin-nav-item"
                      onClick={onSelect}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </Link>
                  </Tooltip>
                ))}
              </div>
            </div>
          </section>
        )
      })}
    </nav>
  )
}

// 与导航抽屉的断点保持一致，账户菜单在页面上只挂载一次
const desktopQuery = matchMedia('(min-width: 64rem)')

function subscribeDesktop(listener: () => void) {
  desktopQuery.addEventListener('change', listener)
  return () => desktopQuery.removeEventListener('change', listener)
}

function AccountMenu({ account: { title, email, detail, menu = [] }, compact }: { account: ShellAccount; compact: boolean }) {
  const { t } = useI18n()

  return (
    <Dropdown
      placement={compact ? 'bottomRight' : 'topLeft'}
      trigger={['click']}
      menu={{
        items: [
          {
            key: 'account',
            label: (
              <span className="block max-w-56 text-muted-foreground">
                <span className="block truncate" title={email}>
                  {email || title}
                </span>
                {detail && <span className="block truncate text-xs tabular-nums">{detail}</span>}
              </span>
            ),
            disabled: true,
          },
          { type: 'divider' },
          ...menu,
        ],
      }}
    >
      <button type="button" className="admin-account">
        <span className="sr-only">{compact ? t('shell.accountOf', { title, email }) : t('shell.account')}</span>
        <span className="admin-account-avatar" data-initial={(email || title)[0]?.toUpperCase()} aria-hidden="true" />
        {!compact && (
          <>
            <span className="admin-account-info">
              <span>{title}</span>
              <span title={email}>{email}</span>
            </span>
            <ChevronsUpDown size={15} />
          </>
        )}
      </button>
    </Dropdown>
  )
}

// 页面框架：侧栏、顶栏与页面搜索，结构和样式与 ShotPoet 管理后台一致；`id` 用于保存侧栏的收起状态，`tools` 显示在顶栏的主题菜单之前
export function Shell({
  id,
  name,
  groups,
  current,
  account,
  tools,
  children,
}: {
  id: string
  name: string
  groups: NavigationGroup[]
  current: string
  account?: ShellAccount
  tools?: ReactNode
  children: ReactNode
}) {
  const { t } = useI18n()
  const location = useLocation()
  // 锚点带上当前地址，不受入口页的 `<base>` 影响
  const content = useHref({ pathname: location.pathname, search: location.search, hash: 'main-content' })
  const collapsedKey = `sp-${id}-collapsed`
  const desktop = useSyncExternalStore(subscribeDesktop, () => desktopQuery.matches)
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(collapsedKey) === 'true'
    } catch {
      return false
    }
  })
  const [menuPath, setMenuPath] = useState<string>()
  const menuOpen = menuPath === location.pathname && !desktop
  if (menuPath && !menuOpen) setMenuPath(undefined)

  const group = groups.find((entry) => entry.children.some((item) => item.key === current)) ?? groups[0]
  const page = group.children.find((item) => item.key === current) ?? group.children[0]
  const title = `ShotPoet ${name}`

  useEffect(() => {
    document.title = `${page.label} · ${title}`
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [page.label, title])

  const toggleSidebar = (next: boolean) => {
    setCollapsed(next)
    try {
      localStorage.setItem(collapsedKey, String(next))
    } catch {
      // 存储不可用时只对当前页面生效
    }
  }

  const brand = (
    <Link to={groups[0].children[0].key} aria-label={title} className="admin-wordmark" onClick={() => setMenuPath(undefined)}>
      <Logo size={32} className="admin-logo" />
      <span>ShotPoet</span>
      <span className="admin-wordmark-label">{name}</span>
    </Link>
  )
  const accountMenu = account && <AccountMenu account={account} compact={!desktop || collapsed} />
  const collapseLabel = t(collapsed ? 'shell.expand' : 'shell.collapse')

  return (
    <div className="admin-shell" data-compact={(desktop && collapsed) || undefined}>
      <a className="admin-skip" href={content}>
        {t('shell.skip')}
      </a>
      {desktop ? (
        <aside className="admin-rail">
          <div className="admin-nav-brand">{brand}</div>
          <Navigation label={t('shell.navigation', { name })} groups={groups} current={page.key} compact={collapsed} />
          {accountMenu && <div className="admin-nav-footer">{accountMenu}</div>}
        </aside>
      ) : (
        <Drawer placement="left" size="min(300px, 90vw)" title={brand} rootClassName="admin-nav-drawer" open={menuOpen} onClose={() => setMenuPath(undefined)}>
          <Navigation label={t('shell.navigation', { name })} groups={groups} current={page.key} compact={false} onSelect={() => setMenuPath(undefined)} />
        </Drawer>
      )}
      <div className="admin-workspace">
        <header className="admin-topbar">
          {!desktop && (
            <HeroButton isIconOnly variant="ghost" aria-label={t('shell.open')} aria-expanded={menuOpen} onPress={() => setMenuPath(location.pathname)}>
              <Menu size={19} />
            </HeroButton>
          )}
          {desktop && (
            <Tooltip title={collapseLabel}>
              <Button
                type="text"
                className="admin-nav-toggle"
                aria-label={collapseLabel}
                aria-expanded={!collapsed}
                icon={collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
                onClick={() => toggleSidebar(!collapsed)}
              />
            </Tooltip>
          )}
          <div className="admin-breadcrumb">
            <span className="hidden sm:contents">
              {group.label}
              <ChevronRight size={14} />
            </span>
            <span className="truncate font-medium text-foreground">{page.label}</span>
          </div>
          <PageSearch groups={groups} />
          <div className="admin-header-tools">
            {tools}
            <ThemeMenu />
            {!desktop && accountMenu}
          </div>
        </header>
        <main id="main-content" className="admin-content" tabIndex={-1} key={page.key}>
          {children}
        </main>
      </div>
    </div>
  )
}
