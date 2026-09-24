---
title: Docs
description: Evergreen reference content that ships with every deploy.
---

Markdown files under `content/docs/` are walked at build time by
`getContentRoutes('docs')` in `nuxt.config.ts` and prerendered as crawlable
pages under `/docs/**`.

## Adding a page

1. Create `content/docs/<slug>.md` with a `title` and `description`.
2. Rebuild. The page is live at `/docs/<slug>` and listed in `sitemap-main.xml`.

Keep an allowlist of verified sections. Leave unverified content client-only
(reachable in-app, invisible to crawlers) until reviewed.
