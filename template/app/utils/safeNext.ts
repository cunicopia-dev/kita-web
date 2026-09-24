// Post-sign-in redirect target from ?next=. Same-origin paths only:
// '/x' passes; '//evil.com', '/\evil.com' and absolute URLs fall back.
export function safeNext(next: unknown, fallback = '/dashboard'): string {
  return typeof next === 'string' && /^\/(?![/\\])/.test(next) ? next : fallback
}
