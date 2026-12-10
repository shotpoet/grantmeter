import { create } from 'zustand'
import { type Session } from '@/lib/api'

type AuthState = {
  /** 当前登录的管理员，未登录时为 null */
  session: Session | null
  setSession: (session: Session | null) => void
}

export const useAuthStore = create<AuthState>()((set) => ({
  session: null,
  setSession: (session) => set({ session }),
}))
