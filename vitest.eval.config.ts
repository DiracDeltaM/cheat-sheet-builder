import { defineConfig } from "vitest/config";

// Runs only the evaluations (src/**/*.eval.ts), whose failures are findings rather than bugs,
// so they stay out of `npm test`.
export default defineConfig({
  // Not silent: the selection evaluation reports its results as printed tables.
  test: { include: ["src/**/*.eval.ts"], silent: false },
});
