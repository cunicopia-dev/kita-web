<script setup lang="ts">
// Docs from content/docs/**/*.md (guest tier, prerendered every deploy).
const route = useRoute()
const { brand } = useAppConfig()
const path = route.path.length > 1 ? route.path.replace(/\/+$/, '') : route.path

const { data: page } = await useAsyncData(`docs:${path}`, () => queryCollection('docs').path(path).first())

if (!page.value) throw createError({ statusCode: 404, statusMessage: 'Page not found', fatal: true })

useSeoMeta({ title: `${page.value.title} · ${brand.name}`, description: page.value.description })
</script>

<template>
  <UContainer v-if="page">
    <UPageHeader :title="page.title" :description="page.description" />
    <UPageBody>
      <ContentRenderer :value="page" />
    </UPageBody>
  </UContainer>
</template>
