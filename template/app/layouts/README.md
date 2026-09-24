# Layouts

One shell per *user context*, not per page. Pages pick a shell with
`definePageMeta({ layout: '...' })`; pages without one get `default`.

| Layout | Tier | Role |
|---|---|---|
| `default.vue` | guest | Marketing shell: header nav, color-mode toggle, sign-in / get-started CTAs, footer. Prerendered, so it holds no auth state. |
| `auth.vue` | auth pages | Centered card for signin / signup / verify-email. |
| `dashboard.vue` | authenticated | App shell: collapsible sidebar, app nav, user menu with sign-out. Client-rendered only, so it may read `useAuthStore()`. |

Rules to keep:

- The layout follows the middleware tier (`app/middleware/auth.global.ts`):
  guest routes use `default`, auth pages use `auth`, authenticated routes
  use `dashboard`.
- Never read auth state in a layout that prerenders. The server renders
  everyone as a guest; a signed-in branch there causes hydration mismatches.
- Every layout renders exactly one `id="main"` landmark. `app.vue` has the
  skip link that targets it.
- Add variants only for a new user context. A Capacitor-only auth shell
  (`mobile-auth.vue`) is the usual one: branch on
  `useRuntimeConfig().public.appEnv` or kita-mobile's `isNative()` at page level.
- Marketing pages never load the app shell's JS (separate layout = separate
  chunk), which keeps the crawler-facing pages light.
