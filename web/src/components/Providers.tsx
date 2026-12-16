import { StyleProvider } from '@ant-design/cssinjs'
import { type QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { App, ConfigProvider, type ConfigProviderProps, Empty } from 'antd'
import enUS from 'antd/locale/en_US'
import zhCN from 'antd/locale/zh_CN'
import dayjs from 'dayjs'
import 'dayjs/locale/zh-cn'
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CircleX,
  Ellipsis,
  Eye,
  EyeOff,
  Inbox,
  Info,
  LoaderCircle,
  Search,
  TriangleAlert,
  X,
} from 'lucide-react'
import { type ReactNode, useLayoutEffect, useMemo } from 'react'
import { useI18n } from '../lib/i18n.ts'
import { palettes } from '../palette.ts'
import { headerHeight, themeClass, themeConfig, useReducedMotion, useTheme } from '../theme.ts'

const closeIcon = <X size={16} />
const loadingIcon = <LoaderCircle className="admin-spinner" size="1em" />
const feedbackIcons = {
  infoIcon: <Info size="1em" />,
  successIcon: <CircleCheck size="1em" />,
  warningIcon: <TriangleAlert size="1em" />,
  errorIcon: <CircleAlert size="1em" />,
}

const controlConfig = (t: ReturnType<typeof useI18n>['t']): ConfigProviderProps => {
  const clearIcon = <CircleX size={14} aria-label={t('common.clear')} />

  return {
    wave: { disabled: true },
    button: {
      autoInsertSpace: false,
      loadingIcon,
      classNames: ({ props }) => ({ icon: props.icon ? '' : 'admin-loading-only' }),
    },
    inputPassword: { iconRender: (visible) => (visible ? <Eye size={16} /> : <EyeOff size={16} />) },
    inputSearch: { searchIcon: <Search size={16} /> },
    select: {
      suffixIcon: <ChevronDown size={15} />,
      removeIcon: <X size={12} />,
      menuItemSelectedIcon: <Check size={15} />,
      clearIcon,
      loadingIcon,
    },
    datePicker: { suffixIcon: <CalendarDays size={15} />, clearIcon },
    rangePicker: { separator: <ArrowRight size={14} /> },
    collapse: { expandIcon: ({ isActive }) => <ChevronRight size={16} className={isActive ? 'rotate-90' : ''} /> },
    modal: { ...feedbackIcons, closeIcon, centered: true },
    drawer: { closeIcon },
    alert: { ...feedbackIcons, closeIcon },
    tag: { variant: 'filled' },
    tabs: { more: { icon: <Ellipsis size={16} aria-label={t('common.moreTabs')} /> } },
    spin: { indicator: loadingIcon },
    empty: { image: <Inbox size={22} strokeWidth={1.75} /> },
    renderEmpty: (name) => (name === 'Table.filter' ? null : <Empty />),
    tooltip: { arrow: false, mouseEnterDelay: 0.3 },
    popover: { arrow: false },
    popconfirm: { arrow: false },
  }
}

// antd 的样式放进 `antd` 层，控件图标与主题和 ShotPoet 管理后台一致；主题随 `sp-theme` 与系统设置切换，组件文字随界面语言切换
export default function Providers({ client, children }: { client: QueryClient; children: ReactNode }) {
  const { dark } = useTheme()
  const { language, t } = useI18n()
  const reduced = useReducedMotion()
  const theme = useMemo(() => themeConfig(dark, reduced), [dark, reduced])
  const controls = useMemo(() => controlConfig(t), [t])

  useLayoutEffect(() => {
    document.documentElement.classList.add(themeClass)
    document.documentElement.style.setProperty('--header-height', `${headerHeight}px`)
    document.documentElement.classList.toggle('dark', dark)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', palettes[dark ? 'dark' : 'light'].page)
  }, [dark])

  // 日期组件的月份与星期按 dayjs 的语言显示，与 antd 的语言保持一致
  useLayoutEffect(() => {
    dayjs.locale(language === 'zh' ? 'zh-cn' : 'en')
  }, [language])

  return (
    <StyleProvider layer>
      <ConfigProvider {...controls} locale={language === 'zh' ? zhCN : enUS} theme={theme}>
        <App>
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        </App>
      </ConfigProvider>
    </StyleProvider>
  )
}
