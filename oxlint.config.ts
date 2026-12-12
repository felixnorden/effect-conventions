import {
  antipattern,
  correctness,
  effectNative,
  recommended,
  style,
} from "@effect/tsgo/oxlint-presets";
import { defineConfig } from "oxlint";

import { PLUGIN_NAME, ruleSeverities } from "./src/oxlint/rules-only.ts";

// This repository lints itself with the same rules the package exports, so a
// rule change is proved by the file that owns it.
//
// What is different here, and why:
// - `effectNative` applies to `src/cli` only. The CLI runs inside an Effect
//   runtime, so a platform global there has a replacement; the plugin and the
//   rule tests do not, and stay outside the preset. This is the inverse of the
//   `effectNativeOff` override `docs/adoption.md` documents.
// - the plugin points at the source module rather than the published specifier,
//   so `bun run lint` reads the file being edited. `bun test` loads the built
//   `dist/oxlint/plugin.js` instead, which proves the shipped artifact.
// - `recommended` stays last: oxlint applies a later `extends` entry over an
//   earlier one, and only `recommended` marks its correctness rules as `error`.
export default defineConfig({
  extends: [style, correctness, antipattern, recommended],
  jsPlugins: [{ name: PLUGIN_NAME, specifier: "./src/oxlint/plugin.ts" }],
  ignorePatterns: ["dist/**"],
  overrides: [
    {
      // The CLI is the one part of this package that runs inside Effect.
      files: ["src/cli/**"],
      rules: { ...effectNative.rules, "effecttsgo/unstable-api-usage": "off" },
    },
    {
      // The CLI entry point provides the platform layer for the whole process.
      files: ["src/cli/main.ts"],
      rules: { "effecttsgo/strict-effect-provide": "off" },
    },
    {
      // A test builds fixtures on disk with Node APIs, which is the boundary.
      files: ["src/cli/*.test.ts", "src/cli/**/*.test.ts"],
      rules: {
        ...Object.fromEntries(Object.keys(effectNative.rules ?? {}).map((rule) => [rule, "off"])),
        // The test is the entry point for each effect it runs.
        "effecttsgo/strict-effect-provide": "off",
      },
    },
  ],
  rules: {
    ...ruleSeverities,
    // A method read off an object loses its `this`, so the call site throws at
    // runtime instead of failing the typecheck.
    "typescript/unbound-method": "error",
    // A `!`, or a cast the compiler already knows to be true, hides a narrower
    // type that a guard or a decode can keep. Rule tests hold their fixtures as
    // template strings, so neither appears in this package.
    "typescript/no-unnecessary-type-assertion": "error",
    "typescript/no-non-null-assertion": "error",
    // A reusable function that returns `Effect.gen` where `Effect.fn` is due is
    // a lost span. This package has no such function, so the rule can stay at
    // its strict setting without a single finding.
    "effecttsgo/effect-fn-opportunity": "error",
    // Every export here is a plain helper called directly, not a pipe-oriented
    // library API. The same deviation is documented for the two repositories
    // this package was extracted from.
    "effecttsgo/missing-pipeable-signature": "off",
  },
});
