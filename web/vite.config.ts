import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// 资源地址用相对路径，由入口页的 `<base>` 决定前缀，后台可以挂在任意 URL 路径下
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    // 页面很少，一次加载全部代码，不拆分
    chunkSizeWarningLimit: 4096,
  },
  server: {
    // 本机开发时接口转发到 `grantmeter serve` 的后台端口
    proxy: {
      '/api': 'http://127.0.0.1:2921',
    },
  },
})
