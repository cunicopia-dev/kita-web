<script setup lang="ts">
// Authenticated tier, no verified-email requirement.
definePageMeta({ layout: 'auth' })

const auth = useAuthStore()
const { $firebaseAuth } = useNuxtApp()
const sent = ref(false)

async function resend() {
  if (!$firebaseAuth?.currentUser) return
  const { sendEmailVerification } = await import('firebase/auth')
  await sendEmailVerification($firebaseAuth.currentUser)
  sent.value = true
}

async function refresh() {
  await $firebaseAuth?.currentUser?.reload()
  if ($firebaseAuth?.currentUser?.emailVerified) await navigateTo('/dashboard')
}

async function signOut() {
  if ($firebaseAuth) await auth.signOut($firebaseAuth)
  await navigateTo('/signin')
}
</script>

<template>
  <div class="space-y-4 text-center">
    <h1 class="text-xl font-semibold text-highlighted">Check your email</h1>
    <p class="text-muted">
      We sent a verification link to {{ auth.currentUser?.email ?? 'your inbox' }}. Open it, then continue.
    </p>
    <UButton label="I have verified" block @click="refresh" />
    <UButton :label="sent ? 'Sent' : 'Resend the link'" color="neutral" variant="subtle" block :disabled="sent" @click="resend" />
    <UButton label="Sign out" color="neutral" variant="link" @click="signOut" />
  </div>
</template>
