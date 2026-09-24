<script setup lang="ts">
// Entity page (guest tier). Prerendered from scripts/seo/route-manifest.json
// by `nuxt generate`; the nightly data job (kita-seo-engine track A) owns
// rebuilding them. Render real guest-tier content here: crawlers index it.
const route = useRoute()
const id = String(route.params.id)
const { brand } = useAppConfig()
const { apiBase } = useRuntimeConfig().public

interface EntityRecord { id: string, name: string, summary: string }

const { data: record } = await useAsyncData(`record:${id}`, () =>
  apiBase
    ? $fetch<EntityRecord>(`/records/${encodeURIComponent(id)}`, { baseURL: apiBase })
    : Promise.resolve({ id, name: `Record ${id}`, summary: 'Sample record. Set NUXT_PUBLIC_API_BASE to render real data.' }),
)

if (!record.value) throw createError({ statusCode: 404, statusMessage: 'Record not found', fatal: true })

useSeoMeta({
  title: `${record.value.name} · ${brand.name}`,
  description: record.value.summary,
  ogTitle: record.value.name,
  ogDescription: record.value.summary,
})
</script>

<template>
  <UContainer v-if="record">
    <UPageHeader :title="record.name" :description="record.summary" />
    <UPageBody>
      <UPageCTA
        title="See the full picture"
        description="Create a free account to unlock everything on this record."
        variant="subtle"
        :links="[{ label: 'Sign up free', to: '/signup' }]"
      />
    </UPageBody>
  </UContainer>
</template>
