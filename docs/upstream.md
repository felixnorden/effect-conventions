# How this package relates to `@effect/tsgo`

This package extends the `@effect/tsgo` presets. It does not replace them and does
not copy them. Upstream owns every type-aware Effect diagnostic; this package owns
the conventions a syntax tree can decide, plus the guide behind both.

Check the upstream rule list before adding a rule here. Two rules that report one
defect teach the team to suppress both.

## Not shipped, and why

| Idea                                   | Upstream owner                                         | Decision                                                                                                                   |
| -------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| A service key must be path-shaped      | `effecttsgo/deterministic-keys` (Style, v3 and v4)     | Dropped. It prints the expected key, which a structural rule cannot. It is `off` upstream and on in ours via `style`.      |
| `Effect.provide` only at an entrypoint | `effecttsgo/strict-effect-provide` (Anti-pattern)      | Not shipped. Upstream leaves it `off`; our `recommended` turns it on through `antipattern`. Exempt the entrypoint path.    |
| A layer is not a `static` member       | `effecttsgo/no-static-layer-on-service` (Style)        | Half-shipped. The rule is documented upstream but absent from `@effect/tsgo@0.76.2`'s presets, so `layer-binding` owns it. |
| A union of literals is a schema        | `effecttsgo/schema-union-of-literals` (Style, v3 only) | Not shipped. It covers the boundary case on the v3 surface; `union-constructor` covers v4 and the in-memory case.          |
| A `match` call rewritten               | `effecttsgo/match-*` (7 rules)                         | Not shipped. They rewrite a `match`; `match-over-switch` converts a `switch`.                                              |

## Configurations that contradict this package

Both upstream rules are off by default and only fire when a package list is set.
Neither list should contain `effect`:

| Rule                                 | Effect                                                                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `effecttsgo/prefer-barrel-import`    | Flags every submodule of a configured package, so `effect/FileSystem` and `effect/Arbitrary` too. `no-deep-effect-import` flags only the ten stable modules. |
| `effecttsgo/prefer-namespace-import` | Asks for `import * as Effect from "effect/Effect"`; the guide asks for `import { Effect } from "effect"`.                                                    |

## Local rule to nearest upstream rule

| Local rule                      | Nearest upstream                                                                                   | Why both exist                                                                            |
| ------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `no-ok-union`                   | none                                                                                               | No upstream rule maps a success/failure union to `Result`.                                |
| `layer-binding`                 | `no-static-layer-on-service`, `layer-merge-all-with-dependencies`                                  | Naming and place of a binding; upstream covers composition.                               |
| `no-deep-effect-import`         | `prefer-barrel-import`                                                                             | Upstream cannot keep an allow-list of stable modules.                                     |
| `inline-service-shape`          | `service-not-as-class` (v4), `non-object-effect-service-type`, `generic-effect-services` (v3 only) | Class versus variable; the shape itself. The two shape rules cannot fire in a v4 project. |
| `union-constructor`             | `type-union-to-schema-union` (v4), `schema-union-of-literals` (v3 only)                            | A schema for a union type; the in-memory form.                                            |
| `match-over-switch`             | `match-to-result-or-option`, `match-effect-to-match`                                               | `switch` versus `match` rewriting.                                                        |
| `no-fallback-beside-exhaustive` | none                                                                                               | No upstream rule inspects the arm list of one pipe.                                       |
| `named-span`                    | `effect-fn-opportunity`, `effect-fn-iife`                                                          | Converting a generator; the upstream rewrite leaves it unnamed.                           |
| `effect-data-module-alias`      | `prefer-effect-array`, `-record`, `-string`, `-number`                                             | Suggests the module for a native call; this fixes the import.                             |
| `no-by-index-read`              | none                                                                                               | The compiler reports the type of the read, not the pairing.                               |

An upstream rule whose _Effect versions_ row names only v3 cannot fire in a v4
project. `non-object-effect-service-type`, `generic-effect-services` and
`schema-union-of-literals` are in that set, so the local rule is the owner there,
not a duplicate.

## Severity changes to upstream rules

| Rule                                       | Upstream     | Here  | Reason                                                                                                                                                              |
| ------------------------------------------ | ------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `effecttsgo/effect-fn-opportunity`         | warn         | error | A lost span cannot be recovered without editing every call site, and there is no legitimate case.                                                                   |
| `effecttsgo/missing-pipeable-signature`    | warn (style) | off   | Every exported helper here is called directly. `Function.dual` rejects arity 1 and resolves a short data-first call as data-last, so the rule has no true positive. |
| `typescript/unbound-method`                | —            | error | A method read off an object loses `this` and throws at the call site.                                                                                               |
| `typescript/no-non-null-assertion`         | —            | error | A `!` asserts what the compiler refused to check. Off in tests.                                                                                                     |
| `typescript/no-unnecessary-type-assertion` | —            | error | A cast the compiler already knows to be true hides a narrower type.                                                                                                 |

Every rule this package adds, raises or switches off is recorded in
[`overrides.md`](./overrides.md).

`strict` promotes every rule the four presets enable to `error`, including the
`effectNative` set and the opt-in style rules. Upstream `strict` is not a
superset: it adds no rules beyond its `recommended` (the same 100, all `error`,
including just one of the 29 `effectNative` rules).

## Checking an upgrade

```sh
effect-conventions doctor
bun run check
```

`doctor` compares installed versions with the tested combination. `bun run check`
runs the presets over this repository and the examples, so a rule that newly
reports is caught before a consumer sees it. When a rule moves from an upstream
doc into a preset, drop the local half; `docs/rules/layer-binding.md` records the
pending hand-off.
