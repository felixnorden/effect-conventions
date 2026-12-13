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
import {
  identifierName,
  nodeAt,
  nodesAt,
  screamingSnake,
  stringLiteral,
  unwrapExpression,
} from "../ast.ts";
import { docsUrl } from "../docs-url.ts";
import type { Node, RuleModule } from "../types.ts";

/** The `kind` literal of a union arm, when the arm declares one. */
const kindLiteral = (member: Node): string | undefined => {
  if (member.type !== "TSTypeLiteral") return undefined;
  for (const property of nodesAt(member, "members")) {
    if (property.type !== "TSPropertySignature") continue;
    const key = nodeAt(property, "key");
    const keyName = identifierName(key) ?? stringLiteral(key);
    if (keyName !== "kind" || property.optional === true) continue;
    const annotation = nodeAt(nodeAt(property, "typeAnnotation"), "typeAnnotation");
    if (annotation?.type !== "TSLiteralType") return undefined;
    const literal = nodeAt(annotation, "literal");
    return typeof literal?.value === "string" ? literal.value : undefined;
  }
  return undefined;
};

/** True when an initializer is the empty object literal. */
const isEmptyObject = (node: Node | undefined): boolean => {
  const inner = unwrapExpression(node);
  return inner?.type === "ObjectExpression" && nodesAt(inner, "properties").length === 0;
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
    let constInitializers: ReadonlyMap<string, Node | undefined> = new Map();
    return {
      Program: (node) => {
        const initializers = new Map<string, Node | undefined>();
        for (const statement of nodesAt(node, "body")) {
          const declaration =
            statement.type === "VariableDeclaration"
              ? statement
              : statement.type === "ExportNamedDeclaration"
                ? nodeAt(statement, "declaration")
                : undefined;
          if (declaration?.type !== "VariableDeclaration") continue;
          for (const declarator of nodesAt(declaration, "declarations")) {
            const name = identifierName(nodeAt(declarator, "id"));
            if (name !== undefined) initializers.set(name, nodeAt(declarator, "init"));
          }
        }
        constInitializers = initializers;
      },
      TSTypeAliasDeclaration: (node) => {
        if (nodeAt(node, "parent")?.type !== "ExportNamedDeclaration") return;
        const annotation = nodeAt(node, "typeAnnotation");
        if (annotation?.type !== "TSUnionType") return;
        const arms = nodesAt(annotation, "types");
        if (arms.length < 2) return;
        if (!arms.every((arm) => arm.type === "TSTypeLiteral")) return;
        if (!arms.every((arm) => kindLiteral(arm) !== undefined)) return;
        const typeName = identifierName(nodeAt(node, "id")) ?? "";
        const expected = screamingSnake(typeName);
        if (expected === "") return;
        const initializer = constInitializers.get(expected);
        const empty = constInitializers.has(expected) && isEmptyObject(initializer);
        if (constInitializers.has(expected) && !empty) return;
        context.report({
          node,
          message: empty
            ? `\`${expected}\` is an empty object. Give it one constructor per variant, ` +
              "so each payload shape lives in one place."
            : `Add \`const ${expected} = { … }\` beside \`${typeName}\` and build every ` +
              "variant through it, so each payload shape lives in one place. A union that " +
              "crosses a boundary is a Schema instead.",
        });
      },
    };
  },
};
