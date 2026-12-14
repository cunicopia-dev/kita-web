# kita-web

The web tier of **kita** (Keith's Information Technology Architecture), a
micro-SaaS framework. A Nuxt 4 + Nuxt UI 4 + Tailwind 4 single-artifact
template: **one `nuxt generate` produces one `dist/` directory** that serves
the crawler-facing static site *and* the authenticated SPA. There is no
version skew between UI and server, and there is one artifact to deploy.

Routes are gated in three tiers (guest, auth pages, authenticated). The
template is the assumed frontend for **kita-mobile**, the prerender target of
**kita-seo-engine** track A, and the web half of **kita-auth**.

## What's inside

```
kita-web/
├── template/                      ← copy this into your product's web app
│   ├── nuxt.config.template.ts    hybrid-SSR config ({{APP_NAME}} {{APP_URL}} {{APP_TAGLINE}})
│   ├── package.template.json      deps + scripts ({{app-name}})
│   ├── content.config.ts          content/docs/** collection
│   ├── app/
│   │   ├── app.vue                UApp + skip link
│   │   ├── layouts/               default (marketing), auth (card), dashboard (app shell)
│   │   ├── middleware/auth.global.ts   the three-tier gate
│   │   ├── plugins/               auth.client.ts (Firebase → kita-auth store), dev-auto-auth.client.ts
│   │   ├── pages/                 starter pages for every tier (replace the copy)
│   │   └── utils/                 safeNext(), missingFirebaseKeys()
│   ├── content/docs/              in-git docs, prerendered every deploy
│   ├── public/                    favicon, robots.template.txt, sitemap.template.xml (the sitemap index)
│   ├── scripts/seo/route-manifest.json   entity ids (shared with kita-seo-engine)
│   ├── scripts/shell/             deploy-web-app.sh, deploy-seo-pages.sh, lib.sh
│   ├── scripts/serve-dist.mjs     serves dist/ the way S3 + CloudFront must
│   ├── e2e/ + playwright.config.ts   tier and hydration checks against dist/
│   └── .env.example
└── scripts/verify-adoption.sh     proves the template adopts, builds and gates
```

Adopting the template gives you a working app. Your own work starts after
that: the page copy, your routes and your backend.

## Adopt it

You need Node 22.5 or later. Adopt into your product's web directory
(`my-app/web` below), not into the module checkout. The **kita-auth** session
store is required: the middleware, plugin and auth pages call
`useAuthStore()`.

```bash
# From the product root, with kita-web and kita-auth checked out beside it
# (./scaffold.sh my-app kita-web kita-auth ... does that).
mkdir web && cp -R kita-web/template/. web/ && cd web

# 1. Rename templates: x.template.ext -> x.ext
find . -name '*.template.*' | while read -r f; do mv "$f" "${f/.template/}"; done

# 2. The session store from kita-auth
mkdir -p app/stores && cp ../kita-auth/frontend/auth-store.pattern.ts app/stores/auth.ts

# 3. Fill the placeholders (APP_URL is the bare host)
grep -rlE '\{\{[A-Za-z_-]+\}\}' . | xargs sed -i \
  -e 's|{{APP_NAME}}|Acme Ledger|g' -e 's|{{APP_URL}}|acme.com|g' \
  -e 's|{{APP_TAGLINE}}|Bookkeeping that closes itself.|g' -e 's|{{app-name}}|acme-ledger|g'
grep -rnE '\{\{[A-Za-z_-]+\}\}' . || echo "all placeholders filled"

# 4. Configure, install, run
cp .env.example .env     # Firebase web config, API base
npm install
npm run dev              # http://localhost:7777
npm run generate         # dist/ is the artifact
```

`scripts/verify-adoption.sh` runs these exact steps with sample values.

Then make it yours:

1. Replace the copy in `app/pages/`. Keep one `<h1>` per page and
   `useSeoMeta()` on every public page.
2. New public route: add it to `PUBLIC_ROUTES` in `nuxt.config.ts` (and
   `SITEMAP_ROUTES` if it belongs in the sitemap) **and** to `GUEST_EXACT` or
   `GUEST_PREFIXES` in `app/middleware/auth.global.ts`. New app route: add
   the page with `definePageMeta({ layout: 'dashboard' })`. It is gated by
   default.
3. Entity pages: `app/pages/record/[id].vue` fetches
   `${NUXT_PUBLIC_API_BASE}/records/:id` (sample data when unset). Your
   nightly data job rewrites `scripts/seo/route-manifest.json`.
4. With kita-seo-engine, replace `public/sitemap.xml` with its sitemap index.
   That index already references the `sitemap-main.xml` this template builds.

## Route tiers

| Tier | Routes (starter) | Rendering | Rule |
|---|---|---|---|
| guest | `/`, `/pricing`, `/about`, `/docs/**`, `/record/**` | prerendered HTML | Anyone. Never waits for Firebase. Pages show CTAs where data needs auth. |
| auth pages | `/signin`, `/signup`, `/reset-password` | prerendered HTML | Signed-in, verified users go on to `?next=` (same-origin paths only) or `/dashboard`. |
| authenticated | everything else | SPA (`200.html`) | Guests go to `/signin?next=<path>`. `/dashboard`, `/account`, `/settings` also need a verified email, otherwise the user goes to `/please-verify-email`. |

The middleware runs on the client only. The server renders only the guest
and auth tiers, and it sees every visitor as a guest.

Missing Firebase config does not fail the build. The auth plugin logs the
missing keys, gated routes redirect to `/signin`, and the sign-in page says
auth is not configured.

## The single-artifact rules

These rules are load-bearing. The config comments explain why.

1. `ssr: true` globally, then `routeRules: { '/**': { ssr: false } }` flips
   the default back to client rendering. Public routes are re-enabled one by
   one, **together with their `_payload.json`**. `'/**'` also matches
   `/pricing/_payload.json`, and a payload rendered with `ssr:false` is
   written out as SPA-shell HTML, which breaks client-side navigation.
2. Prerender routes come from build-time manifest files, never from crawling
   (`crawlLinks: false`). SSR'd pages contain real links into the
   authenticated app.
3. `MOBILE_BUILD=1` skips entity prerenders. Capacitor bundles the whole
   public dir (an IPA once grew from 20MB to 44MB).
4. `SKIP_ENTITY_PRERENDER=1` is set by code deploys. Entity pages are data,
   and the nightly batch owns them.
5. Never read auth state in anything that prerenders. Decide what to render
   from runtime config (`missingFirebaseKeys()`), not from `$firebaseAuth`,
   or hydration mismatches.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Dev server on :7777 (kita-mobile's live-reload target) |
| `npm run generate` | The artifact: prerendered public pages + SPA shell → `dist/` |
| `npm run generate:mobile` | `MOBILE_BUILD=1 nuxt generate` |
| `npm run build` | `nuxt build` (SSR server build, if you need one) |
| `npm run preview` | Serve `dist/` like the production host (`scripts/serve-dist.mjs`, :4173) |
| `npm run test:e2e` | Playwright against `dist/`: prerendered HTML, hydration, all three tiers, signed-in paths |
| `npm run deploy:dev` / `deploy:prod` | Code deploy to S3 + CloudFront (below) |
| `npm run seo:deploy` | Manual entity-page deploy (below) |

Pass flags through npm: `npm run deploy:dev -- --dry-run`.

## Deploy

`scripts/shell/deploy-web-app.sh <dev|prod> [--dry-run] [--skip-build] [--backup] [--yes]`

This is kita-infra's `static-site-deploy.sh` pattern, made env-driven and
dry-runnable. It runs `SKIP_ENTITY_PRERENDER=1 nuxt generate`, then a quality
gate, then an additive S3 sync (never `--delete`; `/_nuxt` is immutable, HTML
is `must-revalidate`). Sitemaps are uploaded one by one and `record/` is left
alone. It then uploads the source snapshot and invalidates CloudFront.

| Variable | Needed | Purpose |
|---|---|---|
| `DEPLOY_BUCKET` | always | S3 bucket that serves the site |
| `CLOUDFRONT_DISTRIBUTION_ID` | always | e.g. `E1234567890ABC` (format-checked) |
| `DEPLOY_BACKUP_BUCKET` | `--backup` | backup sync target |
| `SRC_BUCKET`, `SRC_KEY` | optional | source snapshot (`web-src/latest.tar.gz`) that kita-seo-engine's nightly job rebuilds from |
| `SITE_URL` | `seo:deploy` | origin for `record-sitemap.xml` |
| `KITA_SEO_ENGINE_DIR` | optional | where `track-a/build-record-sitemap.mjs` lives (default `../kita-seo-engine`) |

Set the variables in the environment or in `.env.deploy.<env>` (gitignored).
The environment wins over the file.

- `--dry-run` runs the real build and gate, prints every `aws` command, and
  publishes nothing. It needs no AWS credentials.
- Missing or template values (`YOURAPP`, `PLACEHOLDER`, `{{…}}`) exit **2**
  and list every missing setting. A failed gate exits **3**. Nothing is
  published in either case.
- `prod` asks you to type `prod` unless you pass `--yes`. Keep that human
  gate for anything a person runs by hand.

`scripts/shell/deploy-seo-pages.sh <dev|prod> [--dry-run] [--skip-build] [--yes]`
is the manual version of kita-seo-engine's nightly job, for use after you
change the route manifest. It builds with entity pages and rebuilds
`record-sitemap.xml` with kita-seo-engine's script. It refuses to publish if
fewer than `ENTITY_MIN_RATIO` (default 0.9) of the manifest ids got a page.
It then syncs `record/` + `/_nuxt` additively and invalidates `/record/*`.

**Host requirements** (S3 + CloudFront). `scripts/serve-dist.mjs` models
them:

- `/path` and `/path/` must serve `path/index.html`. Use the S3 website
  endpoint as origin, or a CloudFront Function that appends `index.html` on a
  REST origin. If you skip this, crawlers get the SPA shell instead of the
  prerendered page.
- 403/404 must map to `/200.html` with status 200. This is the SPA fallback
  for authenticated routes.

## Environment

| Variable | Default | Purpose |
|---|---|---|
| `APP_ENV` | `""` | `dev`/`prod`. Exposed as `runtimeConfig.public.appEnv` and as the `__APP_ENV__` build define (kita-mobile reads it). |
| `NUXT_PUBLIC_API_BASE` | `""` | kita-api base URL for entity pages |
| `NUXT_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_APP_ID` | `""` | Firebase **web** config (public by design). Baked in at generate time. |
| `MOBILE_BUILD` | unset | `=1`: skip entity prerenders |
| `SKIP_ENTITY_PRERENDER` | unset | `=1`: skip entity prerenders (code deploys) |
| `DEV_AUTOAUTH_EMAIL` / `_PASSWORD` | `""` | Dev-only auto sign-in. Blanked unless `NODE_ENV=development`. |

Secrets never go in `runtimeConfig.public`.

## Proving it

```bash
scripts/verify-adoption.sh [workdir]    # default: a new temp dir
```

The script adopts the template into a scratch app with sample values. It
takes kita-auth's store from `KITA_AUTH_DIR`, `../kita-auth`, or a shallow
clone. Then it installs and runs `nuxt build` and `nuxt generate`, and
asserts:

- every public page is prerendered with real content;
- gated routes are not prerendered, and `200.html` is a bare shell;
- the sitemaps and `robots.txt` agree;
- no placeholders or dev credentials reach `dist/`;
- the e2e suite passes, including signed-in paths with the real Firebase SDK
  and kita-auth store (session seeded in IndexedDB, Google's endpoint
  mocked);
- the deploy scripts refuse without config and dry-run with it;
- the mobile build ships no entity pages and bakes `__APP_ENV__`.

It takes about 3 minutes. It never touches AWS.

## Sibling kita modules

- **kita-auth** (required for gating): `frontend/auth-store.pattern.ts` →
  `app/stores/auth.ts`, used as-is. Implement `POST /auth/sync` on your
  backend.
- **kita-mobile**: set its `KITA_WEB_DIR` to your adopted app (for example
  `../web`), not to the kita-web module checkout. Its
  `src/composables`, `src/services` and `src/utils` templates go under
  `app/` (Nuxt 4 source dir). It runs `MOBILE_BUILD=1 nuxi generate` there,
  and the dev server is on :7777.
- **kita-seo-engine**: track A reads the same
  `scripts/seo/route-manifest.json`, expects `dist/record/<id>/index.html` +
  `dist/200.html`, and rebuilds from the snapshot that `deploy-web-app.sh`
  uploads when `SRC_BUCKET` is set.
- **kita-infra**: `deploy/static-site-deploy.sh` is the origin of the deploy
  rules. kita-web ships its own env-driven version because that script has
  hardcoded buckets, interactive prompts and no dry run.
- **kita-api**: the API contract that `NUXT_PUBLIC_API_BASE` points at.

## Conventions

- One layout per *user context*, not per page (`app/layouts/README.md`).
- `.client.ts` for anything touching `window`/DOM (`app/plugins/README.md`).
- Dev conveniences go behind a filename signal (`dev-*`) and a config guard.
- SSR-unsafe libraries get client-only registration or dynamic imports.

## License

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
If you build on kita-web, keep the NOTICE with your copy.

kita-web is part of [kita](https://github.com/cunicopia-dev/kita), a kit of small parts for building micro-SaaS.
