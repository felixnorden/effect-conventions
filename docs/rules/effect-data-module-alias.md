# `effect-data-module-alias`

`@ftrdotdev/effect-conventions/effect-data-module-alias` · warning in `recommended`, error in `strict`

Import the Effect data modules under their aliases: `Array as Arr`, `String as
Str`, `Record as Rec`, `Number as Num`.

## Reports

```ts
import { Array } from "effect";
```

The four modules are reported when the local name equals the imported name.

## Why

The import removes the global constructor for the whole module. `Array.isArray`,
`String.raw` and `Number.isInteger` are then type errors, and the reach is
`globalThis.Array` or a second import. The aliases keep both names available and
show at the call site which module a function comes from.

The alias also marks where to look. These modules hold the tooling a native call
does not have:

| You need                          | Reach for                                        |
| --------------------------------- | ------------------------------------------------ |
| group, partition, dedupe by key   | `Arr.groupBy`, `Arr.partition`, `Arr.dedupe`     |
| a total lookup of the first match | `Arr.findFirst` → `Option.Option`                |
| a rewrite that keeps the match    | `Str.replaceAll`, `Str.split`, `Str.capitalize`  |
| a record built from entries       | `Rec.fromEntries`, `Rec.map`, `Rec.filter`       |
| a clamped number                  | `Num.clamp({ minimum, maximum })`, `Num.between` |

## Fix

```ts
import { Array as Arr, String as Str } from "effect";

export const named = Arr.filter(items, (item) => item.name !== "");
export const slug = Str.replaceAll(Str.trim(heading), " ", "-");
```

The modules are dual: `Arr.map(items, render)` and `pipe(items, Arr.map(render))`
are the same call.

## Exceptions

A type-only import is left alone: it does not remove the runtime global. A shim
that re-exports the global under the same name on purpose. Suppress with the
shim named in the reason.

## Upstream

`effecttsgo/prefer-effect-array`, `-record`, `-string` and `-number` suggest the
module for a native call. This rule covers the import shape those rules assume.
