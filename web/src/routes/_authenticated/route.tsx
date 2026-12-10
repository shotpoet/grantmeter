import { AxiosError } from 'axios'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { useAuthStore } from '@/stores/auth-store'
import { type Session, api } from '@/lib/api'
import { AuthenticatedLayout } from '@/components/layout/authenticated-layout'

export const Route = createFileRoute('/_authenticated')({
  // 进入后台前确认登录凭证有效，无效时去登录页
  beforeLoad: async ({ location }) => {
    if (useAuthStore.getState().session) return
    try {
      const { data } = await api.get<Session>('/session')
      useAuthStore.getState().setSession(data)
    } catch (error) {
      if (error instanceof AxiosError && error.response?.status === 401) {
        throw redirect({ to: '/sign-in', search: { redirect: location.href } })
      }
      throw error
    }
  },
  component: AuthenticatedLayout,
})
