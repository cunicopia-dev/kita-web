// middleware/auth.pattern.js
// Three-tier route middleware for Nuxt apps that mix anonymous read-only
// browsing ("guest mode") with an authenticated app.
//
// The tiers:
//   1. publicRoutes        — no auth needed, redirect signed-in users away
//                            (signin/signup pages)
//   2. guestAllowedRoutes  — anonymous browsing OK; pages show empty states /
//                            CTAs when data requires auth (prefix-matched)
//   3. everything else     — requires auth; unverified users get extra
//                            restrictions on a second list
//
// Notes worth keeping:
// - Prefix-match guest routes with segment boundaries:
//   `to.path === route || to.path.startsWith(route + '/')` so that
//   '/record' does not accidentally match '/record-special'.
// - Never widen SSR to authenticated routes (see nuxt.config.template.ts).
// - Keep the per-page "what to show a guest" logic in the page component,
//   not in middleware — middleware only decides allow/redirect.

export default defineNuxtRouteMiddleware(async (to) => {
  const user = await getCurrentUser() // your composable; null when anonymous
  const authStore = useAuthStore()

  // Routes accessible to non-signed-in users (public pages)
  const publicRoutes = ['/signin', '/signup', '/reset-password', '/verify-email', '/legal-agreement']

  // Guest-mode routes: anonymous read-only browsing. Pages render signup
  // prompts / upgrade walls for data that requires auth.
  const guestAllowedRoutes = [
    '/discover',
    '/record',     // entity pages — /record/:id
    '/pricing',
    '/docs',
  ]
  const isGuestAllowedRoute = guestAllowedRoutes.some(route =>
    to.path === route || to.path.startsWith(route + '/')
  )

  // Routes that must NOT be visible to signed-in users
  const restrictedAuthRoutes = ['/signin', '/signup']

  // Extra gate for unverified users (email verification required)
  const restrictedPagesForUnverified = ['/dashboard', '/account', '/settings']

  if (publicRoutes.includes(to.path)) {
    if (user && user.emailVerified) return navigateTo('/dashboard')
    return
  }

  if (isGuestAllowedRoute && !user) return // guest browsing allowed

  if (!user) return navigateTo(`/signin?next=${encodeURIComponent(to.fullPath)}`)

  if (restrictedAuthRoutes.includes(to.path)) return navigateTo('/dashboard')

  if (!user.emailVerified && restrictedPagesForUnverified.some(r =>
    to.path === r || to.path.startsWith(r + '/')
  )) {
    return navigateTo('/please-verify-email')
  }
})
