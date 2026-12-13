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
import type { Node, RuleModule } from "../types.ts";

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

/** The extensions a bundler may add to a deep module path. */
const MODULE_EXTENSION = /\.(?:c|m)?(?:j|t)s$/;

/** The stable module a source specifier names, when it names one. */
const stableModule = (
  source: Node | undefined,
): { specifier: string; module: string } | undefined => {
  const specifier = stringLiteral(source);
  if (specifier === undefined || !specifier.startsWith("effect/")) return undefined;
  const module = specifier.slice("effect/".length).replace(MODULE_EXTENSION, "");
  return STABLE_EFFECT_MODULES.has(module) ? { specifier, module } : undefined;
};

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
  create: (context) => {
    const checkSource =
      (verb: "Import" | "Re-export") =>
      (node: Node): void => {
        const found = stableModule(nodeAt(node, "source"));
        if (found === undefined) return;
        context.report({
          node,
          message:
            `${verb} ${found.module} from "effect" instead of "${found.specifier}": ` +
            `\`import { ${found.module} } from "effect"\` and reach its members as ` +
            `\`${found.module}.<member>\`. The root export is stable; the internal path is not.`,
        });
      };

    return {
      ImportDeclaration: checkSource("Import"),
      ExportNamedDeclaration: checkSource("Re-export"),
      ExportAllDeclaration: checkSource("Re-export"),
      ImportExpression: checkSource("Import"),
    };
  },
};
