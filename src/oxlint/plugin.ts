/**
 * The Oxlint JS plugin: one rule per convention whose premise a syntax tree can
 * decide.
 *
 * Every rule is structural, so the plugin runs without a type checker and
 * without `--type-aware`. The type-aware `effecttsgo` rules stay upstream; this
 * plugin owns only what the presets cannot express.
 *
 * The plugin imports no runtime package. Oxlint loads it on every run, and a
 * bundled `effect` would add hundreds of kilobytes to that startup; the rules
 * read the tree with the local helpers in `ast.ts`. `effect` stays in `src/cli`.
 */
import type { Plugin } from "./types.ts";
import { PLUGIN_NAME } from "./rules-only.ts";
import { noByIndexRead } from "./rules/no-by-index-read.ts";
import { effectDataModuleAlias } from "./rules/effect-data-module-alias.ts";
import { inlineServiceShape } from "./rules/inline-service-shape.ts";
import { layerBinding } from "./rules/layer-binding.ts";
import { matchOverSwitch } from "./rules/match-over-switch.ts";
import { namedSpan } from "./rules/named-span.ts";
import { noDeepEffectImport } from "./rules/no-deep-effect-import.ts";
import { noFallbackBesideExhaustive } from "./rules/no-fallback-beside-exhaustive.ts";
import { noOkUnion } from "./rules/no-ok-union.ts";
import { unionConstructor } from "./rules/union-constructor.ts";

/** Every rule the plugin exports, keyed by the name after the package prefix. */
export const rules = {
  "no-by-index-read": noByIndexRead,
  "effect-data-module-alias": effectDataModuleAlias,
  "inline-service-shape": inlineServiceShape,
  "layer-binding": layerBinding,
  "match-over-switch": matchOverSwitch,
  "named-span": namedSpan,
  "no-deep-effect-import": noDeepEffectImport,
  "no-fallback-beside-exhaustive": noFallbackBesideExhaustive,
  "no-ok-union": noOkUnion,
  "union-constructor": unionConstructor,
} satisfies Plugin["rules"];

const plugin: Plugin = { meta: { name: PLUGIN_NAME }, rules };

export default plugin;
