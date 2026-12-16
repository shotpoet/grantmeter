import { theme as antdTheme, type ThemeConfig } from 'antd'
import { useSyncExternalStore } from 'react'
import { installPalette, palettes } from './palette.ts'

installPalette()

export type Theme = 'light' | 'dark' | 'system'

const root = document.documentElement
const media = matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

// 与产品端共用 `sp-theme` 与 `data-theme`：`index.html` 在首次绘制前按保存的选择设置，未设置即跟随系统
function getTheme(): Theme {
  const value = root.dataset.theme

  return value === 'light' || value === 'dark' ? value : 'system'
}

function isDark() {
  const theme = getTheme()

  return theme === 'dark' || (theme === 'system' && media.matches)
}

function applyTheme(theme: Theme) {
  if (theme === 'system') delete root.dataset.theme
  else root.dataset.theme = theme

  listeners.forEach((listener) => listener())
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem('sp-theme', theme)
  } catch {
    // 存储不可用时只对当前页面生效
  }

  applyTheme(theme)
}

window.addEventListener('storage', (event) => {
  if (event.key !== 'sp-theme' || event.storageArea !== localStorage) return
  const value = event.newValue
  applyTheme(value === 'light' || value === 'dark' ? value : 'system')
})

function subscribe(listener: () => void) {
  listeners.add(listener)
  media.addEventListener('change', listener)

  return () => {
    listeners.delete(listener)
    media.removeEventListener('change', listener)
  }
}

// 当前的主题选择，以及实际生效的是否为深色
export function useTheme() {
  return { theme: useSyncExternalStore(subscribe, getTheme), dark: useSyncExternalStore(subscribe, isDark) }
}

export const fontFamily = '"Admin Hyphen", "Inter Variable", -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", Arial, sans-serif'

// 厂商图标按产品端配色预览
export const themePreviews = [
  { key: 'light', label: 'Light', background: '#FAF8F3', color: '#191816', border: '#EAE5DC' },
  { key: 'dark', label: 'Dark', background: '#181714', color: '#F1EEE7', border: '#302E29' },
] as const

// 顶栏的高度，吸顶的表头停在它下方
export const headerHeight = 56

// 主题变量同时挂到文档根节点，供导航、图表、表单和独立浮层使用
export const themeClass = 'admin-theme'
export const motion = {
  fast: 160,
  standard: 240,
  ease: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  enter: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  exit: 'cubic-bezier(0.4, 0, 1, 1)',
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

export function prefersReducedMotion() {
  return reducedMotion.matches
}

function subscribeMotion(listener: () => void) {
  reducedMotion.addEventListener('change', listener)
  return () => reducedMotion.removeEventListener('change', listener)
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribeMotion, prefersReducedMotion)
}

export function themeConfig(dark: boolean, reduced: boolean): ThemeConfig {
  const p = palettes[dark ? 'dark' : 'light']
  const field = {
    hoverBorderColor: p.borderStrong,
    activeBorderColor: p.focusBorder,
    activeShadow: `0 0 0 3px ${p.focusRing}`,
    errorActiveShadow: `0 0 0 3px ${p.dangerSoft}`,
    warningActiveShadow: `0 0 0 3px ${p.warningSoft}`,
  }

  return {
    cssVar: { key: themeClass },
    algorithm: (seed) => ({
      ...(dark ? antdTheme.darkAlgorithm(seed) : antdTheme.defaultAlgorithm(seed)),
      colorPrimary: seed.colorPrimary,
      colorLink: seed.colorLink,
      colorInfo: seed.colorInfo,
      colorSuccess: seed.colorSuccess,
      colorWarning: seed.colorWarning,
      colorError: seed.colorError,
    }),
    token: {
      fontFamily,
      fontWeightStrong: 500,
      fontSize: 14,
      fontSizeSM: 13,
      fontSizeLG: 15,
      fontSizeHeading1: 22,
      fontSizeHeading2: 20,
      fontSizeHeading3: 17,
      fontSizeHeading4: 15,
      fontSizeHeading5: 14,
      borderRadius: 12,
      borderRadiusXS: 6,
      borderRadiusSM: 10,
      borderRadiusLG: 18,
      controlHeightSM: 30,
      controlHeight: 36,
      controlHeightLG: 42,
      controlInteractiveSize: 16,
      colorPrimary: p.primary,
      colorPrimaryHover: p.primaryHover,
      colorPrimaryActive: p.primaryPressed,
      colorPrimaryText: p.text,
      colorPrimaryTextHover: p.text2,
      colorPrimaryTextActive: p.ink,
      colorPrimaryBorder: p.borderStrong,
      colorPrimaryBorderHover: p.focusBorder,
      colorPrimaryBg: p.hover,
      colorPrimaryBgHover: p.pressed,
      colorLink: p.text,
      colorLinkHover: p.ink,
      colorLinkActive: p.ink,
      colorInfo: p.info,
      colorInfoText: p.infoText,
      colorInfoBg: p.infoSoft,
      colorInfoBorder: p.infoSoft,
      colorSuccess: p.success,
      colorSuccessText: p.successText,
      colorSuccessBg: p.successSoft,
      colorSuccessBorder: p.successSoft,
      colorWarning: p.warning,
      colorWarningText: p.warningText,
      colorWarningBg: p.warningSoft,
      colorWarningBorder: p.warningSoft,
      colorError: p.danger,
      colorErrorText: p.dangerText,
      colorErrorBg: p.dangerSoft,
      colorErrorBorder: p.dangerSoft,
      colorErrorHover: p.dangerText,
      colorErrorActive: p.dangerText,
      colorTextBase: p.text,
      colorText: p.text,
      colorTextHeading: p.ink,
      colorTextSecondary: p.text2,
      colorTextTertiary: p.text3,
      colorTextQuaternary: p.text4,
      colorTextDisabled: p.text4,
      colorTextPlaceholder: p.text4,
      colorTextLightSolid: p.onPrimary,
      colorIcon: p.text3,
      colorIconHover: p.ink,
      colorBgBase: p.page,
      colorBgLayout: p.page,
      colorBgContainer: p.surface,
      colorBgElevated: p.elevated,
      colorBgSpotlight: p.elevated,
      colorBgMask: p.backdrop,
      colorBorder: p.border,
      colorBorderSecondary: p.separator,
      colorSplit: p.separator,
      colorFill: p.pressed,
      colorFillSecondary: p.hover,
      colorFillTertiary: p.surface2,
      colorFillQuaternary: p.surface2,
      colorFillAlter: p.surface2,
      colorBgContainerDisabled: p.surface2,
      colorBgTextHover: p.hover,
      colorBgTextActive: p.pressed,
      controlItemBgHover: p.surface2,
      controlItemBgActive: p.hover,
      controlItemBgActiveHover: p.pressed,
      controlOutline: p.focusRing,
      controlOutlineWidth: 3,
      lineWidthFocus: 2,
      boxShadow: p.overlayShadow,
      boxShadowSecondary: p.overlayShadow,
      boxShadowTertiary: p.cardShadow,
      motion: !reduced,
      motionDurationFast: `${motion.fast / 1000}s`,
      motionDurationMid: `${motion.fast / 1000}s`,
      motionDurationSlow: `${motion.standard / 1000}s`,
      motionEaseInOut: motion.ease,
      motionEaseInOutCirc: motion.ease,
      motionEaseOut: motion.enter,
      motionEaseOutCirc: motion.enter,
      motionEaseOutQuint: motion.enter,
      motionEaseOutBack: motion.enter,
      motionEaseInBack: motion.exit,
      motionEaseInQuint: motion.exit,
    },
    components: {
      Card: { headerFontSize: 15, headerHeight: 54, bodyPadding: 24, headerPadding: 24 },
      Button: {
        fontWeight: 500, iconGap: 7, contentFontSizeSM: 13, paddingInlineSM: 10, paddingInline: 14, paddingInlineLG: 18,
        primaryColor: p.onAction, dangerColor: '#FFFFFF', primaryShadow: 'none', dangerShadow: 'none', defaultShadow: 'none',
        defaultBorderColor: 'transparent', defaultHoverBorderColor: 'transparent', defaultActiveBorderColor: 'transparent',
        defaultBg: p.btn2Surface, defaultHoverBg: p.btn2Surface, defaultActiveBg: p.btn2Surface,
        defaultColor: p.text, defaultHoverColor: p.ink, defaultActiveColor: p.ink,
        textTextColor: p.text2, textTextHoverColor: p.ink, textTextActiveColor: p.ink, textHoverBg: 'transparent',
        linkHoverBg: 'transparent', colorLink: p.text, colorLinkHover: p.ink, colorLinkActive: p.ink,
      },
      FloatButton: { controlHeightLG: 40, colorTextLightSolid: p.onAction },
      Form: { itemMarginBottom: 22, labelFontSize: 13, labelColor: p.text, verticalLabelPadding: '0 0 7px' },
      Input: field,
      InputNumber: { ...field, handleHoverColor: p.ink, handleBg: p.surface2 },
      Select: {
        hoverBorderColor: field.hoverBorderColor, activeBorderColor: field.activeBorderColor, activeOutlineColor: p.focusRing,
        optionSelectedColor: p.ink, optionSelectedBg: p.hover, optionSelectedFontWeight: 500,
        optionActiveBg: p.surface2, optionHeight: 36, optionPadding: '7px 11px', multipleItemBg: p.surface2,
      },
      DatePicker: {
        ...field, cellBgDisabled: 'transparent', cellHoverBg: p.hover, cellActiveWithRangeBg: p.hover, cellHoverWithRangeBg: p.pressed,
        cellRangeBorderColor: p.borderStrong, colorTextLightSolid: p.onPrimary,
      },
      Checkbox: { borderRadiusSM: 5, colorWhite: p.onPrimary },
      Radio: { radioSize: 16, dotSize: 8, buttonCheckedBg: p.elevated, buttonSolidCheckedColor: p.onPrimary },
      Switch: {
        trackHeight: 20, trackMinWidth: 36, handleSize: 16, trackPadding: 2,
        trackHeightSM: 16, trackMinWidthSM: 28, handleSizeSM: 12,
        handleShadow: `0 0 0 .5px rgb(${p.shadow} / .08), 0 1px 2px rgb(${p.shadow} / .18), 0 2px 6px -2px rgb(${p.shadow} / .18)`,
        colorTextLightSolid: p.onPrimary,
      },
      Slider: { trackBg: p.primary, trackHoverBg: p.primaryHover, handleColor: p.primary, handleActiveColor: p.primaryHover },
      Segmented: {
        trackPadding: 3, trackBg: p.surface2, itemColor: p.text2, itemSelectedColor: p.ink,
        itemSelectedBg: dark ? p.pressed : '#FFFFFF', itemHoverBg: 'transparent', itemHoverColor: p.ink, itemActiveBg: 'transparent',
      },
      Tabs: {
        titleFontSize: 14, horizontalItemGutter: 24, itemColor: p.text2, itemSelectedColor: p.ink,
        itemHoverColor: p.ink, itemActiveColor: p.ink, inkBarColor: p.primary,
      },
      Table: {
        fontSize: 13, cellFontSize: 13, cellFontSizeMD: 13, cellFontSizeSM: 13,
        cellPaddingBlock: 8, cellPaddingInline: 10, cellPaddingBlockMD: 7, cellPaddingInlineMD: 8,
        cellPaddingBlockSM: 6, cellPaddingInlineSM: 8, headerBg: p.surface, headerColor: p.text3,
        headerSplitColor: 'transparent', headerSortHoverBg: p.surface2, headerSortActiveBg: p.surface, bodySortBg: 'transparent',
        rowHoverBg: p.rowHover, rowSelectedBg: p.surface2, rowSelectedHoverBg: p.hover,
        borderColor: p.rowLine, rowExpandedBg: p.surface2, headerBorderRadius: 0,
      },
      Pagination: { itemSize: 32, itemSizeSM: 28, itemActiveBg: p.hover, itemActiveColor: p.ink, itemActiveColorHover: p.ink },
      Statistic: { titleFontSize: 13, contentFontSize: 22 },
      Tag: { defaultBg: p.surface2, defaultColor: p.text2 },
      Collapse: { headerBg: p.surface2, contentBg: p.surface },
      Alert: { borderRadius: 14, defaultPadding: '10px 14px', withDescriptionPadding: '14px 16px' },
      Modal: { titleFontSize: 17, headerBg: p.elevated, contentBg: p.elevated, footerBg: p.elevated },
      Drawer: { colorBgElevated: p.elevated },
      Dropdown: { paddingBlock: 7 },
      Tooltip: { borderRadius: 10, fontSize: 13, colorBgSpotlight: p.elevated, colorTextLightSolid: p.text },
      Progress: { defaultColor: p.brand, remainingColor: p.surface2 },
      Badge: { colorError: p.brand },
    },
  }
}
