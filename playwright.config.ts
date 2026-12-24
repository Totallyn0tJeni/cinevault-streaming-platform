import { defineConfig, devices } from '@playwright/test'
import { BACKEND_PORT, localEnv } from './tests/backend/env.ts'

const PORT = 4174
// A separate folder, so a test build can never be mistaken for the real one in dist.
const OUT_DIR = 'node_modules/.e2e-dist'

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 4,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', testIgnore: /mobile/, use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', testMatch: /mobile/, use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command: 'node tests/backend/server.ts',
      url: `http://127.0.0.1:${BACKEND_PORT}/health`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `vite build --outDir ${OUT_DIR} --logLevel warn && vite preview --outDir ${OUT_DIR} --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      env: localEnv,
      reuseExistingServer: false,
    },
  ],
})
