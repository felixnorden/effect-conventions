/**
 * The presets, laid on top of the `@effect/tsgo` presets rather than beside
 * them.
 *
 * Order is load-bearing: oxlint applies a later `extends` entry over an earlier
 * one, and only the upstream `recommended` preset marks its correctness rules
 * as `error`. Moving it earlier downgrades those rules to a warning.
 *
 * What this layer adds, and why:
 * - `effectNative` stays in the stack, and `effectNativeOff` turns the whole
 *   set off for a path that has no Effect runtime. A path with no runtime has
 *   no Effect API to migrate to; listing the rules one at a time at each such
 *   path drifts from the preset.
 * - `effect-fn-opportunity` fails instead of warning: a reusable function that
 *   returns `Effect.gen` where `Effect.fn` is due is a lost span, and a span
 *   cannot be added later without editing every call site.
 * - `missing-pipeable-signature` is off. Every helper these repositories export
 *   is called directly, and `Function.dual` rejects arity 1 while resolving a
 *   short data-first call as data-last, so the rule has no true positive.
 * - the three TypeScript rules fail: a lost `this`, a `!`, and a cast the
 *   compiler already knows to be true each hide a defect the typecheck cannot
 *   report.
 */
import type { OxlintConfig } from "oxlint";

import {
  ignorePatterns,
  jsPlugins,
  PLUGIN_SPECIFIER,
  ruleId,
  ruleSeverities,
} from "./rules-only.ts";
import { loadUpstreamPresets } from "./upstream.ts";

/** Re-exported so one import gives a consumer the presets and the plugin path. */
export { ignorePatterns, jsPlugins, PLUGIN_SPECIFIER, ruleId, ruleSeverities };

// The peer is optional, and the rules-only entry must work without it, so the
// import is guarded: a missing package names the fix instead of failing with
// `ERR_MODULE_NOT_FOUND` from inside this file.
const {
  antipattern,
  correctness,
  effectNative,
  recommended: effectRecommended,
  strict: effectStrict,
  style,
} = await loadUpstreamPresets(() => import("@effect/tsgo/oxlint-presets"));

/**
 * Every rule the `effectNative` preset holds, switched off.
 *
 * A path that runs outside any Effect runtime — repository tooling, a package
 * with no `effect` dependency, a test that reads a fixture — imports this map
 * in one override. It is derived from the preset, so a rule added upstream
 * arrives here without an edit.
 */
const nativeRules: NonNullable<OxlintConfig["rules"]> = effectNative.rules ?? {};

export const effectNativeOff: NonNullable<OxlintConfig["rules"]> = Object.fromEntries(
  Object.keys(nativeRules).map((rule) => [rule, "off"]),
);

/**
 * Every rule the four upstream presets enable, at `error`.
 *
 * The upstream `strict` preset promotes the rules it lists, but that list is
 * "every diagnostic on by default", which excludes the opt-in style rules
 * (`deterministic-keys`, `prefer-barrel-import`, …) and the whole
 * `effectNative` set. A consumer that asked for no warnings gets errors for all
 * of them here, rather than discovering the warnings at their own gate.
 */
const upstreamRulesAtError: NonNullable<OxlintConfig["rules"]> = Object.fromEntries(
  [style, correctness, antipattern, effectNative]
    .flatMap((preset) => Object.keys(preset.rules ?? {}))
    .map((rule) => [rule, "error"]),
);

/** The rules both presets set, with the reason for each above. */
const baselineRules: NonNullable<OxlintConfig["rules"]> = {
  "typescript/unbound-method": "error",
  "typescript/no-unnecessary-type-assertion": "error",
  "typescript/no-non-null-assertion": "error",
  "effecttsgo/effect-fn-opportunity": "error",
};

/**
 * Upstream rules this package turns off on purpose.
 *
 * Every entry is a deviation from the upstream presets, so
 * `docs/overrides.md` records the reason next to it.
 */
const offRules: NonNullable<OxlintConfig["rules"]> = {
  // v3-only rules: they cannot fire in a v4 project.
  "effecttsgo/schema-union-of-literals": "off",
  "effecttsgo/missing-effect-service-dependency": "off",
  // The inverse of this package's import convention.
  "effecttsgo/prefer-barrel-import": "off",
  "effecttsgo/prefer-namespace-import": "off",
  // No true positive in a library of directly called helpers.
  "effecttsgo/missing-pipeable-signature": "off",
};

/**
 * A test may dispatch on a fixture with a `switch`, and it may assert on a
 * fixture it just built with `!`. The rules protect the production branch and
 * the production guard, so both hold off in a test.
 */
const testRelaxation: NonNullable<OxlintConfig["overrides"]>[number] = {
  files: ["**/*.test.ts", "**/*.test.tsx", "**/*.spec.ts"],
  rules: {
    [ruleId("match-over-switch")]: "off",
    "typescript/no-unnecessary-type-assertion": "off",
    "typescript/no-non-null-assertion": "off",
  },
};

/** Our rules at error, for the strict preset. */
const strictRuleSeverities: NonNullable<OxlintConfig["rules"]> = Object.fromEntries(
  Object.keys(ruleSeverities).map((rule) => [rule, "error"]),
);

/**
 * The default: the four Effect presets in their upstream order, plus the
 * conventions this package owns.
 */
export const recommended: OxlintConfig = {
  extends: [style, correctness, antipattern, effectNative, effectRecommended],
  jsPlugins,
  rules: { ...ruleSeverities, ...baselineRules, ...offRules },
  overrides: [testRelaxation],
};

/**
 * The same stack with every Effect and convention rule at `error`.
 *
 * The upstream `strict` preset is not a superset of the other four: it omits
 * the opt-in style rules (`deterministic-keys`, `prefer-barrel-import`, …). The
 * earlier entries therefore stay, and `strict` goes last so its `error`
 * severities win over their warnings.
 */
export const strict: OxlintConfig = {
  extends: [style, correctness, antipattern, effectNative, effectStrict],
  jsPlugins,
  rules: {
    ...strictRuleSeverities,
    ...upstreamRulesAtError,
    ...baselineRules,
    ...offRules,
  },
  overrides: [testRelaxation],
};

/** Everything this module exports, for a consumer that composes its own. */
export const presets = { recommended, strict, effectNativeOff, ruleSeverities };
