/**
 * Browser-side client for Google Gemini — replaces the old /api/generate
 * serverless function so TripMora can be hosted on GitHub Pages (static-only,
 * no server code). The prompts and request shape are identical to the former
 * server handler; only the transport changed: the browser now calls Gemini's
 * OpenAI-compatible endpoint directly with the visitor's own API key
 * (see ./apiKey). Gemini allows cross-origin browser calls from this origin.
 *
 * Returns the raw model text (a string that should be JSON); parsing/validation
 * lives in parseItinerary / parseDream so there is a single source of truth.
 * Includes a small automatic retry for transient failures, on top of the
 * manual "Retry" button.
 */
import type { Itinerary } from '../types/itinerary'
import { getApiKey } from './apiKey'
import {
  DREAM_SYSTEM,
  GENERATE_SYSTEM,
  HARD_MODE_RULES,
  RECOVER_SYSTEM,
  REFINE_SYSTEM,
} from './prompts'

export type GenerateMode = 'generate' | 'refine' | 'dream' | 'recover'

export interface GenerateArgs {
  prompt: string
  mode: GenerateMode
  itinerary?: Itinerary | null
  /** hard mode: cram an over-ambitious trip into the available days */
  hard?: boolean
  signal?: AbortSignal
}

export class ApiError extends Error {
  status: number
  retryable: boolean
  /** 'missing-key' lets the UI open the key dialog instead of a dead-end error. */
  code?: 'missing-key' | 'invalid-key'
  constructor(message: string, status: number, code?: ApiError['code']) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    // 429 / 5xx and network-level (0) failures are worth retrying.
    // A missing/invalid key is not — retrying would just fail again.
    this.retryable = code ? false : status === 0 || status === 429 || status >= 500
  }
}

/** Strip client-only bookkeeping before sending the itinerary upstream. */
function itineraryForServer(itinerary: Itinerary): unknown {
  return {
    meta: itinerary.meta,
    days: itinerary.days.map((d) => ({
      title: d.title,
      summary: d.summary,
      stops: d.stops.map((s) => ({
        time: s.time,
        title: s.title,
        description: s.description,
        category: s.category,
        durationMin: s.durationMin,
        cost: s.cost,
        tip: s.tip,
        // so 'recover' knows which stops the traveler missed
        status: s.status,
      })),
    })),
    budget: itinerary.budget.map((b) => ({ label: b.label, amount: b.amount })),
    packing: itinerary.packing.map((p) => p.text),
    tips: itinerary.tips,
  }
}

const GEMINI_URL =
  'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
// On the free tier the plain "gemini-flash-latest" alias resolves to the newest
// *preview* flash whose free quota is tiny (~20 req/day). The flash-lite alias
// gets a much higher free daily limit and is more than capable of filling the
// JSON schema. Override with VITE_GEMINI_MODEL (e.g. gemini-2.5-flash).
const DEFAULT_MODEL = 'gemini-flash-lite-latest'
const UPSTREAM_TIMEOUT_MS = 55_000
const MAX_PROMPT_CHARS = 2000
const MAX_OUTPUT_TOKENS = 9500
const MAX_ATTEMPTS = 2

function buildMessages(body: {
  prompt: string
  mode: GenerateMode
  hard?: boolean
  itinerary?: unknown
}): { role: string; content: string }[] {
  const prompt = String(body.prompt || '').slice(0, MAX_PROMPT_CHARS).trim()

  if (body.mode === 'refine') {
    const current = body.itinerary ? JSON.stringify(body.itinerary) : '{}'
    return [
      { role: 'system', content: REFINE_SYSTEM },
      {
        role: 'user',
        content: `Current itinerary:\n${current}\n\nChange request:\n${prompt}`,
      },
    ]
  }

  if (body.mode === 'recover') {
    const current = body.itinerary ? JSON.stringify(body.itinerary) : '{}'
    return [
      { role: 'system', content: RECOVER_SYSTEM },
      {
        role: 'user',
        content: `Current itinerary:\n${current}\n\nWhat went wrong:\n${prompt}`,
      },
    ]
  }

  if (body.mode === 'dream') {
    return [
      { role: 'system', content: DREAM_SYSTEM },
      { role: 'user', content: `Traveler's answers:\n${prompt}` },
    ]
  }

  const generateSystem =
    body.hard === true ? `${GENERATE_SYSTEM}\n${HARD_MODE_RULES}` : GENERATE_SYSTEM
  return [
    { role: 'system', content: generateSystem },
    { role: 'user', content: `Plan this trip:\n${prompt}` },
  ]
}

// Quick check that the model returned something the client can parse (mirrors
// the client's fence/prose stripping). Lets us catch a rare malformed
// generation and retry before the user ever sees an error.
function looksLikeJson(content: string): boolean {
  if (!content) return false
  let t = content.trim()
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence) t = fence[1].trim()
  const first = t.indexOf('{')
  const last = t.lastIndexOf('}')
  if (first !== -1 && last > first) t = t.slice(first, last + 1)
  try {
    JSON.parse(t)
    return true
  } catch {
    return false
  }
}

async function requestOnce(args: GenerateArgs): Promise<string> {
  const apiKey = getApiKey()
  if (!apiKey) {
    throw new ApiError(
      'Add your free Gemini API key to start planning — it stays in your browser.',
      401,
      'missing-key',
    )
  }

  const messages = buildMessages({
    prompt: args.prompt,
    mode: args.mode,
    hard: args.hard,
    itinerary:
      (args.mode === 'refine' || args.mode === 'recover') && args.itinerary
        ? itineraryForServer(args.itinerary)
        : undefined,
  })
  const model =
    (import.meta.env.VITE_GEMINI_MODEL as string | undefined)?.trim() || DEFAULT_MODEL
  // Hard mode crams far more stops per day, so give it extra room to avoid a
  // truncated JSON tail on longer trips.
  const maxTokens = args.hard === true ? 12000 : MAX_OUTPUT_TOKENS

  // Combine the caller's abort signal with our own timeout.
  const timeoutController = new AbortController()
  const timer = setTimeout(() => timeoutController.abort(), UPSTREAM_TIMEOUT_MS)
  const onCallerAbort = () => timeoutController.abort()
  if (args.signal) {
    if (args.signal.aborted) timeoutController.abort()
    else args.signal.addEventListener('abort', onCallerAbort, { once: true })
  }

  const callGemini = () =>
    fetch(GEMINI_URL, {
      method: 'POST',
      signal: timeoutController.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.6,
        max_tokens: maxTokens,
        // Filling a fixed JSON schema needs no chain-of-thought; minimizing it
        // frees the token budget (avoiding truncated JSON) and cuts latency.
        reasoning_effort: 'low',
        response_format: { type: 'json_object' },
      }),
    })

  try {
    // The model very occasionally emits malformed JSON (a trailing comma, or a
    // truncated object). Generation is non-deterministic, so a fresh attempt
    // almost always succeeds — retry once before handing anything back.
    let content = ''
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      let upstream: Response
      try {
        upstream = await callGemini()
      } catch (err) {
        // Caller abort wins over our timeout so superseded requests stay silent.
        if (args.signal?.aborted || (err as Error)?.name === 'AbortError') {
          if (args.signal?.aborted) throw err
          throw new ApiError('The AI took too long to respond. Try again.', 504)
        }
        throw new ApiError('Could not reach the AI service. Check your connection.', 0)
      }

      if (!upstream.ok) {
        // Never surface the raw upstream body — it can echo request details.
        if (upstream.status === 401 || upstream.status === 403) {
          throw new ApiError(
            'That API key was rejected. Paste a valid free key from Google AI Studio.',
            upstream.status,
            'invalid-key',
          )
        }
        if (upstream.status === 429) {
          throw new ApiError(
            'The AI is rate-limited right now. Wait a moment and retry.',
            429,
          )
        }
        throw new ApiError('The AI service returned an error. Please try again.', 502)
      }

      const data = (await upstream.json().catch(() => null)) as {
        choices?: { message?: { content?: string } }[]
      } | null
      content = data?.choices?.[0]?.message?.content || ''

      if (looksLikeJson(content)) return content
    }

    // Both attempts were unparseable. Hand the last one back anyway so the
    // client's repair pass gets a shot; if that also fails it shows a clean error.
    if (content) return content
    throw new ApiError('The AI returned an empty response.', 502)
  } finally {
    clearTimeout(timer)
    if (args.signal) args.signal.removeEventListener('abort', onCallerAbort)
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Calls the model with up to `maxRetries` extra attempts on transient errors,
 * using a short exponential-ish backoff. Aborts are never retried.
 */
export async function requestModelText(
  args: GenerateArgs,
  maxRetries = 1,
): Promise<string> {
  let attempt = 0
  for (;;) {
    try {
      return await requestOnce(args)
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err
      const retryable = err instanceof ApiError && err.retryable
      if (!retryable || attempt >= maxRetries || args.signal?.aborted) throw err
      attempt += 1
      await wait(600 * attempt)
    }
  }
}
