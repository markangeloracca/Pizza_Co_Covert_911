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
    port: 5174,
    proxy: {
      // Responder APIs (incl. the live dispatch stream) go through api-gateway, which checks the Keycloak token
      '/api': {
        target: process.env.VITE_API_GATEWAY_TARGET || 'http://localhost:8080',
        changeOrigin: true,
      },
      '/realms': {
        target: process.env.VITE_KEYCLOAK_TARGET || 'http://localhost:8081',
        changeOrigin: true,
      },
    },
  },
})
