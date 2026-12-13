/**
 * Alias the Effect data modules so they cannot shadow the language.
 *
 * Premise: `Array`, `Record`, `String` and `Number` are both Effect modules and
 * global constructors. `import { Array } from "effect"` shadows the global for
 * the whole module, so a later `Array.isArray` silently becomes a property miss
 * on the Effect module, at runtime, with no type error. The four aliases the
 * guide names — `Arr`, `Rec`, `Str`, `Num` — keep both visible and make the
 * call site say which one it means.
 *
 * These modules are also where the tooling lives that a native call does not
 * have: `Arr.groupBy`, `Str.replaceAll`, `Rec.map`, `Num.clamp`. Importing them
 * is the discovery step, so the rule nudges toward the module rather than away
 * from it.
 */
import { identifierName, nodeAt, nodesAt, stringLiteral } from "../ast.ts";
import { docsUrl } from "../docs-url.ts";
import type { RuleModule } from "../types.ts";

/** The module name each alias avoids, and the alias the guide names. */
const ALIASES: ReadonlyMap<string, string> = new Map([
  ["Array", "Arr"],
  ["Number", "Num"],
  ["Record", "Rec"],
  ["String", "Str"],
]);

export const effectDataModuleAlias: RuleModule = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Import the Effect data modules under their guide aliases (Array as Arr, " +
        "String as Str, Record as Rec, Number as Num) so they cannot shadow the globals.",
      url: docsUrl("effect-data-module-alias"),
    },
  },
  create: (context) => ({
    ImportDeclaration: (node) => {
      if (node.importKind === "type") return;
      if (stringLiteral(nodeAt(node, "source")) !== "effect") return;
      for (const specifier of nodesAt(node, "specifiers")) {
        if (specifier.type !== "ImportSpecifier") continue;
        if (specifier.importKind === "type") continue;
        const imported = identifierName(nodeAt(specifier, "imported"));
        const local = identifierName(nodeAt(specifier, "local")) ?? imported;
        if (imported === undefined || local === undefined) continue;
        const alias = ALIASES.get(imported);
        if (alias === undefined || local !== imported) continue;
        context.report({
          node: specifier,
          message:
            `Import it as \`${imported} as ${alias}\`: \`${imported}\` shadows the global ` +
            `for this module, so a later \`${imported}.…\` call silently reads the Effect ` +
            "module instead of the language's.",
        });
      }
    },
  }),
};
