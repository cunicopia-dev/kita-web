<script setup lang="ts">
// Starter about page (guest tier, prerendered).
const { brand } = useAppConfig()
useSeoMeta({ title: `About · ${brand.name}`, description: `What ${brand.name} is and who it is for.` })
</script>

<template>
  <UContainer>
    <UPageHeader title="About" :description="brand.tagline" />
    <UPageBody class="max-w-2xl">
      <p>{{ brand.name }} exists for one buyer with one problem. Say who, and what changes for them.</p>
    </UPageBody>
  </UContainer>
</template>
