import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api/v1/dispatch': {
        target: process.env.VITE_COMMAND_CENTER_TARGET || 'http://localhost:8084',
        changeOrigin: true,
      },
      '/api/v1/adapter': {
        target: process.env.VITE_ADAPTER_TARGET || 'http://localhost:8083',
        changeOrigin: true,
      },
      '/realms': {
        target: process.env.VITE_KEYCLOAK_URL || 'http://localhost:8081',
        changeOrigin: true,
      },
      '/socket.io': {
        target: process.env.VITE_SOCKET_IO_TARGET || 'http://localhost:8084',
        ws: true,
        changeOrigin: true,
      },
    },
  },
})
