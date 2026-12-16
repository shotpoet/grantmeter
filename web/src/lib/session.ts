import { MutationCache, QueryCache, QueryClient, useQuery } from '@tanstack/react-query'
import { api, ApiError, type OIDC, type Session } from './api.ts'

const sessionKey = ['session']

const unauthorized = (error: unknown) => error instanceof ApiError && error.status === 401

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failures, error) => failures < 1 && !(error instanceof ApiError && [400, 401, 403, 404].includes(error.status)),
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
  },
  queryCache: new QueryCache({
    // 登录凭证失效时回到登录页，登录后返回当前页面
    onError: (error) => {
      if (unauthorized(error)) setSession(null)
    },
  }),
  mutationCache: new MutationCache({
    // 启用 OpenID Connect 登录时，写操作遇到登录凭证失效同样回到登录页
    onError: (error, _variables, _result, _mutation, { client }) => {
      if (unauthorized(error) && client.getQueryData<Session | null>(sessionKey)?.single_sign_on) setSession(null)
    },
  }),
})

// 登录、退出与修改资料后更新登录状态
export function setSession(session: Session | null) {
  queryClient.setQueryData(sessionKey, session)
}

// 当前登录的管理员，未登录时为 `null`
export function useSession() {
  return useQuery({
    queryKey: sessionKey,
    queryFn: () =>
      api<Session>('/session').catch((error: unknown) => {
        if (unauthorized(error)) return null
        throw error
      }),
    staleTime: Infinity,
  })
}

// 登录页的 OpenID Connect 配置，没有启用时为 `null`
export function useOIDC() {
  return useQuery({ queryKey: ['oidc'], queryFn: async () => (await api<{ oidc: OIDC | null }>('/oidc')).oidc })
}
