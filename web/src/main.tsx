import { StrictMode } from 'react'
import ReactDOM from 'react-dom/client'
import { AxiosError } from 'axios'
import {
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { useAuthStore } from '@/stores/auth-store'
import { basePath } from '@/lib/api'
import { handleServerError } from '@/lib/handle-server-error'
import { I18nProvider } from './context/i18n-provider'
import { ThemeProvider } from './context/theme-provider'
// Generated Routes
import { routeTree } from './routeTree.gen'
// Styles
import './styles/index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) =>
        failureCount < 1 &&
        !(
          error instanceof AxiosError &&
          [400, 401, 403, 404].includes(error.response?.status ?? 0)
        ),
      refetchOnWindowFocus: false,
      staleTime: 30 * 1000,
    },
    mutations: {
      onError: (error) => handleServerError(error),
    },
  },
  queryCache: new QueryCache({
    onError: (error) => {
      // 登录凭证失效时回到登录页，登录后返回当前页面
      if (error instanceof AxiosError && error.response?.status === 401) {
        useAuthStore.getState().setSession(null)
        const redirect = router.state.location.href
        router.navigate({ to: '/sign-in', search: { redirect } })
      }
    },
  }),
})

// 后台挂在 <base> 指明的路径之下
const router = createRouter({
  routeTree,
  basepath: basePath || '/',
  context: { queryClient },
  defaultPreload: 'intent',
  defaultPreloadStaleTime: 0,
})

// Register the router instance for type safety
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

const rootElement = document.getElementById('root')!
if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement)
  root.render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <I18nProvider>
            <RouterProvider router={router} />
          </I18nProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </StrictMode>
  )
}
