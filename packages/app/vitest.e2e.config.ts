import { defineConfig } from "vitest/config";

// Slow tests that run Wrangler. Run with `pnpm test:e2e`. Not part of `pnpm check`.
export default defineConfig({
  test: {
    include: ["test/**/*.e2e.test.ts"],
    setupFiles: ["@ai-bootstrap/test-utils/network-guard"],
    testTimeout: 180_000,
    hookTimeout: 180_000,
  },
});
