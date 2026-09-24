<script setup lang="ts">
// Marketing shell: header + footer for public, prerendered pages.
// Keep it free of auth state — it renders at generate time as a guest.
import type { NavigationMenuItem } from '@nuxt/ui'

const { brand } = useAppConfig()

const nav: NavigationMenuItem[] = [
  { label: 'Pricing', to: '/pricing' },
  { label: 'Docs', to: '/docs' },
  { label: 'About', to: '/about' },
]
const year = new Date().getFullYear()
</script>

<template>
  <div class="flex min-h-screen flex-col">
    <UHeader :to="'/'" :title="brand.name">
      <UNavigationMenu :items="nav" aria-label="Main" />

      <template #right>
        <UColorModeButton />
        <UButton label="Sign in" color="neutral" variant="ghost" to="/signin" class="hidden sm:inline-flex" />
        <UButton label="Get started" to="/signup" />
      </template>

      <template #body>
        <UNavigationMenu :items="nav" orientation="vertical" class="-mx-2.5" aria-label="Main" />
        <USeparator class="my-4" />
        <UButton label="Sign in" color="neutral" variant="subtle" to="/signin" block />
      </template>
    </UHeader>

    <UMain id="main" class="flex-1">
      <slot />
    </UMain>

    <UFooter>
      <template #left>
        <p class="text-sm text-muted">© {{ year }} {{ brand.name }}</p>
      </template>
      <UNavigationMenu :items="nav" variant="link" aria-label="Footer" />
    </UFooter>
  </div>
</template>
