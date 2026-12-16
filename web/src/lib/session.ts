import { QueryCache, QueryClient, useQuery } from '@tanstack/react-query'
import { api, ApiError, type Session } from './api.ts'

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
