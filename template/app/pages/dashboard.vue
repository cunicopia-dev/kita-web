<script setup lang="ts">
// Authenticated tier (verified email). Client-rendered: never prerendered.
definePageMeta({ layout: 'dashboard' })
const auth = useAuthStore()
</script>

<template>
  <UDashboardPanel id="dashboard">
    <template #header>
      <UDashboardNavbar title="Dashboard">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
      </UDashboardNavbar>
    </template>
    <template #body>
      <UPageCard
        title="You are in"
        :description="`Signed in as ${auth.currentUser?.email ?? 'unknown'}. Build the app here.`"
        variant="subtle"
      />
    </template>
  </UDashboardPanel>
</template>
