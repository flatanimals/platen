import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  // Let tests import .tsx pages/components (tsconfig has jsx: preserve).
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@/db": path.resolve(__dirname, "./src/db"),
    },
  },
});
