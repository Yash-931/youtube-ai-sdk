import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // cli/ is a separate package with its own vitest config and test
    // run — without this, the default glob picks up its tests too.
    exclude: ["**/node_modules/**", "**/dist/**", "cli/**"],
  },
});
