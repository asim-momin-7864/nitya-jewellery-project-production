import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
      // @imagekit/next@2.1.6 omits "import"/"default" in package.json exports,
      // which breaks Vite/Vitest resolution. Point to @imagekit/javascript for unit tests.
      "@imagekit/next": "@imagekit/javascript",
    },
  },
});
