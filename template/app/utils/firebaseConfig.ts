// The Firebase web config keys the auth plugin needs. Pages use this (not
// $firebaseAuth) to decide what to render, so prerendered HTML and the first
// client render agree.
export const REQUIRED_FIREBASE_KEYS = ['apiKey', 'authDomain', 'projectId'] as const

export function missingFirebaseKeys(firebase: Record<string, string> | undefined): string[] {
  return REQUIRED_FIREBASE_KEYS.filter(key => !firebase?.[key])
}
