# Docs

Evergreen reference content. Markdown files here are walked at build time by
`getContentRoutes('docs')` in `nuxt.config.ts` and prerendered as crawlable
pages under `/docs/**`.

Keep an allowlist of verified sections — leave unverified content
client-only (reachable in-app, invisible to crawlers) until reviewed.
