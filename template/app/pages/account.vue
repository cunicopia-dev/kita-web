<script setup lang="ts">
// Authenticated tier (verified email).
definePageMeta({ layout: 'dashboard' })
const auth = useAuthStore()
</script>

<template>
  <UDashboardPanel id="account">
    <template #header>
      <UDashboardNavbar title="Account">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
      </UDashboardNavbar>
    </template>
    <template #body>
      <UPageCard title="Email" :description="auth.currentUser?.email ?? ''" variant="subtle" />
    </template>
  </UDashboardPanel>
</template>
