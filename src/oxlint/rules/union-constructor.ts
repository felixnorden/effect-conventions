/**
 * One constructor per variant.
 *
 * Premise: an in-memory union of `kind` arms describes a domain, and each arm
 * has a payload shape. When the literals are written at every construction
 * site, one site eventually omits a field or renames one, and the type error
 * appears far from the edit. A single constructor object next to the type keeps
 * each payload shape in one place, so a change to the union is one change.
 *
 * The expected name is the type in screaming snake case: `SettleDecision`
 * needs `SETTLE_DECISION`. A union that crosses a boundary is a `Schema`
 * instead, which decodes and encodes; a `Schema` union is not reported here.
 */
import { identifierName, nodeAt, nodesAt, screamingSnake, topLevelConstNames } from "../ast.ts";
import { docsUrl } from "../docs-url.ts";
import type { Node, RuleModule } from "../types.ts";

/** The `kind` literal of a union arm, when the arm declares one. */
const kindLiteral = (member: Node): string | undefined => {
  if (member.type !== "TSTypeLiteral") return undefined;
  for (const property of nodesAt(member, "members")) {
    if (property.type !== "TSPropertySignature") continue;
    if (identifierName(nodeAt(property, "key")) !== "kind") continue;
    const annotation = nodeAt(nodeAt(property, "typeAnnotation"), "typeAnnotation");
    if (annotation?.type !== "TSLiteralType") return undefined;
    const literal = nodeAt(annotation, "literal");
    return typeof literal?.value === "string" ? literal.value : undefined;
  }
  return undefined;
};

export const unionConstructor: RuleModule = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "An exported union of `kind` arms declares one constructor object named after " +
        "the type, so each payload is built in one place.",
      url: docsUrl("union-constructor"),
    },
  },
  create: (context) => {
    let constNames: readonly string[] = [];
    return {
      Program: (node) => {
        constNames = topLevelConstNames(node);
      },
      TSTypeAliasDeclaration: (node) => {
        if (nodeAt(node, "parent")?.type !== "ExportNamedDeclaration") return;
        const annotation = nodeAt(node, "typeAnnotation");
        if (annotation?.type !== "TSUnionType") return;
        const arms = nodesAt(annotation, "types").filter(
          (member) => member.type === "TSTypeLiteral",
        );
        if (arms.length < 2) return;
        if (!arms.every((arm) => kindLiteral(arm) !== undefined)) return;
        const typeName = identifierName(nodeAt(node, "id")) ?? "";
        const expected = screamingSnake(typeName);
        if (expected === "" || constNames.includes(expected)) return;
        context.report({
          node,
          message:
            `Add \`const ${expected} = { … }\` beside \`${typeName}\` and build every ` +
            "variant through it, so each payload shape lives in one place. A union that " +
            "crosses a boundary is a Schema instead.",
        });
      },
    };
  },
};
