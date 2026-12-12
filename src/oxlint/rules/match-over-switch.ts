/**
 * Branch on a closed union with `Match`, not with a value-returning `switch`.
 *
 * Premise: a `switch` that returns a value from every case cannot prove the
 * case list is complete. `Match.exhaustive` can: the day a variant is added,
 * the typecheck fails at the branch instead of the branch returning
 * `undefined` at runtime. The rule only speaks in a file that imports Effect,
 * where `Match` is available; a pure module keeps its `switch`.
 *
 * A `switch` whose arms return `void` is side-effect dispatch, and `Match` buys
 * nothing there. A two-branch outcome stays `if` or `Result.isSuccess`.
 */
import { importsEffect, memberPropertyName, nodeAt, nodesAt } from "../ast.ts";
import { docsUrl } from "../docs-url.ts";
import type { Node, RuleModule } from "../types.ts";

/** Discriminant fields whose complete branches belong in a `Match`. */
const TAGGED_FIELDS = new Set(["kind", "_tag", "type", "status"]);

/** True when the statement is a `return value`. */
const returnsValue = (statement: Node | undefined): boolean =>
  statement?.type === "ReturnStatement" &&
  statement.argument !== null &&
  statement.argument !== undefined;

/** True when the case ends in a value return, with or without a block. */
const caseReturnsValue = (clause: Node): boolean => {
  const consequent = nodesAt(clause, "consequent");
  const last = consequent[consequent.length - 1];
  if (last?.type === "BlockStatement") {
    const block = nodesAt(last, "body");
    return returnsValue(block[block.length - 1]);
  }
  return returnsValue(last);
};

/**
 * True when every case returns a value and no default arm claims the rest.
 * A side-effect dispatch returns `undefined` (`return;`), so it stays a switch.
 */
const isExhaustiveValueSwitch = (node: Node): boolean => {
  const cases = nodesAt(node, "cases");
  if (cases.length < 2) return false;
  return cases.every((clause) => {
    const test = nodeAt(clause, "test");
    if (test === undefined || test.type !== "Literal" || typeof test.value !== "string") {
      return false;
    }
    return caseReturnsValue(clause);
  });
};

export const matchOverSwitch: RuleModule = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Branch on a closed union with Match and Match.exhaustive, so a new variant fails " +
        "the typecheck. A pure module without Effect, and a side-effect dispatch, keep switch.",
      url: docsUrl("match-over-switch"),
    },
  },
  create: (context) => {
    let effectFile = false;
    return {
      Program: (node) => {
        effectFile = importsEffect(node);
      },
      SwitchStatement: (node) => {
        if (!effectFile) return;
        const target = nodeAt(node, "discriminant");
        if (target?.type !== "MemberExpression" || target.computed === true) return;
        const field = memberPropertyName(target);
        if (field === undefined || !TAGGED_FIELDS.has(field)) return;
        if (!isExhaustiveValueSwitch(node)) return;
        context.report({
          node,
          message:
            `Branch on \`${field}\` with Match: \`Match.value(x).pipe(` +
            `Match.discriminators("${field}")({ … }), Match.exhaustive)\`. ` +
            "Then a new variant fails the typecheck instead of returning undefined.",
        });
      },
    };
  },
};
