/**
 * Narrow helpers over the syntax tree.
 *
 * Every rule reads untyped tree nodes, so each helper answers one question and
 * returns `undefined` rather than a cast. A rule then reads as the sentence it
 * reports, and a shape the helper does not know is simply "not this rule's
 * concern".
 */
import type { Node } from "./types.ts";

/** The node itself when the value is a node, else `undefined`. */
export const asNode = (value: unknown): Node | undefined =>
  typeof value === "object" && value !== null && "type" in value && typeof value.type === "string"
    ? (value as Node)
    : undefined;

/** The node's field as a node. */
export const nodeAt = (node: Node | undefined, key: string): Node | undefined =>
  node === undefined ? undefined : asNode(node[key]);

/** The node's field as a list of nodes, dropping anything else. */
export const nodesAt = (node: Node | undefined, key: string): readonly Node[] => {
  if (node === undefined) return [];
  const value = node[key];
  if (!Array.isArray(value)) return [];
  const result: Node[] = [];
  for (const entry of value) {
    const child = asNode(entry);
    if (child !== undefined) result.push(child);
  }
  return result;
};

/** The string value of a literal node, when it is a string. */
export const stringLiteral = (node: Node | undefined): string | undefined => {
  if (node === undefined || node.type !== "Literal") return undefined;
  return typeof node.value === "string" ? node.value : undefined;
};

/** The boolean value of a literal node, when it is a boolean. */
export const booleanLiteral = (node: Node | undefined): boolean | undefined => {
  if (node === undefined || node.type !== "Literal") return undefined;
  return typeof node.value === "boolean" ? node.value : undefined;
};

/** The name of an identifier node. */
export const identifierName = (node: Node | undefined): string | undefined =>
  node?.type === "Identifier" && typeof node.name === "string" ? node.name : undefined;

/**
 * The property name of a member expression, when the property is a plain name.
 * `Context.Service` answers `"Service"`; `values[index]` answers `undefined`.
 */
export const memberPropertyName = (node: Node | undefined): string | undefined => {
  if (node?.type !== "MemberExpression" || node.computed === true) return undefined;
  return identifierName(nodeAt(node, "property"));
};

/**
 * The dotted name a call ultimately calls: `Effect.fn("x")(…)` answers
 * `"Effect.fn"`, and `Layer.succeed(…)` answers `"Layer.succeed"`.
 */
export const calledName = (node: Node | undefined): string | undefined => {
  if (node?.type !== "CallExpression") return undefined;
  let callee = nodeAt(node, "callee");
  while (callee?.type === "CallExpression") callee = nodeAt(callee, "callee");
  if (callee === undefined) return undefined;
  const direct = identifierName(callee);
  if (direct !== undefined) return direct;
  const property = memberPropertyName(callee);
  if (property === undefined) return undefined;
  const object = nodeAt(callee, "object");
  const owner = identifierName(object) ?? memberPropertyName(object);
  return owner === undefined ? property : `${owner}.${property}`;
};

/** The type args of a call or class heritage, as nodes. */
export const typeArguments = (node: Node | undefined): readonly Node[] => {
  if (node === undefined) return [];
  const args = asNode(node.typeArguments) ?? asNode(node.typeParameters);
  return nodesAt(args, "params");
};

/** The type a type annotation wraps, when the annotation is present. */
export const annotatedType = (node: Node | undefined): Node | undefined =>
  nodeAt(nodeAt(node, "typeAnnotation"), "typeAnnotation");

/**
 * The identifier a heritage clause ultimately calls a member of:
 * `Context.Service<…>()` answers `"Service"`, and `Context.Tag("x")` answers
 * `"Tag"`.
 */
export const heritageMemberName = (node: Node | undefined): string | undefined => {
  let current = node;
  while (current?.type === "CallExpression") current = nodeAt(current, "callee");
  if (current?.type === "MemberExpression") return memberPropertyName(current);
  return undefined;
};

/** The expression inside a type-only wrapper, unwrapped. */
export const unwrapExpression = (node: Node | undefined): Node | undefined => {
  let current = node;
  while (
    current !== undefined &&
    (current.type === "TSAsExpression" ||
      current.type === "TSSatisfiesExpression" ||
      current.type === "TSNonNullExpression" ||
      current.type === "TSTypeAssertion" ||
      current.type === "TSInstantiationExpression" ||
      current.type === "ParenthesizedExpression")
  ) {
    current = nodeAt(current, "expression");
  }
  return current;
};

/**
 * True when the file imports a value from `effect` or one of its modules.
 * A type-only import and a bare side-effect import do not make `Match` usable.
 */
export const importsEffect = (program: Node | undefined): boolean =>
  nodesAt(program, "body").some((statement) => {
    if (statement.type !== "ImportDeclaration") return false;
    if (statement.importKind === "type") return false;
    const specifiers = nodesAt(statement, "specifiers");
    if (!specifiers.some((specifier) => specifier.importKind !== "type")) return false;
    const source = stringLiteral(nodeAt(statement, "source"));
    return source === "effect" || (source?.startsWith("effect/") ?? false);
  });

/** `SettleDecision` becomes `SETTLE_DECISION`, a constructor object's name. */
export const screamingSnake = (typeName: string): string =>
  typeName
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")
    .toUpperCase();
