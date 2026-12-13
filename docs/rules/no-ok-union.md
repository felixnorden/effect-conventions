# `no-ok-union`

`@ftrdotdev/effect-conventions/no-ok-union` · warning in `recommended`, error in `strict`

An `{ ok: true } | { ok: false }` union is a hand-written `Result`. Replace it
with `Result.Result<Value, Failure>`.

## Reports

```ts
// the alias is reported at the alias
export type Read = { ok: true; value: Item } | { ok: false; reason: string };

// an inline union is reported where it is written
export const read = (): { ok: true } | { ok: false } => ({ ok: true });
```

The `ok` property must be required; `ok?:` is not a discriminated arm. A string
key such as `"ok"` counts the same as `ok`.

## Why

`Result` carries the narrowing (`isSuccess`, `isFailure`), the constructors
(`succeed`, `fail`) and the combinators. A local union carries none of them, so
each call site writes its own guard, and none of those guards works with
`Effect.map`, `Effect.flatMap` or `Match`, which take `Result`.

## Fix

```ts
import { Result } from "effect";

export type Read = (id: ItemId) => Result.Result<Item, "missing">;
```

Narrow with `Result.isSuccess` or `Result.isFailure`, read `.success` or
`.failure`, and build with `Result.succeed` or `Result.fail`. A failure value
names the refusal, not the step: `"missing"`, `{ readonly reason: "empty" }`.

## Exceptions

None. A JSON payload that must keep the boolean `ok` field stays as it is;
convert it at the boundary with `Option.getOrUndefined` or an explicit mapping.

## Upstream

No equivalent. `effecttsgo/match-to-result-or-option` rewrites a `Match` that
already produces a `Result`, which is a different shape.
