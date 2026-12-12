# Overrides of the upstream presets

`recommended` and `strict` extend the five upstream presets, so they inherit every
upstream rule. They also turn on 45 opt-in rules that upstream `recommended`
leaves off, add three Oxlint rules, raise one upstream rule, and switch five
rules off. This page records each one and the reason.

A rule upstream lists as `off` is opt-in by design. Extending `style` or
`effectNative` turns those rules on at `warn`; that is the main deviation here.

## Contents

- [Turned off](#turned-off)
- [Changed severity](#changed-severity)
- [Added](#added)
- [Opt-in rules this package turns on](#opt-in-rules-this-package-turns-on)
- [Relaxed in tests](#relaxed-in-tests)
- [In this repository](#in-this-repository)
- [Changing an entry](#changing-an-entry)

## Turned off

| Rule                                           | Upstream     | Why                                                                                                                  |
| ---------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------- |
| `effecttsgo/schema-union-of-literals`          | Style, `off` | Effect versions `v3` only. It cannot fire in a v4 project.                                                           |
| `effecttsgo/missing-effect-service-dependency` | Style, `off` | Effect versions `v3` only; it inspects the v3 `Effect.Service` surface.                                              |
| `effecttsgo/prefer-barrel-import`              | Style, `off` | The inverse of this package's import convention. A consumer that sets `barrelImportPackages` would fight the preset. |
| `effecttsgo/prefer-namespace-import`           | Style, `off` | It asks for `import * as Effect from "effect/Effect"`; the guide asks for a named import from the root.              |
| `effecttsgo/missing-pipeable-signature`        | Style, `off` | Every exported helper here is called directly. `Function.dual` rejects arity 1 and misreads a short data-first call. |

`strict` would otherwise raise all five to `error`; they stay `off` there too.

## Changed severity

| Rule                               | Upstream | Here  | Why                                                                                               |
| ---------------------------------- | -------- | ----- | ------------------------------------------------------------------------------------------------- |
| `effecttsgo/effect-fn-opportunity` | `warn`   | error | A lost span cannot be added later without editing every call site, and the rewrite is mechanical. |

## Added

| Rule                                       | Here  | Why                                                                               |
| ------------------------------------------ | ----- | --------------------------------------------------------------------------------- |
| `typescript/unbound-method`                | error | A method read off an object loses `this` and throws at the call site.             |
| `typescript/no-non-null-assertion`         | error | A `!` asserts what the compiler refused to check. Off in tests.                   |
| `typescript/no-unnecessary-type-assertion` | error | A cast the compiler already knows to be true hides a narrower type. Off in tests. |

## Opt-in rules this package turns on

These are `off` in the upstream defaults and `warn` inside `style` or
`effectNative`. Extending those presets is what enables them.

### `effectNative`

| Rule                                                   | Why                                                                   |
| ------------------------------------------------------ | --------------------------------------------------------------------- |
| `async-function`                                       | `async` drops the typed error channel, the interruption and the span. |
| `global-console`, `global-console-in-effect`           | `Effect.log` and `Logger` carry the span and the level.               |
| `crypto-random-uuid`, `crypto-random-uuid-in-effect`   | `SecureRandom` is testable and interruptible.                         |
| `extends-native-error`                                 | A tagged error keeps the error channel; a native `Error` loses it.    |
| `global-date`, `global-date-in-effect`                 | `Clock` and `DateTime` let a test control time.                       |
| `global-fetch`, `global-fetch-in-effect`               | The Effect HTTP client carries the request into the trace.            |
| `global-json`, `global-json-in-effect`                 | A `Schema` checks the shape instead of asserting it.                  |
| `global-random`, `global-random-in-effect`             | `Random` is seeded, so a test is reproducible.                        |
| `global-timers`, `global-timers-in-effect`             | `Effect.sleep` and `Schedule` run on the `Clock`.                     |
| `instance-of-schema`                                   | `Schema.is` narrows the decoded type, not the class.                  |
| `new-promise`                                          | A promise is the periphery shape, not the default one.                |
| `node-builtin-import`                                  | The Effect module carries the same operation with interruption.       |
| `prefer-effect-array`, `-number`, `-record`, `-string` | The module alias convention: `Arr`, `Num`, `Rec`, `Str`.              |
| `process-env`, `process-env-in-effect`                 | `Config` names the key and the failure.                               |
| `promise-all-in-effect`                                | `Effect.forEach` and `Effect.all` take a concurrency option.          |
| `promise-race-in-effect`                               | A lost promise keeps running; `Effect.race` interrupts the loser.     |
| `schema-sync`                                          | The effectful codec is the one the runtime awaits.                    |

### `style`, opt-in

| Rule                                | Why                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------- |
| `deterministic-keys`                | The service key is a wire format; the rule prints the expected key.       |
| `effect-do-notation`                | A generator keeps the span and the type; `Do` notation hides both.        |
| `for-loop-push-to-for-each`         | An accumulator loop over effects is `Effect.forEach`.                     |
| `map-map-error-to-map-both`         | Two adjacent steps are one `mapBoth`.                                     |
| `missed-pipeable-opportunity`       | A nested call reads as a pipe.                                            |
| `missing-concurrency-option`        | Sequential is the default and the silent choice.                          |
| `nested-effect-gen-yield`           | A nested bare generator loses the surrounding span.                       |
| `new-schema-class`                  | `Schema.make` keeps the schema in charge of construction.                 |
| `prefer-schema-tagged-error`        | A `Schema.TaggedError` decodes at the boundary like everything else.      |
| `prefer-schema-type-property`       | `typeof X.Type` is the schema's own type, not a helper's reconstruction.  |
| `provide-merge-all-to-array`        | `Effect.provide` takes the array; `Layer.mergeAll` adds a step.           |
| `service-not-as-class`              | The v4 form is a class; a variable tag loses the self type and the layer. |
| `sql-tagged-row-type-to-sql-schema` | `SqlSchema` keeps the row type and the decoder in one place.              |
| `strict-boolean-expressions`        | A truthiness test on a non-boolean hides a missing comparison.            |
| `type-union-to-schema-union`        | The union and its schema are one declaration.                             |
| `unnecessary-arrow-block`           | A block that only returns is a concise body.                              |
| `yield-in-call-argument`            | Yield into a const first; a `yield*` in an argument has no line to name.  |

## Relaxed in tests

Three rules are `off` for `**/*.test.ts`, `**/*.test.tsx` and `**/*.spec.ts`:

- `@ftrdotdev/effect-conventions/match-over-switch` — a test may dispatch on a
  fixture with a `switch`.
- `typescript/no-non-null-assertion` — a test may assert on a fixture it built.
- `typescript/no-unnecessary-type-assertion` — the same fixture, cast.

The production branch and the production guard keep the rule.

## In this repository

`oxlint.config.ts` enables `effectNative` for `src/cli/**` and turns
`effecttsgo/unstable-api-usage` off there: the CLI is built on `effect/cli`, whose
API is marked unstable, and the Effect version is pinned in `package.json`. It
also exempts `src/cli/main.ts` and the CLI tests from `strict-effect-provide`,
because each is an entry point that provides the platform layer.

## Changing an entry

Record the new deviation with its reason in `oxlint.config.ts`, beside the rule.
Do not remove a row here to make a finding disappear; replace the reason with a
narrower rule.
