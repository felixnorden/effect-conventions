# Rule catalog

One page per rule: what fires, why it costs something, the fix, the exceptions,
and the nearest upstream rule. The guide behind all ten is
[`docs/effect-conventions.md`](../effect-conventions.md).

A rule id carries the package prefix: `@ftrdotdev/effect-conventions/no-ok-union`.

| Rule                                                                  | Severity | Reports                                                |
| --------------------------------------------------------------------- | -------- | ------------------------------------------------------ |
| [`no-ok-union`](./no-ok-union.md)                                     | warning  | an `{ ok }` union, which is `Result`                   |
| [`no-fallback-beside-exhaustive`](./no-fallback-beside-exhaustive.md) | warning  | `Match.exhaustive` beside a fallback arm               |
| [`layer-binding`](./layer-binding.md)                                 | warning  | a layer named for a variant                            |
| [`no-deep-effect-import`](./no-deep-effect-import.md)                 | warning  | a stable module imported by its own path               |
| [`inline-service-shape`](./inline-service-shape.md)                   | warning  | a named interface as the service shape                 |
| [`union-constructor`](./union-constructor.md)                         | warning  | a `kind` union with no constructor object              |
| [`match-over-switch`](./match-over-switch.md)                         | warning  | a value-returning `switch` on a tagged field           |
| [`named-span`](./named-span.md)                                       | warning  | an `Effect.fn` without a span name                     |
| [`effect-data-module-alias`](./effect-data-module-alias.md)           | warning  | an unaliased `Array`/`String`/`Record`/`Number` import |
| [`no-by-index-read`](./no-by-index-read.md)                           | warning  | a direct read of a `…ByIndex` array                    |

## Why every rule warns by default

`recommended` reports all ten as warnings; `strict` raises all ten to errors. The
gate still fails on a warning, because `init` writes `--deny-warnings`, so a
silent defect cannot ship. The split matches the upstream presets: `recommended`
is the readable default, `strict` is the gate.

Two of the ten cover a defect whose cost is silent:

- `no-ok-union` — a second `Result` that no combinator understands.
- `no-fallback-beside-exhaustive` — an exhaustiveness check that a fallback disables
  while it still looks present.

Every rule reads the syntax tree, so all ten run without `--type-aware`. The
type-aware rules stay upstream; [`docs/upstream.md`](../upstream.md) marks the
boundary.
