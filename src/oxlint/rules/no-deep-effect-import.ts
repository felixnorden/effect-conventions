/**
 * Import a stable Effect module from the `effect` root.
 *
 * Premise: `import { Result } from "effect"` gives one name for the module and
 * one name for its type, so `Result.Result<A, E>` follows the same rule as
 * `Effect.Effect<A, E, R>`. A deep import (`effect/Result`) splits that, and it
 * silently follows whatever the package's internal layout is. Modules the root
 * does not export — `effect/FileSystem`, `effect/Path`, `effect/Arbitrary` —
 * stay deep by design; `effecttsgo/unstable-api-usage` tracks those.
 *
 * Upstream `effecttsgo/prefer-barrel-import` can express part of this, but only
 * by reporting every submodule of a configured package, which would also flag
 * the unstable paths this convention keeps. Setting `barrelImportPackages` to
 * `effect` therefore contradicts the guide; do not set it.
 */
import { nodeAt, stringLiteral } from "../ast.ts";
import { docsUrl } from "../docs-url.ts";
import type { RuleModule } from "../types.ts";

/** Modules the `effect` root exports, so a deep path means drift. */
const STABLE_EFFECT_MODULES = new Set([
  "Array",
  "Effect",
  "Match",
  "Number",
  "Option",
  "Order",
  "Record",
  "Result",
  "Schema",
  "String",
]);

export const noDeepEffectImport: RuleModule = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Import Result, Option, Effect, Schema, Match and the data modules through the " +
        "`effect` root namespace, not from `effect/Result` and its neighbours.",
      url: docsUrl("no-deep-effect-import"),
    },
  },
  create: (context) => ({
    ImportDeclaration: (node) => {
      const specifier = stringLiteral(nodeAt(node, "source"));
      if (specifier === undefined || !specifier.startsWith("effect/")) return;
      const module = specifier.slice("effect/".length);
      if (!STABLE_EFFECT_MODULES.has(module)) return;
      context.report({
        node,
        message:
          `Import ${module} from "effect" instead of "${specifier}": ` +
          `\`import { ${module} } from "effect"\` and reach its members as \`${module}.<member>\`. ` +
          "The root export is stable; the internal path is not.",
      });
    },
  }),
};
