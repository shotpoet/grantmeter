import path from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'

// 资源地址用相对路径，由入口页的 <base> 决定前缀，后台可以挂在任意 URL 路径下
export default defineConfig({
  base: './',
  plugins: [
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
    }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    // 本机开发时接口转发到 grantmeter serve 的后台端口
    proxy: {
      '/api': 'http://127.0.0.1:2921',
    },
  },
})
