import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// TripMora is hosted on GitHub Pages (static-only). The browser calls Gemini
// directly with the visitor's own key (see src/lib/apiKey.ts), so there is no
// serverless /api route and no dev middleware anymore — `npm run dev` just
// works once a key is saved in the app (or set as VITE_GEMINI_API_KEY in .env).
//
// GitHub Pages serves project sites under /<repo>/, so production builds need
// base '/TripMora/'. Local dev/preview keep '/'.
export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/TripMora/' : '/',
  plugins: [react()],
})
