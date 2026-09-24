# Plugins

| Plugin | Mode | Role |
|---|---|---|
| `auth.client.ts` | client | Starts Firebase web auth from `runtimeConfig.public.firebase` and hands it to kita-auth's `useAuthStore().initializeAuth()`. Provides `$firebaseAuth` (`null` when the config is missing, with a console error naming the missing keys). Does not block first paint. |
| `dev-auto-auth.client.ts` | client, dev only | Signs in with `DEV_AUTOAUTH_EMAIL` / `DEV_AUTOAUTH_PASSWORD`. Dead code outside `nuxt dev`; `nuxt.config` also blanks the credentials unless `NODE_ENV=development`. |

Rules to keep:

- `.client.ts` suffix for anything touching `window`, IndexedDB or the DOM.
  The prerenderer runs universal plugins during `nuxt generate`.
- Name plugins (`name: 'kita-auth'`) and order dependents with
  `dependsOn: ['kita-auth']` instead of relying on filename order.
- Dev conveniences need both a filename signal (`dev-*`) and a config guard.
- SSR-unsafe third-party libraries (charts, Capacitor plugins, IAP) get a
  client-only plugin or a dynamic import. Never import them at module scope
  in code that also runs during SSR.
