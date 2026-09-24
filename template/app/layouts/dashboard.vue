<script setup lang="ts">
// Authenticated app shell: collapsible sidebar, app nav, user menu.
// Only gated (client-rendered) pages use it, so it may read auth state.
import type { DropdownMenuItem, NavigationMenuItem } from '@nuxt/ui'

const { brand } = useAppConfig()
const auth = useAuthStore()
const { $firebaseAuth } = useNuxtApp()

const links: NavigationMenuItem[] = [
  { label: 'Dashboard', icon: 'i-lucide-layout-dashboard', to: '/dashboard' },
  { label: 'Account', icon: 'i-lucide-user-round', to: '/account' },
]

const email = computed(() => auth.currentUser?.email ?? 'Account')

async function signOut() {
  if ($firebaseAuth) await auth.signOut($firebaseAuth)
  await navigateTo('/signin')
}

const userMenu: DropdownMenuItem[][] = [
  [{ label: 'Account', icon: 'i-lucide-user-round', to: '/account' }],
  [{ label: 'Sign out', icon: 'i-lucide-log-out', onSelect: signOut }],
]
</script>

<template>
  <UDashboardGroup unit="rem">
    <UDashboardSidebar collapsible resizable :ui="{ footer: 'border-t border-default' }">
      <template #header="{ collapsed }">
        <NuxtLink to="/dashboard" class="truncate font-semibold text-highlighted">
          {{ collapsed ? brand.name.charAt(0) : brand.name }}
        </NuxtLink>
      </template>

      <template #default="{ collapsed }">
        <UNavigationMenu :collapsed="collapsed" :items="links" orientation="vertical" aria-label="App" />
      </template>

      <template #footer="{ collapsed }">
        <UDropdownMenu :items="userMenu" :content="{ align: 'start' }">
          <UButton
            :label="collapsed ? undefined : email"
            :aria-label="collapsed ? 'Account menu' : undefined"
            icon="i-lucide-circle-user-round"
            color="neutral"
            variant="ghost"
            block
            :square="collapsed"
            class="justify-start"
          />
        </UDropdownMenu>
      </template>
    </UDashboardSidebar>

    <slot />
  </UDashboardGroup>
</template>
