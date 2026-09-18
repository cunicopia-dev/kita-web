import { test, expect } from '@playwright/test'

// Smoke: the prerendered home page loads with real HTML.
// Run against a preview server: add a `webServer` block to your
// playwright config (command: `npm run preview`, port 4173).
test('home page loads', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle(/./)
})
