/**
 * Read a parallel array through `at(values, index)`.
 *
 * Premise: `noUncheckedIndexedAccess` types every `values[index]` as possibly
 * missing, even when the same walk built the two arrays together. A `??`
 * default then hides a broken pairing, and a `!` asserts a fact the compiler
 * refuses to check. Name the array `…ByIndex` so the pairing is visible, and
 * read it with `at`, which throws on an index the array does not hold.
 *
 * The rule reads names, not types, so it holds without a type checker: any
 * computed read of a binding named `byIndex` or `…ByIndex` is reported, except
 * a write, which is how the walk builds the array in the first place.
 */
import { identifierName, memberPropertyName, nodeAt } from "../ast.ts";
import { docsUrl } from "../docs-url.ts";
import type { Node, RuleModule } from "../types.ts";

/** True when the name is a parallel array's: `byIndex` or `…ByIndex`. */
const isByIndexName = (name: string | undefined): boolean =>
  name !== undefined && (name === "byIndex" || name.endsWith("ByIndex"));

/**
 * True when the object is a parallel array the walk built: it is named for the
 * name it carries, `…ByIndex`, or it is a `byIndex` field of one.
 */
const isByIndexArray = (node: Node | undefined): boolean => {
  if (node?.type === "Identifier") return isByIndexName(identifierName(node));
  if (node?.type === "MemberExpression") return isByIndexName(memberPropertyName(node));
  return false;
};

/** True when the member expression is the target of a write, not a read. */
const isWriteTarget = (node: Node): boolean => {
  const parent = nodeAt(node, "parent");
  if (parent?.type === "AssignmentExpression" && parent.left === node) return true;
  return parent?.type === "UpdateExpression" && parent.argument === node;
};

export const noByIndexRead: RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "A `…ByIndex` array is paired with another array from the same walk: read it with " +
        "`at(values, index)`, not with a direct read whose `??` default hides a broken pairing.",
      url: docsUrl("no-by-index-read"),
    },
  },
  create: (context) => ({
    MemberExpression: (node) => {
      if (node.computed !== true) return;
      if (!isByIndexArray(nodeAt(node, "object"))) return;
      if (isWriteTarget(node)) return;
      context.report({
        node,
        message:
          "A `…ByIndex` array is paired with another array from the same walk: read it with " +
          "`at(values, index)`, which throws on a broken invariant. A direct read types as " +
          "possibly missing, and a `??` default hides that.",
      });
    },
  }),
};
