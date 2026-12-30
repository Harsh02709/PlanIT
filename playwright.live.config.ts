// PlanIT by Harsh Khatri (@Harsh02709)
import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

const origin = 'http://127.0.0.1:5190'
const baseURL = origin + '/PlanIT/'
const executablePath =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
  (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)

export default defineConfig({
  testDir: './tests',
  testMatch: ['live.spec.ts', 'operator.spec.ts', 'email.spec.ts'],
  workers: 1,
  outputDir: 'test-results/live',
  timeout: 180_000,
  expect: { timeout: 20_000 },
  reporter: 'list',
  use: {
    launchOptions: { executablePath },
    baseURL,
    actionTimeout: 25_000,
    serviceWorkers: 'block',
    // Keep invitation tokens and emulator credentials out of trace artifacts.
    trace: 'off',
    video: 'off',
    screenshot: 'off',
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5190 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
    env: { VITE_USE_EMULATORS: 'true', VITE_BASE: '/PlanIT/' },
  },
})
