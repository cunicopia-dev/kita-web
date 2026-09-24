import { expect, type Page, test } from '@playwright/test'

// The single-artifact contract, checked against the generated dist/:
// public pages ship real HTML, gated pages ship only the SPA shell and
// redirect guests to /signin in the browser.

test('public pages are prerendered HTML, readable without JavaScript', async ({ request }) => {
  for (const path of ['/', '/pricing/', '/about/', '/signin/', '/docs/']) {
    const res = await request.get(path)
    expect(res.status(), path).toBe(200)
    const html = await res.text()
    expect(html, `${path} should contain rendered markup`).toMatch(/<h1[\s>]/)
  }
})

test('the home page renders and hydrates', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Get started' }).first()).toBeVisible()
  await expect(page).toHaveURL(/\/$/)
})

test('public pages hydrate without errors or hydration mismatches', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`))
  page.on('console', m => { if (m.type() === 'error' || /hydration/i.test(m.text())) errors.push(`console: ${m.text()}`) })
  page.on('response', r => { if (r.url().includes('_payload.json') && !r.headers()['content-type']?.includes('json')) errors.push(`payload not JSON: ${r.url()}`) })
  for (const path of ['/', '/pricing/', '/about/', '/signin/', '/signup/', '/docs/', '/record/demo-1/']) {
    await page.goto(path, { waitUntil: 'networkidle' })
  }
  // Client-side navigation loads the prerendered payloads.
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.getByRole('link', { name: 'Pricing' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Pricing' })).toBeVisible()
  expect(errors).toEqual([])
})

test('guest tier: entity pages are open to anonymous visitors', async ({ page }) => {
  await page.goto('/record/demo-1/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page).toHaveURL(/\/record\/demo-1\/?$/)
})

const nextParam = (url: string) => new URL(url).searchParams.get('next')

test('authenticated tier: guests are sent to /signin with next', async ({ page }) => {
  await page.goto('/dashboard')
  await page.waitForURL(/\/signin\?/)
  expect(nextParam(page.url())).toBe('/dashboard')
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible()
})

test('authenticated tier: deep links keep their path and query in next', async ({ page }) => {
  await page.goto('/account?tab=billing')
  await page.waitForURL(/\/signin\?/)
  expect(nextParam(page.url())).toBe('/account?tab=billing')
})

// Signed-in paths, with the real Firebase SDK and kita-auth store: seed a
// persisted session in IndexedDB and answer Firebase's accounts:lookup and
// the backend's /auth/sync. Nothing leaves the browser.
async function signInAs(page: Page, user: { email: string, emailVerified: boolean }) {
  await page.route('**/identitytoolkit.googleapis.com/**', route => route.fulfill({
    json: { users: [{ localId: 'e2e-user', email: user.email, emailVerified: user.emailVerified, providerUserInfo: [] }] },
  }))
  await page.route('**/auth/sync', route => route.fulfill({ json: { user: { id: 'e2e-user', tier: 'free' } } }))
  // The Firebase web config is baked into the SPA shell at generate time.
  const shell = await (await page.request.get('/200.html')).text()
  const apiKey = shell.match(/firebase:\{apiKey:"([^"]+)"/)?.[1]
  expect(apiKey, 'Firebase web config must be set for the signed-in e2e').toBeTruthy()
  // Seed from a same-origin page that runs no app code, so Firebase cannot
  // race the write.
  await page.goto('/robots.txt')
  await page.evaluate(async ({ apiKey, user }) => {
    const now = Date.now()
    const value = {
      uid: 'e2e-user', email: user.email, emailVerified: user.emailVerified, isAnonymous: false,
      providerData: [], apiKey, appName: '[DEFAULT]', createdAt: String(now), lastLoginAt: String(now),
      stsTokenManager: { refreshToken: 'e2e-refresh', accessToken: 'e2e-access', expirationTime: now + 3_600_000 },
    }
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('firebaseLocalStorageDb', 1)
      open.onupgradeneeded = () => open.result.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' })
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const tx = open.result.transaction('firebaseLocalStorage', 'readwrite')
        tx.objectStore('firebaseLocalStorage').put({ fbase_key: `firebase:authUser:${apiKey}:[DEFAULT]`, value })
        tx.oncomplete = () => { open.result.close(); resolve() }
        tx.onerror = () => reject(tx.error)
      }
    })
  }, { apiKey, user })
}

test('authenticated tier: a verified user reaches the app shell', async ({ page }) => {
  await signInAs(page, { email: 'verified@e2e.invalid', emailVerified: true })
  await page.goto('/dashboard')
  await expect(page.getByText('Signed in as verified@e2e.invalid')).toBeVisible()
  await expect(page).toHaveURL(/\/dashboard$/)
})

test('auth pages: a verified user is sent on to next', async ({ page }) => {
  await signInAs(page, { email: 'verified@e2e.invalid', emailVerified: true })
  await page.goto('/signin?next=/account')
  await page.waitForURL(/\/account$/)
})

test('auth pages: next never leaves the origin', async ({ page }) => {
  await signInAs(page, { email: 'verified@e2e.invalid', emailVerified: true })
  await page.goto('/signin?next=//evil.example')
  await page.waitForURL(/\/dashboard$/)
})

test('authenticated tier: an unverified user is sent to verify their email', async ({ page }) => {
  await signInAs(page, { email: 'unverified@e2e.invalid', emailVerified: false })
  await page.goto('/dashboard')
  await page.waitForURL(/\/please-verify-email$/)
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
})
