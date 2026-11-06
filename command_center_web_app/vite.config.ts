import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

const apiGatewayTarget =
  process.env.VITE_API_GATEWAY_TARGET || 'http://localhost:8080'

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
        target: apiGatewayTarget,
        changeOrigin: true,
      },
      '/api/v1/adapter': {
        target: apiGatewayTarget,
        changeOrigin: true,
      },
      '/realms': {
        target: apiGatewayTarget,
        changeOrigin: true,
      },
      '/socket.io': {
        target: apiGatewayTarget,
        ws: true,
        changeOrigin: true,
      },
    },
  },
})
