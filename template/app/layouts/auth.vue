<script setup lang="ts">
// Centered card shell for signin / signup / verification flows.
const { brand } = useAppConfig()
</script>

<template>
  <div class="flex min-h-screen flex-col items-center justify-center gap-6 bg-elevated/40 px-4 py-12">
    <NuxtLink to="/" class="text-xl font-semibold text-highlighted">
      {{ brand.name }}
    </NuxtLink>
    <main id="main" class="w-full max-w-sm">
      <UPageCard variant="subtle">
        <slot />
      </UPageCard>
    </main>
  </div>
</template>
