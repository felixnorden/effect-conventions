# Effect conventions

Oxlint rules, presets, docs and a setup CLI for one team's Effect conventions.
Ten rules sit on top of the [`@effect/tsgo`](https://github.com/Effect-TS/tsgo)
presets; the guide explains every decision, `examples/` holds a compiling shape
per decision, and an agent skill routes an agent to both.

The package extends the upstream presets rather than replacing them. Upstream
keeps every type-aware Effect diagnostic. [`docs/upstream.md`](docs/upstream.md)
records which rule owns what.

## Install

```sh
npx @ftrdotdev/effect-conventions init
```

One command. `init` adds itself and the pinned toolchain, runs `effect-tsgo patch`,
writes both configs, adds the language-service block and the scripts, copies the
skill, then runs `doctor` and exits with its verdict. `--dry-run` prints the plan
and stops before the first change.

To wire it by hand, follow [`docs/install.md`](docs/install.md). The config is
two imports:

```ts
import { defineConfig } from "oxlint";
import { ignorePatterns, recommended } from "@ftrdotdev/effect-conventions/oxlint";

export default defineConfig({ ignorePatterns, extends: [recommended] });
```

## Rules

| Rule                                                                           | Severity | Reports                                                |
| ------------------------------------------------------------------------------ | -------- | ------------------------------------------------------ |
| [`no-ok-union`](docs/rules/no-ok-union.md)                                     | warning  | an `{ ok }` union, which is `Result`                   |
| [`no-fallback-beside-exhaustive`](docs/rules/no-fallback-beside-exhaustive.md) | warning  | `Match.exhaustive` beside a fallback arm               |
| [`layer-binding`](docs/rules/layer-binding.md)                                 | warning  | a `static` layer, or a layer named for a variant       |
| [`no-deep-effect-import`](docs/rules/no-deep-effect-import.md)                 | warning  | a stable module imported by its own path               |
| [`inline-service-shape`](docs/rules/inline-service-shape.md)                   | warning  | a named interface as the service shape                 |
| [`union-constructor`](docs/rules/union-constructor.md)                         | warning  | a `kind` union with no constructor object              |
| [`match-over-switch`](docs/rules/match-over-switch.md)                         | warning  | a value-returning `switch` on a tagged field           |
| [`named-span`](docs/rules/named-span.md)                                       | warning  | an `Effect.fn` without a span name                     |
| [`effect-data-module-alias`](docs/rules/effect-data-module-alias.md)           | warning  | an unaliased `Array`/`String`/`Record`/`Number` import |
| [`no-by-index-read`](docs/rules/no-by-index-read.md)                           | warning  | a direct read of a `…ByIndex` array                    |

Each page states what fires, why it costs something, the fix, the exceptions and
the nearest upstream rule. `recommended` warns on all ten; `strict` raises all ten
to error, and `init` writes `--deny-warnings`, so a warning still fails the gate.
Rule ids carry the package prefix, so a config line or a suppression reads
`@ftrdotdev/effect-conventions/no-ok-union`. The reasoning behind all ten is
[`docs/effect-conventions.md`](docs/effect-conventions.md).

## Presets

| Import                                        | Exports                                                                   |
| --------------------------------------------- | ------------------------------------------------------------------------- |
| `@ftrdotdev/effect-conventions/oxlint`        | `recommended`, `strict`, `effectNativeOff`, `jsPlugins`, `ignorePatterns` |
| `@ftrdotdev/effect-conventions/oxlint/rules`  | the ten rules alone, with no `@effect/tsgo` dependency                    |
| `@ftrdotdev/effect-conventions/oxlint/plugin` | the Oxlint JS plugin                                                      |

`recommended` extends `style`, `correctness`, `antipattern`, `effectNative` and the
upstream `recommended` preset. `strict` raises every rule this package enables to
`error`, including the opt-in sets; upstream `strict` has the same 100 rules as its
`recommended`, all `error`. [`docs/overrides.md`](docs/overrides.md) records every change.

## Skill and prompt

- `skills/effect-conventions` — the agent skill; `init` copies it into
  `.agents/skills/effect-conventions`.
- `prompts/install-effect-conventions.md` — the installation prompt. The Pi
  package installs it as `/install-effect-conventions`; other agents get the
  text from `npx effect-conventions print-prompt`.

## CLI

```sh
effect-conventions init [--dry-run] [--no-install] [--no-patch] [--no-skill] [--force] [--engine tsgolint|tsrs]
effect-conventions doctor
effect-conventions print-prompt
effect-conventions prompt-path
```

## Versions

Pinned and tested together: `@effect/tsgo@0.76.2`, `oxlint@1.97.0`,
`oxlint-tsgolint@7.0.2009`, `tsrs@7.1.0-rc.2`, `oxfmt@0.82.0`,
`typescript@7.0.2`. Upstream constrains these pairs;
[`docs/versions.md`](docs/versions.md) lists the supported sets and the upgrade
procedure.

Run the linter through `effect-tsgo`: default `effect-tsgo oxlint ...`; `init --engine tsrs` (or an existing `tsrs` install) uses `--tsrs-lint`. Pass `--ignore-pattern "node_modules/**"` when the path is `.`.

## Working here

```sh
bun install
bun run check     # format, typecheck, build, lint with warnings denied, test
```

`bun run check` must exit 0. The tests run every rule through the built plugin on
a fixture, assert both presets carry every rule at the expected severity, and
check that each rule page follows the template and fits its length budget.

## License

MIT.
