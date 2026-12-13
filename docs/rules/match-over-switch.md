# `match-over-switch`

`@ftrdotdev/effect-conventions/match-over-switch` · warning in `recommended`, error in `strict`

Branch a closed union with `Match` and `Match.exhaustive`, not with a
value-returning `switch`.

## Reports

```ts
export const textFor = (decision: SettleDecision): string => {
  switch (decision.kind) {
    case "stay":
      return "s";
    case "settle":
      return "x";
  }
};
```

It reports in a file that imports Effect when the discriminant is `kind`, `_tag`,
`type` or `status` and every case returns a value. Only a value import with a
binding counts; `import type` and `import "effect"` do not.

## Why

The compiler checks that `textFor` returns a `string`, not that every variant is
handled. Add `"cancel"` to `SettleDecision` and the switch still compiles, still
claims `string`, and returns `undefined`. `Match.exhaustive` fails the typecheck
at the branch instead.

## Fix

```ts
export const textFor = (decision: SettleDecision): string =>
  Match.value(decision).pipe(
    Match.discriminators("kind")({
      stay: () => "s",
      settle: ({ at }) => `settle at ${at}`,
    }),
    Match.exhaustive,
  );
```

The arm receives the narrowed variant; read the payload from it.

## Exceptions

Left alone: arms that return `void`, a file with no Effect import, and a
`default` arm (open domain). Do not suppress the closed, value-returning case.

## Upstream

`effecttsgo/match-effect-to-match` rewrites an existing `match` call. No upstream
rule looks at `switch`.
