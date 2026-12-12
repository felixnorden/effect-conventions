/**
 * An `{ ok: true } | { ok: false }` union is a hand-written `Result`.
 *
 * Premise: Effect already models "a step that succeeds with a value or refuses"
 * as `Result.Result<Value, Failure>`, and the library carries the narrowing
 * (`Result.isSuccess`), the constructors (`Result.succeed`, `Result.fail`) and
 * the combinators. A local `ok` union re-derives one of them, badly: no
 * combinators, no `Match` support, and every call site writes its own guard.
 */
import { booleanLiteral, nodeAt, nodesAt } from "../ast.ts";
import { docsUrl } from "../docs-url.ts";
import type { Node, RuleModule } from "../types.ts";

const MESSAGE =
  "An { ok: true } | { ok: false } union is Result: return " +
  "Result.Result<Value, Failure> and narrow with Result.isSuccess or Result.isFailure.";

/** The member's property signature, when it is one with that name. */
const propertyNamed = (member: Node, name: string): Node | undefined => {
  if (member.type !== "TSPropertySignature") return undefined;
  const key = nodeAt(member, "key");
  if (key?.type !== "Identifier" || key.name !== name) return undefined;
  return member;
};

/** True when the member is an `ok: true` or `ok: false` property. */
const isOkFlag = (member: Node): boolean => {
  const signature = propertyNamed(member, "ok");
  if (signature === undefined) return false;
  const annotation = nodeAt(nodeAt(signature, "typeAnnotation"), "typeAnnotation");
  if (annotation?.type !== "TSLiteralType") return false;
  return booleanLiteral(nodeAt(annotation, "literal")) !== undefined;
};

/** True when a union arm is a type literal that carries an `ok` flag. */
const isOkArm = (member: Node): boolean =>
  member.type === "TSTypeLiteral" && nodesAt(member, "members").some(isOkFlag);

/** True when every arm is an `ok` type literal, so the union is a `Result`. */
const isOkUnion = (union: Node): boolean => {
  if (union.type !== "TSUnionType") return false;
  const arms = nodesAt(union, "types").filter((member) => member.type === "TSTypeLiteral");
  return arms.length >= 2 && arms.every(isOkArm);
};

export const noOkUnion: RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "An { ok: true } | { ok: false } union is Result: model the outcome with " +
        "Result.Result<Value, Failure> instead.",
      url: docsUrl("no-ok-union"),
    },
  },
  create: (context) => ({
    // An alias is reported at the alias, so the message names the declaration.
    // Any other union is reported where it is written: a return type, a
    // parameter, or a property.
    TSTypeAliasDeclaration: (node) => {
      const annotation = nodeAt(node, "typeAnnotation");
      if (annotation === undefined || !isOkUnion(annotation)) return;
      context.report({ node, message: MESSAGE });
    },
    TSUnionType: (node) => {
      if (nodeAt(node, "parent")?.type === "TSTypeAliasDeclaration") return;
      if (!isOkUnion(node)) return;
      context.report({ node, message: MESSAGE });
    },
  }),
};
