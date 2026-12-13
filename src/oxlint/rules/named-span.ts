/**
 * `Effect.fn` takes a span name.
 *
 * Premise: a span exists to be read in a trace, and `Effect.fn` is the only
 * place a service method gets one. An unnamed `Effect.fn` still traces, under a
 * generated name that says nothing about the service or the method, so the one
 * thing the wrapper was for is lost. `Effect.fn("Service.method")` is the shape
 * the guide names, and it matches the identifier on the trace timeline.
 *
 * A helper inside a method uses `Effect.fnUntraced`, which is deliberately
 * unnamed: it belongs to its caller's span. That constructor is exempt.
 */
import {
  identifierName,
  memberPropertyName,
  nodeAt,
  nodesAt,
  stringLiteral,
  unwrapExpression,
} from "../ast.ts";
import { docsUrl } from "../docs-url.ts";
import type { Node, RuleModule } from "../types.ts";

/** True when the argument names a span: a string, or a template literal. */
const namesSpan = (node: Node | undefined): boolean => {
  const inner = unwrapExpression(node);
  return (
    inner !== undefined && (stringLiteral(inner) !== undefined || inner.type === "TemplateLiteral")
  );
};

export const namedSpan: RuleModule = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        'Name every Effect.fn span: `Effect.fn("Service.method")`. An unnamed span ' +
        "traces a name that says nothing about the service or the method.",
      url: docsUrl("named-span"),
    },
  },
  create: (context) => ({
    CallExpression: (node) => {
      const callee = nodeAt(node, "callee");
      if (callee?.type !== "MemberExpression") return;
      if (memberPropertyName(callee) !== "fn") return;
      if (identifierName(nodeAt(callee, "object")) !== "Effect") return;
      const first = nodesAt(node, "arguments")[0];
      if (namesSpan(first)) return;
      context.report({
        node,
        message:
          'Name the span: `Effect.fn("Service.method")(…)`. Use `Effect.fnUntraced` for ' +
          "a helper inside a method, which belongs to its caller's span.",
      });
    },
  }),
};
