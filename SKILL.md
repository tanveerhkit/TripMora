---
name: tripmora
description: Builds and maintains TripMora-style AI travel planning experiences in React, TypeScript, and Vite. Use when the user asks to create, modify, debug, review, or deploy TripMora features such as destination discovery, itinerary generation, Gemini JSON prompts, resilient parsers, editable day plans, budget controls, saved sessions, or GitHub Pages hosting.
metadata:
  author: tanveerhkit
  version: "1.0.0"
  source: "https://github.com/tanveerhkit/TripMora"
---

# TripMora

Use this skill when working on TripMora, an AI trip planner that turns free-form travel ideas or guided destination discovery answers into structured, editable UI. TripMora is a React 18, TypeScript, and Vite app hosted on GitHub Pages. The browser calls Gemini's OpenAI-compatible chat completions API directly with the visitor's own API key and expects strict JSON output that is parsed into typed app data before rendering.

## Core Principles

1. Preserve the product shape: TripMora is not a chatbot. AI responses should become real UI blocks such as destination cards, itinerary days, timed stops, budget controls, packing checklists, tips, and saved sessions.
2. Keep the app static-hosting friendly. Do not add server-only dependencies, server routes, or shared backend secrets unless the user explicitly asks to change the hosting model.
3. Treat model output as untrusted. Validate and normalize JSON before rendering it, and keep failure states typed, friendly, retryable, and non-crashing.
4. Keep user API keys local to the visitor's browser. Do not hardcode Gemini keys, commit sample secrets, or move secrets into public build-time variables.
5. Favor accessible, responsive interactions. Existing drag-and-drop, keyboard controls, focus states, ARIA labels, reduced-motion handling, and mobile layouts are part of the product contract.

## Repository Map

- `src/lib/prompts.ts`: itinerary-generation prompts and JSON schema guidance for Gemini.
- `src/lib/dreamPrompt.ts`: converts guided discovery answers and selected destinations into prompts.
- `src/lib/api.ts`: browser-side Gemini request client and response handling.
- `src/lib/parseItinerary.ts`: validates and normalizes itinerary JSON into the app model.
- `src/lib/parseDream.ts`: validates and normalizes destination discovery JSON.
- `src/lib/itineraryOps.ts`: pure immutable updates for itinerary editing.
- `src/lib/storage.ts`: localStorage sessions and persistence helpers.
- `src/types/itinerary.ts` and `src/types/dream.ts`: canonical data models.
- `src/hooks/useItinerary.ts` and `src/hooks/useDream.ts`: request lifecycle, abort handling, stale-response guards, and state transitions.
- `src/components/TripForm`, `src/components/Dream`, `src/components/Itinerary`, and `src/components/Sessions`: the primary product surfaces.

Read the relevant files before changing behavior. For broad context, read `README.md` first.

## Working On Itinerary Generation

1. Update prompts and parsers together. If the prompt asks Gemini for a new field, add or adjust the corresponding type, parser normalization, UI rendering, and tests.
2. Keep JSON mode explicit. The prompt should ask for complete JSON only, with stable keys and examples when a schema is complex.
3. Defend against common bad model output:
   - JSON wrapped in code fences
   - costs written as strings with currency symbols
   - unknown or aliased fields such as `name` instead of `title`
   - empty days or empty stops
   - wrong top-level shapes
4. Preserve request ordering protections. Slow or aborted responses must not overwrite newer itinerary or dream results.
5. When changing parser behavior, add tests in `src/lib/parseItinerary.test.ts` or `src/lib/parseDream.test.ts` for malformed, partial, and happy-path data.

## Working On Destination Discovery

1. Keep the guided questionnaire concise and useful for ranking destinations.
2. Destination cards should include practical decision data when available: season, cost comparison, safety, visa considerations, weather, events, crowds, and why the match fits.
3. A selected destination should flow into itinerary generation without losing the user's preferences.
4. Changes to questionnaire structure should be reflected in `questionnaireConfig.ts`, related types, prompt construction, and tests.

## Working On UI Features

1. Render structured data as stateful components, not as raw model text.
2. Keep itinerary edits local, deterministic, and testable through `itineraryOps.ts` where possible.
3. Maintain accessible controls for expanding days, editing stops, deleting stops or days, reordering stops, toggling packing items, and changing budget options.
4. Do not let image lookups or AI failures block the core itinerary. Use fallbacks for missing or irrelevant location photos.
5. Keep visual changes consistent with the existing CSS Modules and design token approach. Avoid adding a UI framework unless the user explicitly requests one.

## Deployment And Configuration

1. GitHub Pages is the default deployment target. Keep generated asset paths compatible with the repository base path.
2. The visitor's Gemini key belongs in localStorage through the existing API key dialog. Local `.env` keys are only for development and must not be committed.
3. Before suggesting deployment changes, check the existing GitHub Actions workflow and README deployment notes.

## Verification

Run the smallest useful checks for the change:

```bash
npm test
npm run build
```

For parser or pure data changes, prioritize the relevant unit tests first. For UI changes, include render tests or targeted interaction tests when the behavior is user-visible.

## Output Style

When reporting work on TripMora:

1. Start with the user-visible behavior changed or fixed.
2. Mention the main files touched.
3. Include the verification command and result.
4. Call out any remaining product limitation, especially when AI estimates, third-party quota, static hosting, or localStorage persistence affect the result.
