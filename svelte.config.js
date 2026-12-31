import adapter from "@sveltejs/adapter-static";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    // Outputs pure static SPA into dist/ so Vercel Hobby stays at 12/12 functions (all api/*.js).
    adapter: adapter({
      pages: "dist",
      assets: "dist",
      fallback: "index.html",
      precompress: false,
      strict: false
    }),
    files: {
      assets: "public"
    }
  }
};

export default config;
