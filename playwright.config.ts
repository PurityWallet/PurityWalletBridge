import { defineConfig } from "@playwright/test";

// End-to-end tests against the demo wallet of pwc-spec: Chromium with the unpacked extension of dist/chrome, and
// Firefox with dist/firefox as a temporary add-on.
export default defineConfig({
  workers: 1,
  timeout: 60_000,
  reporter: [["list"]],
  projects: [
    { name: "chromium", testDir: "test/e2e" },
    { name: "firefox", testDir: "test/firefox" },
  ],
});
