// PlanIT by Harsh Khatri (@Harsh02709)
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig(({ mode }) => ({
  base: loadEnv(mode, process.cwd()).VITE_BASE || '/PlanIT/',
  plugins: [react()],
  esbuild: { legalComments: 'eof' },
  build: {
    rollupOptions: {
      output: {
        // Keep the project credit on application chunks, including minified releases.
        banner: (chunk) =>
          chunk.moduleIds.some((id) => id.includes('/src/') && !id.includes('/node_modules/'))
            ? '/*! PlanIT by Harsh Khatri (@Harsh02709) | Copyright © 2026 Harsh Khatri. All rights reserved. */'
            : '',
        manualChunks(id: string) {
          if (id.includes('/node_modules/@firebase/firestore/')) return 'firestore'
          if (id.includes('/node_modules/@firebase/auth/')) return 'auth'
          if (id.includes('/node_modules/@firebase/')) return 'firebase'
        },
      },
    },
  },

  test: { include: ['tests/**/*.test.{ts,tsx}'] },
}))
