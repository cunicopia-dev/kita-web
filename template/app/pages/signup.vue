<script setup lang="ts">
// Auth page. New email/password accounts land on /please-verify-email.
import type { FormSubmitEvent } from '@nuxt/ui'

definePageMeta({ layout: 'auth' })
const { brand } = useAppConfig()
useSeoMeta({ title: `Create an account · ${brand.name}` })

const auth = useAuthStore()
const { $firebaseAuth } = useNuxtApp()
// From runtime config, not $firebaseAuth: the page is prerendered and the
// server has no Firebase instance, so this keeps SSR and hydration identical.
const configured = missingFirebaseKeys(useRuntimeConfig().public.firebase).length === 0
const error = ref('')
const loading = ref(false)

const fields = [
  { name: 'email', type: 'email' as const, label: 'Email', autocomplete: 'email', required: true },
  { name: 'password', type: 'password' as const, label: 'Password', autocomplete: 'new-password', required: true },
]

async function onSubmit(event: FormSubmitEvent<{ email: string, password: string }>) {
  if (!$firebaseAuth) return
  error.value = ''
  loading.value = true
  try {
    await auth.signUp($firebaseAuth, event.data.email, event.data.password)
    const { sendEmailVerification } = await import('firebase/auth')
    if ($firebaseAuth.currentUser) await sendEmailVerification($firebaseAuth.currentUser)
    await navigateTo('/please-verify-email')
  } catch (e) {
    error.value = (e as Error).message || 'Sign-up failed.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <UAuthForm
    :description="`Start using ${brand.name} free.`"
    :fields="fields"
    :loading="loading"
    :disabled="!configured"
    :submit="{ label: 'Create account' }"
    @submit="onSubmit"
  >
    <template #title>
      <h1>Create an account</h1>
    </template>
    <template #validation>
      <UAlert v-if="!configured" color="warning" variant="subtle" title="Sign-up is not configured" description="Set the NUXT_PUBLIC_FIREBASE_* variables and rebuild." role="alert" />
      <UAlert v-else-if="error" color="error" variant="subtle" :title="error" role="alert" />
    </template>
    <template #footer>
      Already have an account? <ULink to="/signin" class="font-medium text-primary">Sign in</ULink>
    </template>
  </UAuthForm>
</template>
