# `no-deep-effect-import`

`@ftrdotdev/effect-conventions/no-deep-effect-import` · warning in `recommended`, error in `strict`

Import a stable Effect module from the `effect` root. The rule covers ten modules:
`Array`, `Effect`, `Match`, `Number`, `Option`, `Order`, `Record`, `Result`,
`Schema`, `String`.

## Reports

```ts
import { Result } from "effect/Result";
import type { Schema } from "effect/Schema";
```

Re-exports, dynamic imports, and a `.js` suffix are reported the same way.

## Why

The root re-exports each of these as a namespace (`export * as Result from "./Result.ts"`
in `effect/dist/index.d.ts`). A deep path loads the module itself, which exports
its members directly and has no binding named `Result`, so
`import { Result } from "effect/Result"` does not compile, and `Result.succeed`
has no module to come from.

The deep path also resolves through the package's `"./*": "./dist/*.js"`
wildcard, which is a file layout, not an API.

## Fix

```ts
import { Array as Arr, Effect, Match, Option, Result, Schema, String as Str } from "effect";

export const read = (): Result.Result<Item, "missing"> => …;
export const first = (items: readonly Item[]): Option.Option<Item> => Arr.head(items);
```

A module the root does not export stays on its path: `effect/FileSystem`,
`effect/Path`, `effect/Arbitrary`, `effect/crypto`. List an unstable path in
`allowedUnstableApis` in `tsconfig.json` so `effecttsgo/unstable-api-usage`
reports a new one.

## Exceptions

A module the pinned `effect` version does not export from the root yet. Name the
path in the suppression reason and drop the suppression when the root gains it.

## Upstream

`effecttsgo/prefer-barrel-import` reports every submodule of a configured
package, so `barrelImportPackages: ["effect"]` would also flag `effect/FileSystem`
and `effect/Arbitrary`. Do not set it.

`effecttsgo/prefer-namespace-import` asks for `import * as Effect from
"effect/Effect"`. Do not set `namespaceImportPackages` to `effect`.
