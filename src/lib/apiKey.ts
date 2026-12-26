/**
 * Where the Gemini API key lives on GitHub Pages.
 *
 * GitHub Pages is static-only — there is no server to hide a key on — so the
 * key is "bring your own": each visitor pastes their own free key (from
 * https://aistudio.google.com/apikey) into the in-app dialog, and it is kept
 * ONLY in that browser's localStorage. It is never sent anywhere except
 * Google's API, and never committed to the repo.
 *
 * For local development you can instead set VITE_GEMINI_API_KEY in .env —
 * that value is baked into the dev bundle, so only use it locally.
 *
 * A tiny in-memory mirror lets the UI react to changes without polling.
 */

const STORAGE_KEY = 'tripmora.geminiKey.v1'

let memoryKey: string | null = null
const listeners = new Set<() => void>()

function notify() {
  listeners.forEach((fn) => fn())
}

function readStored(): string | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    return v && v.trim() ? v.trim() : null
  } catch {
    return null
  }
}

export function getApiKey(): string | null {
  if (memoryKey !== null) return memoryKey || null
  const stored = readStored()
  if (stored) return stored
  const fromEnv = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim()
  return fromEnv ? fromEnv : null
}

/** True when the key came from the build-time env var (local dev only). */
export function hasEnvKey(): boolean {
  return Boolean((import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim())
}

export function setApiKey(key: string | null): void {
  const clean = key?.trim() ? key.trim() : null
  memoryKey = clean ?? ''
  try {
    if (clean) localStorage.setItem(STORAGE_KEY, clean)
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* storage unavailable (private mode) — the in-memory copy still works */
  }
  notify()
}

export function clearApiKey(): void {
  setApiKey(null)
}

/** Subscribe to key changes (used by the header button + dialog). */
export function subscribeApiKey(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** Mask a key for display: "AIza…x9Qz" — never show the full secret. */
export function maskKey(key: string): string {
  const k = key.trim()
  if (k.length <= 8) return '••••'
  return `${k.slice(0, 4)}…${k.slice(-4)}`
}
