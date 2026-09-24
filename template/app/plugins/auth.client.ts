// Firebase web auth → the kita-auth session store.
//
// Client-only (.client.ts): the prerenderer runs universal plugins during
// `nuxt generate`, and Firebase touches window/IndexedDB.
//
// Contract with kita-auth: app/stores/auth.ts is kita-auth's
// frontend/auth-store.pattern.ts. It exposes useAuthStore() with
// initializeAuth(auth), whenReady(), currentUser and signOut(auth).
//
// Provides $firebaseAuth (null when the Firebase web config is missing).
// Other plugins that need auth declare dependsOn: ['kita-auth'].
import type { Auth } from 'firebase/auth'

export default defineNuxtPlugin({
  name: 'kita-auth',
  async setup() {
    const { firebase } = useRuntimeConfig().public
    const missing = missingFirebaseKeys(firebase)

    if (missing.length) {
      console.error(
        `[kita-web] Firebase web config is missing (${missing.join(', ')}). `
        + 'Set NUXT_PUBLIC_FIREBASE_API_KEY, NUXT_PUBLIC_FIREBASE_AUTH_DOMAIN and '
        + 'NUXT_PUBLIC_FIREBASE_PROJECT_ID at build time. Gated routes redirect to /signin.',
      )
      return { provide: { firebaseAuth: null as Auth | null } }
    }

    const [{ initializeApp, getApps }, { getAuth }] = await Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
    ])
    const app = getApps()[0] ?? initializeApp(firebase)
    const firebaseAuth = getAuth(app)

    // Do not await: marketing pages must not wait on Firebase. Gated routes
    // await useAuthStore().whenReady() in the middleware instead.
    useAuthStore().initializeAuth(firebaseAuth)

    return { provide: { firebaseAuth: firebaseAuth as Auth | null } }
  },
})
