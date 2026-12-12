/**
 * The shape of an Oxlint JS plugin, narrowed to the surface these rules use.
 *
 * Oxlint walks the tree and calls one handler per node type, with the same
 * contract ESLint defines. The rules here are structural, so they read the
 * tree without a type checker and need no options.
 */

/** A syntax tree node, as much of it as a structural rule reads. */
export interface Node {
  readonly type: string;
  readonly parent?: Node | undefined;
  readonly [field: string]: unknown;
}

/** What a rule reports: the node to underline, and the sentence to print. */
export interface ReportDescriptor {
  readonly node: Node;
  readonly message: string;
}

export interface RuleContext {
  readonly report: (descriptor: ReportDescriptor) => void;
}

/** One node-type handler. */
export type Visitor = (node: Node) => void;

export interface RuleMeta {
  readonly type: "problem" | "suggestion";
  readonly docs: {
    /** One sentence, shown by tooling and asserted by the docs test. */
    readonly description: string;
    /** The page in this package that explains the rule and its premise. */
    readonly url: string;
  };
}

export interface RuleModule {
  readonly meta: RuleMeta;
  readonly create: (context: RuleContext) => Record<string, Visitor>;
}

export interface Plugin {
  readonly meta: { readonly name: string };
  readonly rules: Record<string, RuleModule>;
}
