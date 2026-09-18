# kita-web

The web tier of **kita** (Keith's Information Technology Architecture) — a
micro-SaaS framework. A Nuxt 3 single-artifact skeleton: **one `nuxi generate`
build produces one `dist/` directory** that serves the crawler-facing static
site *and* the authenticated SPA. No version skew between UI and server, one
honest artifact to deploy.

## What's inside

| File | Purpose |
|---|---|
| `nuxt.config.template.ts` | Copy to `nuxt.config.ts`, rename `{{APP_NAME}}` / `{{APP_URL}}` / `{{APP_TAGLINE}}`. Hybrid SSR config: `ssr:true` + `routeRules` catch-all `ssr:false`, manifest-driven prerender, `MOBILE_BUILD` / `SKIP_ENTITY_PRERENDER` env splits. |
| `package.json.template.json` | Copy to `package.json`, rename `{{app-name}}`. Dev / generate / deploy / mobile / test scripts. Prune deps you don't need (see below). |
| `middleware/auth.pattern.js` | Copy to `src/middleware/auth.ts` (or `.js`). Three-tier route gating: public / guest-allowed / authenticated + email-verification gate. |
| `plugins/README.md` | Client-only plugin conventions + the dev-auto-auth pattern. |
| `layouts/README.md` | Layout role separation (default / dashboard / auth / mobile-auth / docs). |
| `scripts/seo/entity-routes.json` | Sample entity-route manifest. Your nightly data job replaces this with real ids. |
| `scripts/shell/deploy-web-app.sh` | **Stub.** Replace with your host's deploy steps (S3/CloudFront, Netlify, Vercel…). |
| `scripts/shell/deploy-seo-pages.sh` | **Stub.** Replace with your SEO-page deploy steps. |
| `scripts/android-env.sh`, `scripts/ios-env.sh` | **Stubs.** Capacitor env setup for native builds. |
| `e2e/smoke.spec.ts` | Minimal Playwright smoke test. Add a `webServer` block to your playwright config to run it against `nuxt preview`. |
| `.env.example` | Every env var this skeleton reads, with shapes. |

## Quick start

```bash
# 1. Scaffold (or drop these files into an existing Nuxt app)
npm create nuxt@latest my-app && cd my-app

# 2. Install the skeleton (from this repo)
cp /path/to/kita-web/nuxt.config.template.ts ./nuxt.config.ts
cp /path/to/kita-web/package.json.template.json ./package.json
cp /path/to/kita-web/middleware/auth.pattern.js ./middleware/auth.ts
cp -r /path/to/kita-web/scripts ./scripts

# 3. Rename the placeholders
#    {{app-name}} in package.json
#    {{APP_NAME}} / {{APP_URL}} / {{APP_TAGLINE}} in nuxt.config.ts

# 4. Install and run
npm install
npm run dev        # → http://localhost:7777
```

Then build your pages:

1. Create `pages/index.vue`, `pages/signin.vue`, `pages/signup.vue`, and any
   public routes. Add their paths to `routeRules` (`ssr:true`) and the
   `prerender.routes` list in `nuxt.config.ts`.
2. Entity pages (the per-record pages that make the site crawlable):
   create `pages/record/[id].vue` rendering guest-tier content from your API,
   and point your nightly data job at `scripts/seo/entity-routes.json`
   (`{ "ids": [...] }`). The batch job refreshes the manifest and rebuilds
   *data*, independent of code deploys.
3. `npx nuxi generate` → `dist/` is the artifact. Serve it from any static
   host. Authenticated pages hydrate as SPA from the shell.

## The single-artifact rules

These are load-bearing — the config comments explain the why:

1. `ssr: true` globally, then `routeRules: { '/**': { ssr: false } }` flips
   the default back to client-rendering. Public routes are re-enabled to SSR
   route-by-route. Never widen SSR to authenticated routes — the server sees
   every request as a guest.
2. Prerender routes come from **build-time manifest files**, not from
   crawling (`crawlLinks: false`). Crawling is dangerous: SSR'd pages contain
   real links, so the prerenderer would try to render the entire
   authenticated app.
3. `MOBILE_BUILD=1` — Capacitor copies the whole public dir into the app
   bundle, so mobile builds skip entity prerenders entirely (they once
   inflated an IPA 20MB → 44MB).
4. `SKIP_ENTITY_PRERENDER=1` — entity pages are DATA, not code. The nightly
   batch job owns them; code deploys skip them (rebuilding once cost ~47min
   of API calls for identical output).

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Dev server on :7777 |
| `npm run generate` | The artifact: prerendered static + SPA shell → `dist/` |
| `npm run build` | `nuxt build` (SSR server build, if you need one) |
| `npm run preview` | Serve the generated `dist/` locally |
| `npm run deploy:dev` / `deploy:prod` | Deploy scripts (**stubs** — wire to your host) |
| `npm run build:mobile` / `build:ios:prod` / `build:android:prod` | Capacitor native builds (`MOBILE_BUILD=1`) |
| `npm run seo:deploy` | SEO-page deploy (**stub**) |
| `npm test` / `test:watch` | vitest |
| `npm run test:e2e` | Playwright smoke test |

## Environment

| Variable | Default | Purpose |
|---|---|---|
| `APP_ENV` | `""` | Environment label (`dev`/`staging`/`prod`). Exposed as `runtimeConfig.public.appEnv` for page-level branching. |
| `MOBILE_BUILD` | unset | `=1`: skip entity prerenders (Capacitor bundles the public dir). |
| `SKIP_ENTITY_PRERENDER` | unset | `=1`: code deploys skip data-page rebuilds. |
| `NODE_ENV` | — | `development` enables the dev-auto-auth config guard. |
| `DEV_AUTOAUTH_EMAIL` / `DEV_AUTOAUTH_PASSWORD` | `""` | Dev-only auto sign-in. The `NODE_ENV` guard keeps these out of `nuxi generate` output even when present in the build shell. |

See `.env.example`. Secrets never go in `runtimeConfig.public` — see the
**kita-auth** repo for the session/auth pattern.

## Sibling kita repos

- **kita-api** — API design patterns (route families, envelopes, pagination, auth).
- **kita-auth** — Firebase OAuth → session flow, API Gateway authorizer.
- **kita-seo-engine** — programmatic SEO: the nightly entity-rebuild machine.
- **kita-infra** — VPC, deploy scripts, backup patterns.

## Conventions

- One shell per *user context* (anonymous / authenticated / mobile-native),
  not per page. Pages declare `definePageMeta({ layout: 'dashboard' })`.
- `.client.ts` suffix for anything touching `window`/DOM — non-negotiable
  with hybrid SSR, since the prerenderer executes plugins during generate.
- Dev conveniences go behind both a filename signal (`dev-*`) and a config
  guard; never let them leak into a production build.
- SSR-unsafe third-party libs get client-only plugin registration, never
  direct imports in shared code paths.
