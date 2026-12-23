// POLA_PUSH_DEBUG=1 prints the steps of a push to the console. Payloads are never printed.
export function debugPush(...parts: unknown[]): void {
  if (process.env.POLA_PUSH_DEBUG === '1') {
    console.log('[pola-push]', ...parts)
  }
}
