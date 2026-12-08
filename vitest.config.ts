import { defineConfig } from "vitest/config";

export default defineConfig({
  // Next.js garde le JSX tel quel (tsconfig « preserve ») : les tests le compilent eux-mêmes.
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
