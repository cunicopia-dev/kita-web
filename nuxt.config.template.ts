// nuxt.config.template.ts
// Hybrid-SSR single-artifact Nuxt template.
// Proven in a production Nuxt 3 app (2026). The key idea:
// ONE Nitro build (`nuxi generate`) produces a single deployable `dist/`
// directory that serves both the crawler-facing static site AND the SPA app.
//
// The rules that make it work:
//
// 1. `ssr: true` globally, then `routeRules: { '/**': { ssr: false } }`
//    flips the default back to client-rendering. Public/marketing routes
//    (and any entity pages) are re-enabled to SSR route-by-route. This
//    matters because the server sees every request as a guest: widening
//    SSR to authenticated routes would server-redirect signed-in users.
// 2. Prerender routes come from BUILD-TIME manifest files (JSON committed
//    to the repo, refreshed by a nightly job), not from crawling. Crawling
//    is dangerous: SSR'd pages now contain real links, so the prerenderer
//    would try to render the entire authenticated app (crawlLinks: false).
// 3. Env-flagged splits for builds that must NOT ship crawler HTML:
//    - MOBILE_BUILD=1: Capacitor copies the whole public dir into the app
//      bundle. Prerendered entity pages once inflated an IPA 20MB->44MB.
//      Mobile skips entity prerenders entirely.
//    - SKIP_ENTITY_PRERENDER=1: entity pages are DATA, not code. They change
//      when the data changes, not when code deploys. Rebuilding them on
//      every deploy once cost ~47min of API calls for identical output, so
//      the nightly batch job owns them and deploys skip them.
// 4. Marketing/static content that lives IN GIT (blog, docs) ships with
//    every deploy; only the data-driven entity pages are nightly-owned.
//
// TO ADOPT: copy this file to `nuxt.config.ts`, rename {{APP_NAME}}/{{APP_URL}},
// add your public routes to routeRules + prerender.routes, and drop your
// entity manifest at the JSON path referenced by getEntityRoutes().

import { readdirSync, readFileSync, existsSync } from 'fs'
import { join } from 'path'

// --- Build-time route discovery -------------------------------------------
// Entity pages (the per-record pages that make the site crawlable).
// The manifest is a JSON file refreshed nightly by your data pipeline:
//
//   { "generated": "2026-09-17", "source": "your.entity_table", "ids": ["abc", "def"] }
//
// If the manifest is missing the build falls back to a small pilot list so
// deploys never hard-fail on a data problem.
const getEntityRoutes = () => {
  try {
    const manifestPath = join(process.cwd(), 'scripts/seo/entity-routes.json')
    if (!existsSync(manifestPath)) {
      console.warn('Entity route manifest not found — using pilot list')
      throw new Error('no manifest')
    }
    const { ids } = JSON.parse(readFileSync(manifestPath, 'utf-8'))
    return ids.map((id: string) => `/record/${id}`)
  } catch (error) {
    return ['demo-1', 'demo-2', 'demo-3'].map(id => `/record/${id}`)
  }
}

// Skip the crawler-only prerenders:
//   MOBILE_BUILD=1         — set by native app builds; ships no prerendered HTML
//   SKIP_ENTITY_PRERENDER=1 — set by code deploys; the nightly data batch owns them
const isMobileBuild = process.env.MOBILE_BUILD === '1'
const skipEntityPrerender = process.env.SKIP_ENTITY_PRERENDER === '1'

// Content-in-git pages: walked at build time from content/<section>/*.md.
// Keep an allowlist of verified sections; leave unverified ones client-only
// (reachable in-app, invisible to crawlers) until reviewed.
const getContentRoutes = (section: string, excludePrefixes: string[] = []) => {
  try {
    const walk = (dir: string, prefix = ''): string[] => {
      const out: string[] = []
      for (const entry of readdirSync(join(process.cwd(), dir), { withFileTypes: true })) {
        if (entry.isDirectory()) out.push(...walk(join(dir, entry.name), `${prefix}${entry.name}/`))
        else if (entry.name.endsWith('.md')) {
          const slug = entry.name.replace(/\.md$/, '')
          const route = slug === 'index' ? `/${section}/${prefix}`.replace(/\/$/, '') : `/${section}/${prefix}${slug}`
          if (excludePrefixes.some(x => route.startsWith(x))) continue
          out.push(route)
        }
      }
      return out
    }
    return walk(`content/${section}`)
  } catch (error) {
    console.warn(`Could not read content/${section}:`, error)
    return []
  }
}

export default defineNuxtConfig({
  imports: { autoImport: true },
  srcDir: 'src/',

  devServer: { port: 7777 },

  // Hybrid rendering: ssr:true lets `nuxi generate` render REAL HTML for
  // public routes; the authenticated app stays SPA via the catch-all below.
  ssr: true,
  routeRules: {
    // Default: everything is client-rendered (the authenticated app).
    '/**': { ssr: false },
    // Public surfaces — render real content at generate time. Add yours here.
    '/': { ssr: true },
    '/pricing': { ssr: true },
    '/about': { ssr: true },
    '/signin': { ssr: true },
    '/signup': { ssr: true },
    // Entity pages — data-driven, guest-tier content rendered server-side.
    '/record/**': { ssr: true },
    // Evergreen reference library — pure content, must be crawlable.
    '/docs/**': { ssr: true },
  },

  compatibilityDate: '2025-01-11',

  site: {
    url: 'https://{{APP_URL}}',
    name: '{{APP_NAME}}'
  },

  nitro: {
    output: { publicDir: 'dist' },   // single artifact: one dir to deploy
    prerender: {
      crawlLinks: false,             // never crawl; routes are explicit
      concurrency: 1,                // keep backend API comfortable
      failOnError: false,            // one bad entity page must not kill the build
      routes: [
        ...(isMobileBuild || skipEntityPrerender ? [] : getEntityRoutes()),
        '/',
        '/pricing',
        '/about',
        '/signup',
        '/signin',
        ...getContentRoutes('docs'), // evergreen reference content ships with deploys
      ]
    }
  },

  modules: [
    '@nuxt/ui-pro',       // or '@nuxt/ui'
    '@nuxt/content',
    '@nuxt/image',
    '@pinia/nuxt',
    '@vueuse/nuxt',
    '@nuxt/icon',
    '@nuxtjs/robots',
    '@nuxtjs/sitemap',
  ],

  // Font optimization — only Latin subset (saves ~1.5MB per Nuxt Fonts docs)
  fonts: {
    families: [{ name: 'Outfit', provider: 'google', subsets: ['latin'] }]
  },

  content: {
    highlight: { theme: { default: 'github-light', dark: 'github-dark' } },
  },

  image: {
    format: ['webp', 'avif', 'jpg', 'png'],
    screens: { xs: 320, sm: 640, md: 768, lg: 1024, xl: 1280, xxl: 1536 },
    provider: 'ipx',
    domains: ['{{APP_URL}}', 'localhost'],
    quality: 80,
  },

  devtools: { enabled: false },
  typescript: { strict: false },
  vite: { esbuild: { target: 'esnext' } },

  css: ['~/assets/css/main.css'],

  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: '{{APP_NAME}}',
      meta: [
        // App-level default so even the SPA shell (200.html) carries a
        // description; pages override with useSeoMeta().
        { name: 'description', content: '{{APP_TAGLINE}}' },
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover' }
      ],
      link: [
        { rel: 'icon', type: 'image/png', href: '/favicon.png' },
      ]
    }
  },

  ui: { theme: { colors: ['primary', 'secondary', 'tertiary', 'info', 'success', 'warning', 'error'] } },

  // Runtime configuration — secrets never go in `public`. See the kita-auth repo.
  runtimeConfig: {
    public: {
      appEnv: process.env.APP_ENV || '',
      // Dev-only auto sign-in (plugins/dev-auto-auth.client.ts).
      // The NODE_ENV guard keeps dev credentials out of `nuxi generate`
      // output even when present in the build shell's env.
      devAutoAuth: process.env.NODE_ENV === 'development'
        ? { email: process.env.DEV_AUTOAUTH_EMAIL || '', password: process.env.DEV_AUTOAUTH_PASSWORD || '' }
        : { email: '', password: '' }
    }
  },

  // robots.txt — reference ONLY the sitemap index. If you ever run a gated
  // indexation strategy (submit a small wave-1 set to Google while Bing gets
  // the full corpus via its own registration + IndexNow), do NOT list the
  // family sitemaps here — robots.txt discovery is not the only queue, but it
  // is the loudest one.
  robots: {
    sitemap: ['/sitemap.xml'],
    groups: [{ userAgent: '*', allow: '/' }]
  },
})
