# Effect conventions

These rules apply to every module that uses Effect. A machine holds the ones it
can see: the `@effect/tsgo` presets, the `effect-conventions` Oxlint plugin, and
the repository gate. Read the library guide first, `node_modules/effect/AGENTS.md`,
then this file. Each rule names one exemplar to copy instead of a variant to
invent.

`oxlint.config.ts` is the only owner of the Effect diagnostics. The
`@effect/language-service` plugin keeps `diagnostics: false`, so each finding is
reported once.

## Contents

- [Build in this order](#build-in-this-order)
- [Import from the package root](#import-from-the-package-root)
- [The service shape lives in the type parameter](#the-service-shape-lives-in-the-type-parameter)
- [A layer is a module-level binding](#a-layer-is-a-module-level-binding)
- [One composition root per entrypoint](#one-composition-root-per-entrypoint)
- [Environment-specific bindings are test layers](#environment-specific-bindings-are-test-layers)
- [Model an outcome, not a boolean pair](#model-an-outcome-not-a-boolean-pair)
- [Guard an index the compiler cannot see](#guard-an-index-the-compiler-cannot-see)
- [A span has a name, or it says it has none](#a-span-has-a-name-or-it-says-it-has-none)
- [One constructor per variant](#one-constructor-per-variant)
- [Branch on a closed union with `Match`](#branch-on-a-closed-union-with-match)
- [Retry on the `Clock`, not on a timer port](#retry-on-the-clock-not-on-a-timer-port)
- [A promise stops at the periphery](#a-promise-stops-at-the-periphery)
- [Reach for the Effect module the rules name](#reach-for-the-effect-module-the-rules-name)
- [Parse text with a schema, not with a guard](#parse-text-with-a-schema-not-with-a-guard)
- [Test a law with an `Arbitrary`](#test-a-law-with-an-arbitrary)
- [The rule set is the ownership boundary](#the-rule-set-is-the-ownership-boundary)

## Build in this order

1. Read `node_modules/effect/AGENTS.md`, then this file.
2. Name the result shape of the step: an Effect error channel, a `Result`, or an
   `Option`.
3. Declare the service tag with its shape inline, and the layer at module scope
   beside it.
4. Compose the layers in the package's one composition root.
5. Test with the service's own test layer.
6. Run the package gate, then the repository gate.

## Import from the package root

Import a stable module from `effect` as a namespace: `import { Result } from
"effect"`. Name the qualified type: `Result.Result<A, E>`, `Option.Option<A>`,
`Effect.Effect<A, E, R>`.

The root re-exports these modules as namespaces. A deep path loads the module
itself, which has no binding named `Result`, so `import { Result } from
"effect/Result"` does not compile. `@ftrdotdev/effect-conventions/no-deep-effect-import`
warns on the ten stable modules.

Do not import a namespace and a type under the same name. TypeScript rejects it:
`import type { Result } from "effect"` imports the namespace, so `Result<A, E>`
reports `Cannot use namespace 'Result' as a type`. Do not rename a type to hide
the qualifier (`ResultType`, `Outcome`) either.

A module the root does not export keeps its path: `effect/FileSystem`,
`effect/Path`, `effect/Arbitrary`, `effect/crypto`. List an unstable path in
`allowedUnstableApis` in `tsconfig.json`, which `effecttsgo/unstable-api-usage`
reads.

## The service shape lives in the type parameter

A service shape is `Tag["Service"]`, written inline in the `Context.Service` type
parameter. Never declare a `…Service` or `…Shape` interface for the contract;
`@ftrdotdev/effect-conventions/inline-service-shape` warns.

```ts
export class TrackerStore extends Context.Service<
  TrackerStore,
  {
    readonly read: (id: ItemId) => Effect.Effect<Result.Result<Item, "missing">>;
  }
>()("effect-conventions/tracker/store/TrackerStore") {}
```

A named interface is for a value a service carries or returns: `LogSink`,
`ChromePort`.

The service key is owned by `effecttsgo/deterministic-keys`. It prints the
expected key, which is `<package>/<path>/<Service>`; paste what it prints. Traces
and `Effect.catchTag` depend on that key staying stable.

## A layer is a module-level binding

A layer is a `const` beside the tag at module scope, never a `static` member of
the class: a static member ships with every import of the service and cannot be
tree-shaken. `effecttsgo/no-static-layer-on-service` warns on the static member;
`@ftrdotdev/effect-conventions/layer-binding` warns on a name that hides the kind.

| You need                     | Name it                  | Example                       |
| ---------------------------- | ------------------------ | ----------------------------- |
| A layer that never varies    | `<Service>Layer`         | `TrackerStoreLayer`           |
| A layer that takes arguments | `<Service>Layer(args)`   | `TuiConfigServiceLayer(p)`    |
| A test binding               | `<Service>TestLayer`     | `TrackerStoreTestLayer`       |
| A second way to bind it      | `<Service><Source>Layer` | `MentionResolverOfflineLayer` |

Give a factory a default when its argument varies:
`TuiConfigServiceLayer(path = getConfigPath())`. A source word before `Layer` says
where the binding comes from. `Live`, `Impl`, `Default`, `Fake`, `Mock`, `Prod` and
`Stub` say nothing the shapes do not; `With`, `Use` and `Make` do not at an edge.
`Test` is the one accepted variant.

## One composition root per entrypoint

One module owns the graph. It imports the `<Service>Layer` bindings, merges them,
and is the only place a layer becomes a context (`Layer.build`, `Effect.provide`,
`ManagedRuntime.make`). Name it `layers.ts` per package, or `platform.ts` for an
app with one entrypoint.

A call site receives the context through a handle. It never asks a module for a
layer and never provides services itself; `effecttsgo/strict-effect-provide`
reports that shape.

## Environment-specific bindings are test layers

A service whose binding varies (a path, a clock, a store, a host) takes it as a
layer argument. A test replaces the binding with a layer; it never builds the
service by hand.

```ts
export const TrackerStoreTestLayer = (store: Store) => Layer.succeed(TrackerStore, store);
```

## Model an outcome, not a boolean pair

| You need                                          | Use                             | Example                          |
| ------------------------------------------------- | ------------------------------- | -------------------------------- |
| A step that succeeds with a value or refuses      | `Result.Result<Value, Failure>` | `Result.Result<Item, "missing">` |
| A call that is accepted or refused with a message | `Result.Result<Params, string>` | a tool-call validation           |
| A lookup that may find nothing                    | `Option.Option<Value>`          | `selectSubject`                  |
| An optional parameter, field or cursor            | `undefined`                     | `ItemReadiness.id`               |

Never declare an `{ ok: true } | { ok: false }` union: that is `Result`, and
`@ftrdotdev/effect-conventions/no-ok-union` warns on it. Narrow with `Result.isSuccess` or
`Result.isFailure`, read `.success` or `.failure`, build with `Result.succeed` or
`Result.fail`. A failure value names the refusal: `{ readonly reason: "empty" }`.

A `Result` that leaves the process is a `Schema`. The wire keeps its own shape.

## Guard an index the compiler cannot see

`noUncheckedIndexedAccess` types `values[index]` as possibly missing, even where
the same walk validated it. Do not assert it with `!`, and do not guard a branch
the types already exclude: narrow first, then pass the value in.

Name a parallel array `…ByIndex` and read it with `at(values, index)`, which
throws on a broken pairing. One `at` per repository, in the module that owns the
walk. `@ftrdotdev/effect-conventions/no-by-index-read` warns on every other read
of that name.

## A span has a name, or it says it has none

| You need                                 | Use                           |
| ---------------------------------------- | ----------------------------- |
| A service method                         | `Effect.fn("Service.method")` |
| A helper inside a service method         | `Effect.fnUntraced`           |
| A value built once at layer construction | plain `Effect.gen`            |

A layer initializer is not a method and gets no span. `@ftrdotdev/effect-conventions/named-span`
warns on an `Effect.fn` body with no name.

## One constructor per variant

An exported union of `kind` arms puts its variants in one constructor object
beside the type, named after the type in screaming snake case: `SettleDecision`
needs `SETTLE_DECISION`. `@ftrdotdev/effect-conventions/union-constructor` warns when it is
missing.

A `Schema` is for a value that crosses a boundary: persisted state, tool details,
test case files. A union that stays in memory needs the constructor.

## Branch on a closed union with `Match`

A `switch` that returns a value from every case cannot prove the case list is
complete. `Match.exhaustive` can: a new variant fails the typecheck.

| The union is                | Write                                                                        |
| --------------------------- | ---------------------------------------------------------------------------- |
| a string union on a field   | `Match.value(x.field).pipe(Match.when("a", …), …, Match.exhaustive)`         |
| an object union with `kind` | `Match.value(x).pipe(Match.discriminators("kind")({ … }), Match.exhaustive)` |
| a union with `_tag`         | `Match.valueTags(x, { Tag: handler, … })`                                    |

An object arm receives the narrowed variant, so read the payload from it.

End a closed union with `Match.exhaustive`, and never add `Match.orElse` or
`Match.otherwise` to it: the fallback takes the new variant first, so the check
compiles and the wrong arm runs.
`@ftrdotdev/effect-conventions/no-fallback-beside-exhaustive` warns on that chain.

Keep `switch` for side-effect dispatch (every arm returns `void`) and for a
module with no Effect dependency. Keep `if` or `Result.isSuccess` for two
outcomes. `@ftrdotdev/effect-conventions/match-over-switch` warns on the value-returning
switch over `kind`, `_tag`, `type` or `status`.

## Retry on the `Clock`, not on a timer port

A retry policy is a `Schedule` on the Effect `Clock`:

```ts
Effect.retry(probe, { schedule: Schedule.spaced(Duration.millis(everyMs)), times });
```

A test advances `TestClock`, so it proves the delay without sleeping. A promise
boundary reaches the same policy through the service that owns it; do not keep
the delay in two places for one loop.

## A promise stops at the periphery

Work that meets an async-only interface is periphery work: a host callback, a
released package whose methods resolve promises, an event that only resolves. The
promise stops in the module that owns the interface, and that module carries one
header or one `oxlint.config.ts` override naming what it wraps.

A promise deeper in the graph is a defect: `async` drops the typed error channel,
the interruption, and the span `Effect.fn` would give the caller. When the graph
needs such an interface, wrap it once in a service the layer provides.

## Reach for the Effect module the rules name

`Array`, `String`, `Record`, `Number` and `Order` come from the root, aliased so
they cannot shadow the globals: `import { Array as Arr, String as Str } from
"effect"`. `@ftrdotdev/effect-conventions/effect-data-module-alias` warns when the
alias is missing; its page lists the tooling those modules add.

They are dual: `Arr.map(items, render)` and `pipe(items, Arr.map(render))` are
the same call. A conversion that changes the shape of the result says so:
`Arr.findFirst` and `Str.indexOf` return an `Option`, and `Str.localeCompare`
returns an `Ordering`, not a distance.

For the modules beyond the data helpers, [`tools.md`](./tools.md) maps the
construct a repository is about to hand-roll to the module that already has it:
`Queue`, `PubSub`, `Ref`, `Fiber`, `Stream`, `Cache`, `Config`, `Semaphore`,
`Deferred`, `Graph`, `Schedule` and `Metric`.

## Parse text with a schema, not with a guard

A value read out of text — a file line, a DOM attribute — is decoded, not
asserted. The schema carries the shape and the range:

```ts
const PortFromString = Schema.FiniteFromString.check(
  Schema.isInt(),
  Schema.isBetween({ minimum: 1, maximum: 65535 }),
);
const portOf = Schema.decodeOption(PortFromString);
```

`decodeOption` takes the schema's encoded type; `decodeUnknownOption` takes
`unknown`, for a value the code cannot vouch for.

## Test a law with an `Arbitrary`

Use a property test when the claim holds for every input of a pure function: a
round trip, an invariant, a refusal. Use an example test for one branch, one
message, one wiring.

- Build the generator from a `Schema` with `Arbitrary.schema`, then compose with
  `Arbitrary.map`, `Arbitrary.all` and `Arbitrary.array`.
- Declare it at module scope; the loop only draws values.
- Put it in `test-support/`, not `src/`, so a package that ships `src` does not
  publish test-only code.
- Write the service test as `it.effect`, and provide the layer the service ships.

## The rule set is the ownership boundary

`oxlint.config.ts` extends `style`, `correctness`, `antipattern`,
`effectNative` and the upstream `recommended` preset, in that order, with
`recommended` last because only it marks its correctness rules as `error`. It also
carries `ignorePatterns`, because Oxlint does not merge them through `extends`.

Do not switch a rule off to silence a finding. Fix the code, or write the reason
beside the rule. The `overrides` block is the index of what is off and why;
`docs/adoption.md` lists the scopes a repository usually needs.
