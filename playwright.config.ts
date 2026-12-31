import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL: process.env.BASE_URL || "http://localhost:4173",
    trace: "on-first-retry"
  },
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: "npm run build && npx vite preview --port 4173",
        url: "http://localhost:4173",
        reuseExistingServer: !process.env.CI
      }
});
