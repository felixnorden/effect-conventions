/**
 * The service shape lives in the type parameter, written inline.
 *
 * Premise: a service's contract is `Tag["Service"]`, so the shape belongs where
 * the tag declares it. A separate `…Service` or `…Shape` interface adds a
 * second name for one concept, and it invites a `…Shape` that no tag owns. The
 * inline literal also keeps the method set and the layer in one screen.
 *
 * A named interface is still right for a value a service carries or returns:
 * `LogSink`, `ChromePort`. This rule reports only the shape argument of
 * `Context.Service` and `Context.Tag`.
 */
import { calledName, nodeAt, nodesAt, typeArguments } from "../ast.ts";
import { docsUrl } from "../docs-url.ts";
import type { Node, RuleModule } from "../types.ts";

/** The tag constructors whose second type parameter is the service shape. */
const TAG_CALLS = new Set(["Context.Service", "Context.Tag"]);

/** True when the type is an inline object literal, which is the convention. */
const isInlineShape = (node: Node | undefined): boolean =>
  node !== undefined && (node.type === "TSTypeLiteral" || node.type === "TSMappedType");

const MESSAGE =
  "The service shape lives in the type parameter: write it inline as an object " +
  "type literal. A named interface is for a value the service carries or " +
  "returns, and a second name for the service shape drifts from the tag.";

export const inlineServiceShape: RuleModule = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Declare a service shape inline in the Context.Service or Context.Tag type " +
        "parameter, not as a named interface.",
      url: docsUrl("inline-service-shape"),
    },
  },
  create: (context) => {
    const checkClass = (node: Node): void => {
      // `Context.Service<Self, Shape>()("key")` and
      // `Context.Tag("key")<Self, Shape>()` both put the shape second; the
      // function forms put it first and have arguments on the same call.
      const chain: Node[] = [];
      let current = nodeAt(node, "superClass");
      while (current?.type === "CallExpression") {
        chain.push(current);
        current = nodeAt(current, "callee");
      }
      const base = calledName(nodeAt(node, "superClass"));
      if (base === undefined || !TAG_CALLS.has(base)) return;
      for (const call of chain) {
        const params = typeArguments(call);
        const shape = params.length === 2 ? params[1] : params.length === 1 ? params[0] : undefined;
        if (shape === undefined || isInlineShape(shape)) continue;
        // One type argument on a call with no arguments is the `Self` of the
        // class-style tag, where the shape defaults to the class itself.
        if (params.length === 1 && nodesAt(call, "arguments").length === 0) continue;
        context.report({ node: call, message: MESSAGE });
        return;
      }
    };

    return {
      ClassDeclaration: checkClass,
      ClassExpression: checkClass,
      // `const Store = Context.Service<Shape>("key")`.
      VariableDeclarator: (node) => {
        const initializer = nodeAt(node, "init");
        const base = calledName(initializer);
        if (base === undefined || !TAG_CALLS.has(base)) return;
        const params = typeArguments(initializer);
        if (params.length !== 1) return;
        const shape = params[0];
        if (shape === undefined || isInlineShape(shape)) return;
        context.report({ node: initializer ?? node, message: MESSAGE });
      },
    };
  },
};
