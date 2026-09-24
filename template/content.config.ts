import { defineCollection, defineContentConfig } from '@nuxt/content'

// content/docs/**/*.md → /docs/** (prerendered by nuxt.config's getContentRoutes).
export default defineContentConfig({
  collections: {
    docs: defineCollection({ type: 'page', source: 'docs/**/*.md' }),
  },
})
