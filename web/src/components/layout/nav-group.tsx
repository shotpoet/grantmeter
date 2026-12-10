import { Link, useLocation } from '@tanstack/react-router'
import { Settings, WalletCards } from 'lucide-react'
import { useI18n } from '@/context/i18n-provider'
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'

export function NavGroup() {
  const { setOpenMobile } = useSidebar()
  const { t } = useI18n()
  const pathname = useLocation({ select: (location) => location.pathname })

  const items = [
    { title: t('nav.accounts'), to: '/', icon: WalletCards },
    { title: t('nav.settings'), to: '/settings', icon: Settings },
  ] as const

  return (
    <SidebarGroup>
      <SidebarGroupLabel>{t('nav.group')}</SidebarGroupLabel>
      <SidebarMenu>
        {items.map((item) => (
          <SidebarMenuItem key={item.to}>
            <SidebarMenuButton
              asChild
              isActive={
                item.to === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.to)
              }
              tooltip={item.title}
            >
              <Link to={item.to} onClick={() => setOpenMobile(false)}>
                <item.icon />
                <span>{item.title}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  )
}
