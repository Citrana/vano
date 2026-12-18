import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Only design assets resolve (sample-shop data imports photos); code keeps relative imports.
  resolve: { alias: { "@/assets": fileURLToPath(new URL("./src/assets", import.meta.url)) } },
  test: {
    environment: "edge-runtime",
    server: { deps: { inline: ["convex-test", "@convex-dev/aggregate", "@convex-dev/rate-limiter", "@convex-dev/batch-worker"] } },
    setupFiles: ["./convex/lib/test-setup.ts"],
  },
});
