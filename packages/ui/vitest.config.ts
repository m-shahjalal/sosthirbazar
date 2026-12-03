import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    // User-event tests of popups are slow on a busy machine.
    testTimeout: 20_000,
    setupFiles: ["./src/test/setup.ts"],
  },
});
