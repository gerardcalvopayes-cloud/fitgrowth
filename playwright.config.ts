import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3127";

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./.impeccable/review/playwright",
  workers: 1,
  reporter: "line",
  use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome", trace: "retain-on-failure" },
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3127",
    url: baseURL,
    env: { FITGROWTH_SHARED: "0" },
    reuseExistingServer: false,
  },
});
