# SvelteKit Migration (`feat/sveltekit`)

## Step 1 (Included in this scaffold)
- `svelte.config.js` with `@sveltejs/adapter-vercel` reusing `public/` as `assets`.
- `src/app.html` carrying over all meta, OG, font, and PWA tags from `index.html`.
- `src/routes/+layout.ts` (`ssr = false` initially so browser-only Pi SDK / `localStorage` code works unchanged).
- `src/routes/+layout.svelte` with real `<a href="...">` dock links and active path matching.
- Routes: `/`, `/buy`, `/shop`, `/stores/[slug]`, `/p2p`, `/vault`, `/admin`.
- `vite.config.kit.mts` kept alongside `vite.config.mts` so you can switch cleanly.

## Activation on `feat/sveltekit`
```bash
git checkout -b feat/sveltekit
npm i -D @sveltejs/kit @sveltejs/adapter-vercel
mv vite.config.mts vite.config.spa.mts
mv vite.config.kit.mts vite.config.mts
npm run dev
```

## Next Steps
- **Step 2:** Wire `ui.go(tab)` calls inside components to SvelteKit's `goto("/" + tab)`.
- **Step 3:** Filter `ShopTab` using `page.params.slug` on `/stores/[slug]`, and add `/p2p/[id]`.
- **Step 4:** Convert `public/privacy.html`, `terms.html`, `risk.html`, and `contact.html` into prerendered routes (`export const prerender = true`).
- **Step 5:** Move `api/*.js` into typed `src/routes/api/*/+server.ts` endpoints one domain at a time.
- **Step 6:** Run `npm test && npm run check && npm run build && npx playwright test` on the Vercel preview deploy before merging to `main`.
