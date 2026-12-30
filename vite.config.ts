// PlanIT by Harsh Khatri (@Harsh02709)
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig(({ mode }) => ({
  base: loadEnv(mode, process.cwd()).VITE_BASE || '/PlanIT/',
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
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
