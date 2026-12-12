# `no-fallback-beside-exhaustive`

`@ftrdotdev/effect-conventions/no-fallback-beside-exhaustive` · warning in `recommended`, error in `strict`

A `Match` chain ends with `Match.exhaustive` or with a fallback arm, never both.

## Reports

```ts
Match.value(decision).pipe(
  Match.discriminators("kind")({ stay: () => "s", settle: () => "x" }),
  Match.exhaustive,
  Match.orElse(() => "?"),
);
```

The order does not matter. `Match.orElse` and `Match.otherwise` are both
reported.

## Why

`Match.exhaustive` fails the typecheck when a variant has no arm. A fallback
matches every variant that reaches it, including the one added tomorrow.
Together, the fallback takes the new variant first: the chain compiles, the
exhaustive check never fires, and the new case runs the fallback arm. The check
is still there, which makes the result look safe.

## Fix

One intent per chain.

```ts
// closed union: exhaustive, and nothing after it
Match.value(decision).pipe(Match.discriminators("kind")({ … }), Match.exhaustive);

// open domain: a fallback, and no exhaustive arm
Match.value(value).pipe(Match.when("a", () => "A"), Match.orElse(() => "?"));
```

A two-outcome branch stays `if` or `Result.isSuccess`.

## Exceptions

None. A chain that needs a fallback has an open domain and no exhaustive arm; a
chain that needs exhaustiveness has no fallback.

## Upstream

No equivalent. The upstream `match-*` rules rewrite a `match` call and none
inspects the arm list of a pipe.
