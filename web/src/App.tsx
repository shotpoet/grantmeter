import { CircleAlert, FileQuestionMark } from 'lucide-react'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { PageError } from './components/Feedback.tsx'
import Layout from './components/Layout.tsx'
import Providers from './components/Providers.tsx'
import { basePath } from './lib/api.ts'
import { useI18n } from './lib/i18n.ts'
import { queryClient } from './lib/session.ts'
import Accounts from './pages/Accounts.tsx'
import Login from './pages/Login.tsx'
import Settings from './pages/Settings.tsx'

function NotFound() {
  const { t } = useI18n()

  return <PageError icon={<FileQuestionMark />} title={t('error.notFoundTitle')} description={t('error.notFoundDescription')} />
}

function Failure() {
  const { t } = useI18n()

  return <PageError icon={<CircleAlert />} title={t('error.title')} description={t('error.description')} />
}

// 后台挂在 `<base>` 指明的路径之下，前缀带末尾的斜杠，首页地址与服务端一致
const router = createBrowserRouter(
  [
    {
      errorElement: <Failure />,
      children: [
        { path: 'sign-in', element: <Login /> },
        {
          element: <Layout />,
          children: [
            { index: true, element: <Accounts /> },
            { path: 'settings', element: <Settings /> },
          ],
        },
        { path: '*', element: <NotFound /> },
      ],
    },
  ],
  { basename: `${basePath}/` },
)

export default function App() {
  return (
    <Providers client={queryClient}>
      <RouterProvider router={router} />
    </Providers>
  )
}
