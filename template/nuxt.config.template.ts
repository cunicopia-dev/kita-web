// nuxt.config.template.ts — kita-web hybrid-SSR single-artifact config (Nuxt 4).
//
// ONE `nuxt generate` produces ONE deployable `dist/` directory that serves
// both the crawler-facing static site AND the authenticated SPA.
//
// The rules that make it work:
//
// 1. `ssr: true` globally, then `routeRules: { '/**': { ssr: false } }`
//    flips the default back to client-rendering. Public/marketing routes
//    (and entity pages) are re-enabled to SSR route-by-route. The server
//    sees every request as a guest: widening SSR to authenticated routes
//    would server-redirect signed-in users.
// 2. Prerender routes come from BUILD-TIME manifest files (JSON committed
//    to the repo, refreshed by a nightly job), not from crawling. Crawling
//    is dangerous: SSR'd pages contain real links, so the prerenderer would
//    try to render the entire authenticated app (crawlLinks: false).
// 3. Env-flagged splits for builds that must NOT ship crawler HTML:
//    - MOBILE_BUILD=1: Capacitor copies the whole public dir into the app
//      bundle. Prerendered entity pages once inflated an IPA 20MB->44MB.
//      Mobile skips entity prerenders entirely (kita-mobile sets this).
//    - SKIP_ENTITY_PRERENDER=1: entity pages are DATA, not code. The nightly
//      batch job (kita-seo-engine track A) owns them; code deploys skip them.
//      Rebuilding them on every deploy once cost ~47min of API calls.
// 4. Marketing/static content that lives IN GIT (docs) ships with every
//    deploy; only the data-driven entity pages are nightly-owned.
//
// TO ADOPT: rename to `nuxt.config.ts` and fill {{APP_NAME}}, {{APP_URL}}
// (bare host, e.g. acme.com) and {{APP_TAGLINE}}. When you add a public
// route, add it to PUBLIC_ROUTES below AND to the guest tier in
// app/middleware/auth.global.ts.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(fileURLToPath(import.meta.url))

// Public pages rendered to real HTML at generate time.
const PUBLIC_ROUTES = ['/', '/pricing', '/about', '/signin', '/signup']
// The subset that belongs in the sitemap (auth pages stay out).
const SITEMAP_ROUTES = ['/', '/pricing', '/about']

// --- Build-time route discovery -------------------------------------------
// Entity pages (the per-record pages that make the site crawlable). The
// manifest is refreshed nightly by your data pipeline. kita-seo-engine's
// track A reads the SAME file for its prerender and record sitemap:
//
//   { "generated": "2026-09-17", "source": "your.entity_table", "ids": ["abc", "def"] }
//
// A missing or broken manifest prerenders no entity pages (with a warning)
// so a data problem never fails a code build.
const ENTITY_MANIFEST = 'scripts/seo/route-manifest.json'
const getEntityRoutes = (): string[] => {
  const manifestPath = join(ROOT, ENTITY_MANIFEST)
  if (!existsSync(manifestPath)) {
    console.warn(`[kita-web] ${ENTITY_MANIFEST} not found; prerendering no entity pages`)
    return []
  }
  try {
    const { ids = [] } = JSON.parse(readFileSync(manifestPath, 'utf-8'))
    return ids.map((id: string) => `/record/${encodeURIComponent(id)}`)
  } catch (error) {
    console.warn(`[kita-web] ${ENTITY_MANIFEST} is unreadable; prerendering no entity pages`, error)
    return []
  }
}

// Content-in-git pages: walked at build time from content/<section>/*.md.
// Keep an allowlist of verified sections; leave unverified ones client-only
// (reachable in-app, invisible to crawlers) until reviewed.
const getContentRoutes = (section: string): string[] => {
  const walk = (dir: string, prefix = ''): string[] => {
    const out: string[] = []
    for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
      if (entry.isDirectory()) out.push(...walk(join(dir, entry.name), `${prefix}${entry.name}/`))
      else if (entry.name.endsWith('.md')) {
        const slug = entry.name.replace(/\.md$/, '')
        out.push(slug === 'index' ? `/${section}/${prefix}`.replace(/\/$/, '') : `/${section}/${prefix}${slug}`)
      }
    }
    return out
  }
  try {
    return walk(`content/${section}`)
  } catch (error) {
    console.warn(`[kita-web] could not read content/${section}:`, error)
    return []
  }
}

// Skip the crawler-only prerenders:
//   MOBILE_BUILD=1          — native app builds ship no prerendered entity HTML
//   SKIP_ENTITY_PRERENDER=1 — code deploys; the nightly data batch owns them
const isMobileBuild = process.env.MOBILE_BUILD === '1'
const skipEntityPrerender = process.env.SKIP_ENTITY_PRERENDER === '1'
const docsRoutes = getContentRoutes('docs')

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },

  modules: [
    '@nuxt/ui',        // components, icons, fonts, color mode, Tailwind 4
    '@nuxt/content',   // content/docs/**, prerendered with every deploy
    '@pinia/nuxt',     // the kita-auth session store lives in app/stores/
    '@nuxtjs/sitemap', // emits sitemap-main.xml (see `sitemap` below)
  ],

  css: ['~/assets/css/main.css'],

  // kita-mobile's live-reload path points the native shell at this port.
  devServer: { port: 7777 },

  // Hybrid rendering: ssr:true lets `nuxt generate` render REAL HTML for
  // public routes; the authenticated app stays SPA via the catch-all below.
  ssr: true,
  routeRules: {
    // Default: everything is client-rendered (the authenticated app).
    '/**': { ssr: false },
    // Public surfaces — real content at generate time. Each page's
    // _payload.json needs the rule too: '/**' matches it, and a payload
    // rendered with ssr:false is written out as SPA-shell HTML, which breaks
    // client-side navigation to the page.
    ...Object.fromEntries(PUBLIC_ROUTES.flatMap(route => [
      [route, { ssr: true }],
      [`${route === '/' ? '' : route}/_payload.json`, { ssr: true }],
    ])),
    // Entity pages — data-driven, guest-tier content rendered server-side.
    '/record/**': { ssr: true },
    // Evergreen reference library — pure content, must be crawlable.
    '/docs/**': { ssr: true },
  },

  nitro: {
    output: { publicDir: 'dist' }, // single artifact: one dir to deploy
    prerender: {
      crawlLinks: false,           // never crawl; routes are explicit
      concurrency: 1,              // keep the backend API comfortable
      failOnError: false,          // one bad entity page must not kill the build
      routes: [
        ...PUBLIC_ROUTES,
        ...docsRoutes,
        ...(isMobileBuild || skipEntityPrerender ? [] : getEntityRoutes()),
      ],
    },
  },

  site: {
    url: 'https://{{APP_URL}}',
    name: '{{APP_NAME}}',
  },

  // kita-seo-engine owns the sitemap INDEX (public/sitemap.xml) and the
  // record/tier1 family sitemaps. This module only emits the family for the
  // static public pages, under the name the index references.
  sitemap: {
    sitemapName: 'sitemap-main.xml',
    excludeAppSources: true,
    urls: [...SITEMAP_ROUTES, ...docsRoutes],
  },

  content: {
    // node:sqlite (Node >= 22.5) — no native better-sqlite3 build needed.
    experimental: { sqliteConnector: 'native' },
  },

  fonts: {
    families: [{ name: 'Outfit', provider: 'google' }],
  },

  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: '{{APP_NAME}}',
      meta: [
        // App-level default so even the SPA shell (200.html) carries a
        // description; pages override with useSeoMeta().
        { name: 'description', content: '{{APP_TAGLINE}}' },
        // No maximum-scale: users must be able to zoom (WCAG 1.4.4).
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      ],
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    },
  },

  // Non-secret identity used by layouts and pages (useAppConfig()).
  appConfig: {
    brand: {
      name: '{{APP_NAME}}',
      tagline: '{{APP_TAGLINE}}',
    },
    ui: {
      colors: { primary: 'indigo', neutral: 'slate' },
    },
  },

  // Runtime configuration — secrets never go in `public`. Every key can be
  // set from the environment at build time (NUXT_PUBLIC_*), which is when a
  // static generate bakes them in.
  runtimeConfig: {
    public: {
      appEnv: process.env.APP_ENV || '',
      // Base URL of your kita-api backend (NUXT_PUBLIC_API_BASE). Empty =
      // entity pages render sample data.
      apiBase: '',
      // Firebase WEB config (public by design). Set NUXT_PUBLIC_FIREBASE_API_KEY,
      // _AUTH_DOMAIN, _PROJECT_ID, _APP_ID. Empty = gated routes send
      // everyone to /signin, which says auth is not configured.
      firebase: { apiKey: '', authDomain: '', projectId: '', appId: '' },
      // Dev-only auto sign-in (app/plugins/dev-auto-auth.client.ts).
      // The NODE_ENV guard keeps dev credentials out of `nuxt generate`
      // output even when present in the build shell's env.
      devAutoAuth: process.env.NODE_ENV === 'development'
        ? { email: process.env.DEV_AUTOAUTH_EMAIL || '', password: process.env.DEV_AUTOAUTH_PASSWORD || '' }
        : { email: '', password: '' },
    },
  },

  vite: {
    // kita-mobile's mobileEnvironment.ts reads this build-time define.
    define: { __APP_ENV__: JSON.stringify(process.env.APP_ENV || '') },
  },
})
