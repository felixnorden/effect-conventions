/**
 * The rules-only fragment: the plugin, plus one severity per rule.
 *
 * This module imports nothing, so a repository that composes its own presets
 * can take the rules without taking `@effect/tsgo`, which the full presets in
 * `./presets.ts` need.
 */
import type { OxlintConfig } from "oxlint";

/**
 * The plugin name, which is also the rule prefix. It is the package name, so a
 * rule id in a config or in lint output names the package that owns it, and a
 * repository's own local plugin cannot collide with it.
 */
export const PLUGIN_NAME = "@ftrdotdev/effect-conventions";

/** The full rule id, for a config or a suppression comment. */
export const ruleId = (name: string): string => `${PLUGIN_NAME}/${name}`;

/**
 * The published specifier of the plugin module. It must match the `exports`
 * entry in `package.json`; a test asserts it.
 */
export const PLUGIN_SPECIFIER = "@ftrdotdev/effect-conventions/oxlint/plugin";

/** How Oxlint finds the plugin, resolved from the consumer's `node_modules`. */
export const jsPlugins: NonNullable<OxlintConfig["jsPlugins"]> = [
  { name: PLUGIN_NAME, specifier: PLUGIN_SPECIFIER },
];

/**
 * One severity per rule: every rule warns in `recommended`, and `strict`
 * raises all ten to `error`.
 *
 * The gate still fails on a warning, because `init` writes `--deny-warnings`.
 * The split matches the upstream presets: `recommended` is the readable
 * default, `strict` is the gate.
 */
export const ruleSeverities: NonNullable<OxlintConfig["rules"]> = {
  [ruleId("no-by-index-read")]: "warn",
  [ruleId("effect-data-module-alias")]: "warn",
  [ruleId("inline-service-shape")]: "warn",
  [ruleId("layer-binding")]: "warn",
  [ruleId("match-over-switch")]: "warn",
  [ruleId("named-span")]: "warn",
  [ruleId("no-deep-effect-import")]: "warn",
  [ruleId("no-fallback-beside-exhaustive")]: "warn",
  [ruleId("no-ok-union")]: "warn",
  [ruleId("union-constructor")]: "warn",
};

/**
 * Paths no repository should lint.
 *
 * Oxlint does not merge `ignorePatterns` through `extends`, so a preset cannot
 * carry them: `init` writes this list into the root config, where it applies.
 * The lint script also passes `--ignore-pattern "node_modules/**"`, because
 * walking `node_modules` finds a dependency's own `oxlint.config.ts` and
 * registers the same plugin twice.
 */
export const ignorePatterns: NonNullable<OxlintConfig["ignorePatterns"]> = [
  "node_modules/**",
  "**/node_modules/**",
  "**/dist/**",
  "**/coverage/**",
];

/** The plugin and its severities, ready to spread into a config. */
export const rulesOnly: OxlintConfig = {
  ignorePatterns,
  jsPlugins,
  rules: ruleSeverities,
};
