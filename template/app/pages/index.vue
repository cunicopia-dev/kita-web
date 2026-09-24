<script setup lang="ts">
// Starter home page (guest tier, prerendered). Replace the copy with yours.
const { brand } = useAppConfig()

useSeoMeta({ title: brand.name, description: brand.tagline, ogTitle: brand.name, ogDescription: brand.tagline })

const features = [
  { title: 'One artifact', description: 'A single build serves the static site and the signed-in app.', icon: 'i-lucide-package' },
  { title: 'Crawlable by default', description: 'Public pages render to real HTML at build time.', icon: 'i-lucide-search' },
  { title: 'Guest browsing', description: 'Visitors explore first. Sign-in gates only what needs it.', icon: 'i-lucide-door-open' },
]
</script>

<template>
  <div>
    <UPageHero
      :title="brand.name"
      :description="brand.tagline"
      :links="[
        { label: 'Get started', to: '/signup', trailingIcon: 'i-lucide-arrow-right', size: 'xl' },
        { label: 'See pricing', to: '/pricing', color: 'neutral', variant: 'subtle', size: 'xl' },
      ]"
    />
    <UPageSection title="Why teams pick it" :features="features" />
    <UPageSection>
      <UPageCTA
        title="Ready when you are"
        description="Start free. Upgrade when it pays for itself."
        variant="subtle"
        :links="[{ label: 'Create an account', to: '/signup' }]"
      />
    </UPageSection>
  </div>
</template>
