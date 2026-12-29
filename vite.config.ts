import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig(({ mode }) => ({
  base: loadEnv(mode, process.cwd()).VITE_BASE || '/PlanIT/',
  plugins:[react()],
  test: {include:['tests/**/*.test.{ts,tsx}']},
}))
