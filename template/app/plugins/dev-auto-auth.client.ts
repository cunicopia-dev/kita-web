// DEV ONLY: signs in with DEV_AUTOAUTH_EMAIL / DEV_AUTOAUTH_PASSWORD.
//
// Two guards keep it out of production:
//   1. import.meta.dev — the body is dead code in `nuxt build` / `nuxt generate`.
//   2. nuxt.config only fills runtimeConfig.public.devAutoAuth when
//      NODE_ENV=development, so credentials never reach generated HTML.
export default defineNuxtPlugin({
  name: 'kita-dev-auto-auth',
  dependsOn: ['kita-auth'],
  async setup() {
    if (!import.meta.dev) return
    const { email, password } = useRuntimeConfig().public.devAutoAuth
    const { $firebaseAuth } = useNuxtApp()
    if (!email || !password || !$firebaseAuth) return

    const auth = useAuthStore()
    await auth.whenReady()
    if (auth.currentUser) return
    try {
      await auth.signInWithEmail($firebaseAuth, email, password)
      console.info(`[kita-web] dev auto-auth: signed in as ${email}`)
    } catch (error) {
      console.warn('[kita-web] dev auto-auth failed', error)
    }
  },
})
