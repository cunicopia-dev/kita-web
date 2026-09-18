# Plugin registration pattern

Conventions for Nuxt plugins in a hybrid-SSR app. None of these carry
business logic — the pattern is what matters.

| Plugin | Mode | Pattern |
|---|---|---|
| `light-mode-default.client.ts` | client | Applies a default theme class to `<html>` before paint (avoids theme flash). |
| `reveal.js` | universal | Registers a `v-reveal` directive for scroll-in animations. |
| `lightweight-charts.client.ts` | client | Registers chart components only on client (SSR-unsafe lib). |
| `dev-auto-auth.client.ts` | client | **Dev only.** Auto-signs-in using `runtimeConfig.public.devAutoAuth`. The `NODE_ENV === 'development'` guard in `nuxt.config` keeps dev credentials out of production prerender output even when the vars exist in the build shell. |

Conventions to keep:

- `.client.ts` suffix for anything touching `window`/DOM — non-negotiable with
  hybrid SSR, since the prerenderer executes plugins during `nuxi generate`.
- Dev conveniences go behind both a filename signal (`dev-*`) and a config
  guard (`runtimeConfig.public.devAutoAuth`); never let them leak into a
  production build by accident.
- SSR-unsafe third-party libs get client-only plugin registration, never
  direct imports in shared code paths.
