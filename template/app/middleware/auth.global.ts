// Three-tier route gating for apps that mix anonymous read-only browsing
// ("guest mode") with an authenticated app.
//
// The tiers:
//   1. guest      — anyone. Marketing pages, docs, entity pages. Pages show
//                   empty states / CTAs where data requires auth. Never
//                   waits for Firebase, so crawler-facing pages paint fast.
//   2. auth pages — signin/signup. Signed-in, verified users are sent on
//                   to `next` (or /dashboard).
//   3. everything else — requires a signed-in user. VERIFIED_PREFIXES also
//                   require a verified email.
//
// Notes worth keeping:
// - Prefix-match with segment boundaries (`path === p || path.startsWith(p + '/')`)
//   so '/record' never matches '/record-special'. '/' is matched exactly.
// - Trailing slashes are stripped first: S3/CloudFront serve prerendered
//   pages as /pricing/ (directory index).
// - The server renders only guest-tier routes (routeRules ssr:false covers
//   the rest) and sees everyone as a guest, so the middleware is client-only.
// - Keep "what to show a guest" in the page component; middleware only
//   decides allow/redirect.
// - When you add a public route, add it here AND to PUBLIC_ROUTES in
//   nuxt.config.ts.

const GUEST_EXACT = ['/', '/pricing', '/about']
const GUEST_PREFIXES = ['/docs', '/record']
const AUTH_PAGES = ['/signin', '/signup', '/reset-password']
const VERIFIED_PREFIXES = ['/dashboard', '/account', '/settings']

const matchesPrefix = (path: string, prefixes: string[]) =>
  prefixes.some(prefix => path === prefix || path.startsWith(prefix + '/'))

async function currentUser() {
  const { $firebaseAuth } = useNuxtApp()
  if (!$firebaseAuth) return null // auth not configured: everyone is a guest
  const auth = useAuthStore()
  await auth.whenReady()
  return auth.currentUser as { emailVerified?: boolean } | null
}

export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return

  const path = to.path.length > 1 ? to.path.replace(/\/+$/, '') : to.path

  if (GUEST_EXACT.includes(path) || matchesPrefix(path, GUEST_PREFIXES)) return

  const user = await currentUser()

  if (AUTH_PAGES.includes(path)) {
    if (user?.emailVerified) return navigateTo(safeNext(to.query.next))
    return
  }

  if (!user) return navigateTo({ path: '/signin', query: { next: to.fullPath } })

  if (!user.emailVerified && matchesPrefix(path, VERIFIED_PREFIXES)) {
    return navigateTo('/please-verify-email')
  }
})
