<script setup lang="ts">
// Auth page. Signed-in, verified users never land here (middleware).
import type { FormSubmitEvent } from '@nuxt/ui'

definePageMeta({ layout: 'auth' })
const { brand } = useAppConfig()
useSeoMeta({ title: `Sign in · ${brand.name}` })

const route = useRoute()
const auth = useAuthStore()
const { $firebaseAuth } = useNuxtApp()
// From runtime config, not $firebaseAuth: the page is prerendered and the
// server has no Firebase instance, so this keeps SSR and hydration identical.
const configured = missingFirebaseKeys(useRuntimeConfig().public.firebase).length === 0
const error = ref('')
const loading = ref(false)

const fields = [
  { name: 'email', type: 'email' as const, label: 'Email', autocomplete: 'email', required: true },
  { name: 'password', type: 'password' as const, label: 'Password', autocomplete: 'current-password', required: true },
]

async function run(action: () => Promise<unknown>) {
  if (!$firebaseAuth) return
  error.value = ''
  loading.value = true
  try {
    await action()
    await navigateTo(safeNext(route.query.next))
  } catch (e) {
    error.value = (e as Error).message || 'Sign-in failed.'
  } finally {
    loading.value = false
  }
}

const providers = [{
  label: 'Continue with Google',
  color: 'neutral' as const,
  variant: 'subtle' as const,
  onClick: () => run(() => auth.signInWithGoogle($firebaseAuth)),
}]

function onSubmit(event: FormSubmitEvent<{ email: string, password: string }>) {
  return run(() => auth.signInWithEmail($firebaseAuth, event.data.email, event.data.password))
}
</script>

<template>
  <UAuthForm
    :description="`Welcome back to ${brand.name}.`"
    :fields="fields"
    :providers="configured ? providers : []"
    :loading="loading"
    :disabled="!configured"
    :submit="{ label: 'Sign in' }"
    @submit="onSubmit"
  >
    <template #title>
      <h1>Sign in</h1>
    </template>
    <template #validation>
      <UAlert v-if="!configured" color="warning" variant="subtle" title="Sign-in is not configured" description="Set the NUXT_PUBLIC_FIREBASE_* variables and rebuild." role="alert" />
      <UAlert v-else-if="error" color="error" variant="subtle" :title="error" role="alert" />
    </template>
    <template #footer>
      New here? <ULink to="/signup" class="font-medium text-primary">Create an account</ULink>
    </template>
  </UAuthForm>
</template>
