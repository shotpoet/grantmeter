import { text } from './i18n.ts'

// 后台所在的 URL 路径前缀，取自入口页的 `<base>`，在根路径下为空串
export const basePath = new URL(document.baseURI).pathname.replace(/\/$/, '')

export type Session = {
  email: string
  version: string
  // 启用了 OpenID Connect 登录
  single_sign_on?: boolean
  // 启用 OpenID Connect 登录后该管理员仍可用密码登录
  emergency?: boolean
  // 邮箱由提供方的用户目录同步
  directory?: boolean
  // 外部的应用切换器：脚本地址与自定义元素名
  switcher?: { script: string; element: string }
}

// 登录页的 OpenID Connect 配置，`name` 是登录按钮的文字，为空时用缺省文字
export type OIDC = {
  name: string
}

// 一个 OpenAI 账户及其当前赠金周期的额度，未校准或从未成功获取时没有额度字段
export type Account = {
  id: string
  name: string
  organization_id: string
  key_hint: string
  calibrated: boolean
  grant_amount?: number
  granted_at?: string
  expires_at?: string
  next_grant_at?: string
  next_grant_amount?: number
  used?: number
  remaining?: number
  overage?: number
  estimated?: boolean
  start_day_split?: boolean
  // 获取以上额度的时刻
  updated_at?: string
  // 最近一次获取失败的原因
  error?: string
}

// Admin API Key 的信息，不含完整密钥
export type APIKey = {
  hint: string
  created_at: string
}

export type SyncResult = {
  account: Account
  grants: number
  page_used: number
}

// 接口错误，`status` 为 0 表示无法连接服务
export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
}

// 调用后端接口：请求体按 JSON 发送，失败时抛出 `ApiError`，带上接口返回的原因
export async function api<T>(path: string, { method = 'GET', body }: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { 'X-Requested-With': 'grantmeter' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(`${basePath}/api${path}`, { method, headers, body: JSON.stringify(body) })
  } catch {
    throw new ApiError(0, text('error.network'))
  }

  if (!response.ok) {
    const data = await response.json().catch(() => null)
    const message = data?.error?.message
    throw new ApiError(response.status, typeof message === 'string' && message ? message : text('error.request', { status: response.status }))
  }

  return response.json()
}
