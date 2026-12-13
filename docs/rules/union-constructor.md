# `union-constructor`

`@ftrdotdev/effect-conventions/union-constructor` · warning in `recommended`, error in `strict`

An exported union of `kind` arms declares one constructor object, named after
the type in screaming snake case.

## Reports

```ts
// reported: SETTLE_DECISION is missing
export type SettleDecision =
  | { readonly kind: "stay" }
  | { readonly kind: "settle"; readonly at: number };
```

It reports an exported union of two or more arms where every arm declares a
string `kind`. Every arm must be an object type; an extra `| null` is not a kind
union. An empty constructor object does not satisfy the rule.

## Why

Without a constructor, every construction site restates the payload. A field
added to a variant is an edit in every file that builds it, and each site is
written from memory. One object makes the union a single change:

```ts
export const SETTLE_DECISION = {
  stay: (): SettleDecision => ({ kind: "stay" }),
  settle: (at: number): SettleDecision => ({ kind: "settle", at }),
};
```

It also names the variant at the call site: `SETTLE_DECISION.settle(now)` reads
as the decision it makes.

## Fix

Add the object beside the type, name it after the type
(`BOUNDARY_OUTCOME` for `BoundaryOutcome`), and build every variant through it.

## Exceptions

A union owned by a `Schema` (the schema is the constructor) and a `_tag` union
produced by `Data.TaggedError`. Suppress with the owner named in the reason.

## Upstream

`effecttsgo/type-union-to-schema-union` suggests a schema for a union type, for
the case that crosses a boundary. `schema-union-of-literals` says the same for
the v3 surface. This rule covers the union that stays in memory.
