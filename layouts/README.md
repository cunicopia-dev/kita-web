# Layout system pattern

Role separation for Nuxt layouts. The *role separation* is the reusable
part — build the chrome for your own app.

| Layout | Role |
|---|---|
| `default.vue` | Marketing shell: nav + footer, used by public pages. |
| `dashboard.vue` | Authenticated app shell: sidebar, user menu, app chrome. |
| `auth.vue` | Centered card shell for signin/signup flows. |
| `auth-split.vue` | Two-pane variant (marketing visual left, form right). |
| `mobile-auth.vue` | Capacitor variant of auth shell (no web-only chrome). |
| `api-docs.vue` | Docs page shell (renders API reference content). |
| `dashboard-docs.vue` | Hybrid: dashboard chrome + doc typography. |

Pattern to keep:

- One shell per *user context* (anonymous, authenticated, mobile-native),
  not per page. Pages declare `definePageMeta({ layout: 'dashboard' })`;
  the middleware tiers (see `middleware/auth.pattern.js`) align with layout
  choice: public routes → `default`/`auth`, authenticated → `dashboard`.
- Layout variants that only exist for native apps (`mobile-auth.vue`) are
  selected via `APP_ENV` / `runtimeConfig.public.appEnv` at page level — the
  config flag pattern in `nuxt.config.template.ts` exists precisely so
  templates can branch on it.
- Marketing pages never load the app shell's JS (separate layout = separate
  chunk), which keeps the crawler-facing static pages light.
