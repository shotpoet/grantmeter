import { Button, Spinner } from '@heroui/react'
import { Alert } from 'antd'
import { ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useI18n } from '../lib/i18n.ts'

const redirectedAtKey = 'grantmeter-oidc-redirected-at'

// 自动跳转的最短间隔，间隔内再次回到登录页说明登录没有生效，停在按钮上
const redirectInterval = 60_000

// 有单独文案的失败原因，其余按登录失败显示
const reasons = ['denied', 'expired', 'forbidden', 'unavailable'] as const

function recentlyRedirected() {
  try {
    return Math.abs(Date.now() - Number(sessionStorage.getItem(redirectedAtKey))) < redirectInterval
  } catch {
    // 存储不可用时无法判断是否刚跳转过，不自动跳转
    return true
  }
}

// OpenID Connect 登录：没有失败、也不是刚退出时自动跳转到 `address`，其余情况等待点击；`name` 为空时按钮用缺省文字
export function SingleSignOn({ name, address, error, signedOut }: { name: string; address: string; error: string | null; signedOut: boolean }) {
  const { t } = useI18n()
  const [automatic] = useState(() => error === null && !signedOut && !recentlyRedirected())

  useEffect(() => {
    if (!automatic) return
    sessionStorage.setItem(redirectedAtKey, String(Date.now()))
    window.location.replace(address)
  }, [automatic, address])

  return (
    <>
      {error !== null && <Alert type="error" showIcon title={t(`signIn.${reasons.find((reason) => reason === error) ?? 'failed'}`)} className="mb-6" />}
      <Button variant="primary" isPending={automatic} onPress={() => window.location.assign(address)}>
        {name || t('signIn.singleSignOn')}
        {automatic ? <Spinner size="sm" color="current" /> : <ArrowRight size={16} />}
      </Button>
    </>
  )
}
