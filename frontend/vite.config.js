import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const apiProxyTarget = process.env.API_PROXY_TARGET || 'http://localhost:5050'
const frontendRoot = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'mmc-vercel-config',
      apply: 'build',
      closeBundle() {
        writeFileSync(
          path.join(frontendRoot, 'dist', 'vercel.json'),
          readFileSync(path.join(frontendRoot, 'vercel.json')),
        )
      },
    },
  ],
  server: {
    port: 5180,
    strictPort: true,
    proxy: {
      '/api': {
        target: apiProxyTarget,
        changeOrigin: true,
        ws: true,
      },
    },
  },
  preview: {
    port: 4173,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.js'],
  },
})
