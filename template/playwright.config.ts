import { defineConfig, devices } from '@playwright/test'

// Runs e2e/ against the generated dist/, served the way S3 + CloudFront
// serve it (scripts/serve-dist.mjs). Run `npm run generate` first.
const port = Number(process.env.E2E_PORT || 4173)

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${port}`, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `PORT=${port} node scripts/serve-dist.mjs dist`,
    url: `http://127.0.0.1:${port}/200.html`,
    reuseExistingServer: false,
  },
})
