/**
 * Never put a fallback arm beside `Match.exhaustive`.
 *
 * Premise: the two arms promise opposite things. `Match.exhaustive` fails the
 * typecheck when a variant has no arm; `Match.orElse` and `Match.otherwise`
 * answer for every variant that reached them, including the one added
 * tomorrow. Together, the fallback takes the new variant first, so the
 * exhaustive check compiles and the new case runs the wrong branch — the exact
 * failure `Match` was adopted to prevent.
 *
 * A fallback belongs in a chain that is open by design: a prefix test, or a
 * lookup whose type is not a closed union. Those chains have no
 * `Match.exhaustive`, so this rule stays silent.
 */
import { identifierName, memberPropertyName, nodeAt, nodesAt } from "../ast.ts";
import { docsUrl } from "../docs-url.ts";
import type { Node, RuleModule } from "../types.ts";

/** Fallback combinators that answer for the variants left over. */
const FALLBACK_ARMS = new Set(["orElse", "otherwise"]);

/** True when the node is `Match.<name>`, with or without a call. */
const isMatchMember = (node: Node | undefined, name: (value: string) => boolean): boolean => {
  if (node?.type !== "MemberExpression") return false;
  if (identifierName(nodeAt(node, "object")) !== "Match") return false;
  const property = memberPropertyName(node);
  return property !== undefined && name(property);
};

/** True when the pipe argument is a fallback combinator, called or referenced. */
const isFallbackArm = (node: Node | undefined): boolean =>
  isMatchMember(node, (name) => FALLBACK_ARMS.has(name)) ||
  isMatchMember(nodeAt(node, "callee"), (name) => FALLBACK_ARMS.has(name));

export const noFallbackBesideExhaustive: RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "A Match chain ends with Match.exhaustive or with a fallback arm, never both: " +
        "the fallback swallows the variant the exhaustive check exists to catch.",
      url: docsUrl("no-fallback-beside-exhaustive"),
    },
  },
  create: (context) => ({
    CallExpression: (node) => {
      const callee = nodeAt(node, "callee");
      if (memberPropertyName(callee) !== "pipe") return;
      const arms = nodesAt(node, "arguments");
      const exhaustive = arms.some((arm) => isMatchMember(arm, (name) => name === "exhaustive"));
      if (!exhaustive) return;
      if (!arms.some(isFallbackArm)) return;
      context.report({
        node,
        message:
          "`Match.exhaustive` and `Match.orElse`/`Match.otherwise` do opposite jobs: the " +
          "fallback takes the next variant first, so the exhaustive check compiles and the " +
          "new case runs the wrong arm. End a closed union with `Match.exhaustive` alone.",
      });
    },
  }),
};
