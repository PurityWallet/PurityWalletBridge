import { defineConfig } from "@playwright/test";

// End-to-end tests: Chromium with the unpacked extension of dist/chrome, against the demo wallet of pwc-spec.
export default defineConfig({
  testDir: "test/e2e",
  workers: 1,
  timeout: 60_000,
  reporter: [["list"]],
});
