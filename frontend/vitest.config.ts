import { defineConfig } from "vitest/config";

// Unit testlar faqat src/ ichida; e2e/ Playwright'ga tegishli
export default defineConfig({
  test: { include: ["src/**/*.test.ts"] },
});
