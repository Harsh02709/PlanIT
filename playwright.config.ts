// PlanIT by Harsh Khatri (@Harsh02709)
import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

const executablePath =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
  (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const baseURL = 'http://127.0.0.1:4181/PlanIT/'
export default defineConfig({
  testDir: 'tests',
  testMatch: 'demo.spec.ts',
  outputDir: 'test-results/demo',
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 12_000 },
  reporter: 'list',
  use: {
    baseURL,
    launchOptions: { executablePath },
    trace: 'off',
    video: 'off',
    screenshot: 'only-on-failure',
    actionTimeout: 15_000,
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4181 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
  },
})
