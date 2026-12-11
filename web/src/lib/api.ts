import axios, { AxiosError } from 'axios'

/** 后台所在的 URL 路径前缀，取自入口页的 <base>，在根路径下为空串 */
export const basePath = new URL(document.baseURI).pathname.replace(/\/$/, '')

export const api = axios.create({
  baseURL: `${basePath}/api`,
  headers: { 'X-Requested-With': 'grantmeter' },
})

export type Session = {
  email: string
  version: string
}

/** 一个 OpenAI 账户及其当前赠金周期的额度，未校准或计算失败时没有额度字段 */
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
  error?: string
}

/** Admin API Key 的信息，不含完整密钥 */
export type APIKey = {
  hint: string
  created_at: string
}

export type SyncResult = {
  account: Account
  grants: number
  page_used: number
}

/** 取接口返回的失败原因，没有时取请求本身的错误信息 */
export function errorMessage(error: unknown): string {
  if (error instanceof AxiosError) {
    const message = error.response?.data?.error?.message
    if (typeof message === 'string' && message.length > 0) return message
    return error.message
  }
  return error instanceof Error ? error.message : String(error)
}
