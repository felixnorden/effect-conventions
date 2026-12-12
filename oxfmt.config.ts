import { defineConfig } from "oxfmt";

// One formatter for the whole repository. The root `fmt` and `fmt:check`
// scripts run from this directory.
export default defineConfig({
  // `dist` is generated from `src`, so formatting it would only fight the build.
  ignorePatterns: ["dist/**"],
});
