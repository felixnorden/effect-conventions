/**
 * A layer is a module-level binding named `<Service>Layer`, and never a static
 * member of the service class.
 *
 * Premise: a `static` member is part of the class value, so a bundler that
 * imports the service for one method carries every layer the class holds. A
 * module-level binding is tree-shakeable, and its name says which service it
 * binds without repeating the class name at every call site.
 *
 * | You need                        | Name it                 |
 * | ------------------------------- | ----------------------- |
 * | A layer that never varies       | `<Service>Layer`        |
 * | A layer that takes arguments    | `<Service>Layer(args)`  |
 * | A binding for tests             | `<Service>TestLayer`    |
 * | A second way to bind a service  | `<Service><Source>Layer`|
 *
 * A variant word such as `Live`, `Impl`, `Default`, `Fake` or `Mock` says
 * nothing the four shapes above do not, so the rule rejects it. `Test` is the
 * one accepted variant, and only as the word before `Layer`.
 *
 * Upstream ships the same idea as `effecttsgo/no-static-layer-on-service`
 * (`Style`, still off by default and not yet in a preset). When that rule
 * reaches the presets this package pins, drop the static check here and enable
 * the upstream rule; until then this rule is the only owner.
 */
import {
  calledName,
  heritageMemberName,
  identifierName,
  memberPropertyName,
  nodeAt,
  nodesAt,
  stringLiteral,
  unwrapExpression,
} from "../ast.ts";
import { docsUrl } from "../docs-url.ts";
import type { Node, RuleModule } from "../types.ts";

/** `Layer.Layer<…>` as a qualified name. */
const qualifiedName = (node: Node | undefined): string | undefined => {
  if (node === undefined) return undefined;
  const direct = identifierName(node);
  if (direct !== undefined) return direct;
  if (node.type !== "TSQualifiedName") return undefined;
  const left = qualifiedName(nodeAt(node, "left"));
  const right = identifierName(nodeAt(node, "right"));
  return left === undefined || right === undefined ? undefined : `${left}.${right}`;
};

/** True when the type annotation is `Layer.Layer<…>`. */
const isLayerType = (node: Node | undefined): boolean => {
  if (node?.type !== "TSTypeReference") return false;
  return qualifiedName(nodeAt(node, "typeName")) === "Layer.Layer";
};

/** True when the call is `this.toLayer(…)`, the service class's layer builder. */
const isThisToLayerCall = (node: Node | undefined): boolean => {
  if (node?.type !== "CallExpression") return false;
  const callee = nodeAt(node, "callee");
  return (
    callee?.type === "MemberExpression" &&
    nodeAt(callee, "object")?.type === "ThisExpression" &&
    memberPropertyName(callee) === "toLayer"
  );
};

/** True when the call is a module's `.layer(…)` constructor. */
const isLayerConstructorCall = (node: Node | undefined): boolean => {
  if (node?.type !== "CallExpression") return false;
  return memberPropertyName(nodeAt(node, "callee")) === "layer";
};

/** True when the expression builds, provides, or chains a `Layer` value. */
const isLayerCall = (node: Node | undefined): boolean => {
  const inner = unwrapExpression(node);
  if (inner === undefined) return false;
  if (inner !== node) return isLayerCall(inner);
  if (inner.type === "ConditionalExpression") {
    return isLayerCall(nodeAt(inner, "consequent")) || isLayerCall(nodeAt(inner, "alternate"));
  }
  if (inner.type !== "CallExpression") return false;
  if (isThisToLayerCall(inner) || isLayerConstructorCall(inner)) return true;
  const name = calledName(inner);
  if (name !== undefined && name.startsWith("Layer.")) return true;
  // `Layer.succeed(…).pipe(…)`, `ConfigProvider.layer(…).pipe(…)` and their
  // neighbours.
  const callee = nodeAt(inner, "callee");
  if (callee?.type === "MemberExpression" && isLayerCall(nodeAt(callee, "object"))) {
    return true;
  }
  // `pipe(Layer.succeed(…), …)` is the one call that builds a layer from its
  // arguments. Other calls may merely take a layer, as `Effect.provide` does.
  return identifierName(callee) === "pipe" && nodesAt(inner, "arguments").some(isLayerCall);
};

/** The type a `x: T` annotation wraps, when the annotation is present. */
const annotationType = (node: Node | undefined): Node | undefined =>
  nodeAt(nodeAt(node, "typeAnnotation"), "typeAnnotation");

/** The declared return type of a function, method or arrow. */
const returnType = (node: Node | undefined): Node | undefined =>
  nodeAt(nodeAt(node, "returnType"), "typeAnnotation");

/** The annotation on a declarator's identifier: `const x: T = …`. */
const identifierType = (node: Node | undefined): Node | undefined =>
  annotationType(nodeAt(node, "id"));

const FUNCTION_NODES = new Set([
  "ArrowFunctionExpression",
  "FunctionDeclaration",
  "FunctionExpression",
]);

/** True when the function is a layer factory: it returns a `Layer` value. */
const returnsLayer = (node: Node | undefined): boolean => {
  if (node === undefined || !FUNCTION_NODES.has(node.type)) return false;
  if (isLayerType(returnType(node))) return true;
  const body = nodeAt(node, "body");
  if (body === undefined) return false;
  if (body.type !== "BlockStatement") return isLayerCall(body);
  return nodesAt(body, "body").some(
    (statement) =>
      statement.type === "ReturnStatement" && isLayerCall(nodeAt(statement, "argument")),
  );
};

/** True when the declarator holds a `Layer`, however it is written. */
const declaresLayer = (node: Node, initializer: Node | undefined): boolean =>
  isLayerType(identifierType(node)) || isLayerCall(initializer) || returnsLayer(initializer);

/** `<Service>Layer`, with a capital first letter and the `Layer` suffix. */
const LAYER_NAME = /^[A-Z][A-Za-z0-9]*Layer$/;

/** Variant words that hide the shape wherever they appear. */
const ALWAYS_VARIANTS = ["Fake", "Mock", "Default", "Prod", "Live", "Impl", "Stub"];

/** Variant words that hide the shape at an edge, but can start a source phrase. */
const EDGE_VARIANTS = ["With", "Use", "Make"];

/** Split a PascalCase stem into words: `MentionResolverOffline` and `HTTPServer`. */
const wordsOfStem = (stem: string): readonly string[] =>
  stem
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(" ");

/** True when the name is not one of the four layer shapes. */
const isVariantLayerName = (name: string): boolean => {
  if (!LAYER_NAME.test(name)) return true;
  const words = wordsOfStem(name.slice(0, -"Layer".length));
  const testIndex = words.indexOf("Test");
  // `Test` is the one accepted variant, and only as the final word after a
  // service stem. `TestLayer` alone has no service.
  if (testIndex !== -1 && (testIndex !== words.length - 1 || words.length === 1)) return true;
  if (ALWAYS_VARIANTS.some((word) => words.includes(word))) return true;
  const first = words[0];
  const last = words[words.length - 1];
  return (
    (first !== undefined && EDGE_VARIANTS.includes(first)) ||
    (last !== undefined && EDGE_VARIANTS.includes(last))
  );
};

/** Node types that wrap a top-level declaration without changing its scope. */
const MODULE_WRAPPERS = new Set([
  "VariableDeclaration",
  "ExportNamedDeclaration",
  "ExportDefaultDeclaration",
]);

/** True when a declarator or function is a module-level binding. */
const isModuleLevel = (node: Node): boolean => {
  let current = nodeAt(node, "parent");
  while (current !== undefined && MODULE_WRAPPERS.has(current.type)) {
    current = nodeAt(current, "parent");
  }
  return current?.type === "Program";
};

const namingMessage = (name: string): string =>
  `A layer is named \`<Service>Layer\`, \`<Service>Layer(args)\`, ` +
  `\`<Service><Source>Layer\`, or \`<Service>TestLayer\`; \`${name}\` is none of them, ` +
  "so the name no longer says which service it binds.";

const staticMessage = (name: string, className: string): string =>
  `\`static ${name}\` ships with every import of \`${className}\` and cannot be ` +
  `tree-shaken. Move it to module scope as \`export const ${className}Layer\` ` +
  `(or \`${className}TestLayer\` for the test binding).`;

/** The class name a heritage clause declares, when it is a service tag. */
const serviceClassName = (node: Node): string | undefined => {
  if (node.type !== "ClassDeclaration" && node.type !== "ClassExpression") return undefined;
  const member = heritageMemberName(nodeAt(node, "superClass"));
  if (member !== "Service" && member !== "Tag") return undefined;
  const declared = identifierName(nodeAt(node, "id"));
  if (declared !== undefined) return declared;
  let parent = nodeAt(node, "parent");
  while (
    parent !== undefined &&
    (parent.type === "TSAsExpression" ||
      parent.type === "TSSatisfiesExpression" ||
      parent.type === "TSNonNullExpression" ||
      parent.type === "TSTypeAssertion" ||
      parent.type === "ParenthesizedExpression")
  ) {
    parent = nodeAt(parent, "parent");
  }
  if (parent?.type === "VariableDeclarator") return identifierName(nodeAt(parent, "id"));
  if (parent?.type === "Property") {
    const key = nodeAt(parent, "key");
    return identifierName(key) ?? stringLiteral(key);
  }
  return "Service";
};

export const layerBinding: RuleModule = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "A layer is a module-level <Service>Layer, <Service>Layer(args), " +
        "<Service><Source>Layer, or <Service>TestLayer, never a static member of the service class.",
      url: docsUrl("layer-binding"),
    },
  },
  create: (context) => {
    /** Report one static layer member, if the class holds one. */
    const checkStaticMembers = (node: Node, className: string): void => {
      for (const member of nodesAt(nodeAt(node, "body"), "body")) {
        if (member.static !== true) continue;
        const key = nodeAt(member, "key");
        const name =
          identifierName(key) ??
          (key?.type === "PrivateIdentifier" && typeof key.name === "string"
            ? key.name
            : undefined);
        if (name === undefined) continue;
        const value = nodeAt(member, "value");
        const isLayer =
          isLayerType(annotationType(member)) ||
          isLayerType(returnType(value)) ||
          isLayerCall(value) ||
          returnsLayer(value);
        if (!isLayer) continue;
        context.report({ node: member, message: staticMessage(name, className) });
      }
    };

    /** Report a module-level layer binding whose name is not one of the four. */
    const checkBinding = (
      name: string | undefined,
      node: Node,
      initializer: Node | undefined,
    ): void => {
      if (name === undefined) return;
      if (!declaresLayer(node, initializer)) return;
      if (!isVariantLayerName(name)) return;
      context.report({ node, message: namingMessage(name) });
    };

    return {
      ClassDeclaration: (node) => {
        const className = serviceClassName(node);
        if (className === undefined) return;
        checkStaticMembers(node, className);
      },
      ClassExpression: (node) => {
        const className = serviceClassName(node);
        if (className === undefined) return;
        checkStaticMembers(node, className);
      },
      // `const AcmeLayer = Layer.succeed(…)` and `const acme = (x) => Layer.effect(…)`.
      VariableDeclarator: (node) => {
        if (!isModuleLevel(node)) return;
        checkBinding(identifierName(nodeAt(node, "id")), node, nodeAt(node, "init"));
      },
      // `function acmeLayer() { return Layer.effect(…) }`.
      FunctionDeclaration: (node) => {
        if (!isModuleLevel(node)) return;
        const name = identifierName(nodeAt(node, "id"));
        if (name === undefined || !returnsLayer(node)) return;
        if (isVariantLayerName(name)) context.report({ node, message: namingMessage(name) });
      },
    };
  },
};
