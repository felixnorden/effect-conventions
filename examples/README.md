# Examples

Each file is a compiling example of one part of the guide. Copy the shape and the
names; the comments name the rule each shape satisfies.

| File         | Guide section                                                                                                                                                                                          | Rules it satisfies                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `service.ts` | [The service shape](../docs/effect-conventions.md#the-service-shape-lives-in-the-type-parameter), [A layer is a module-level binding](../docs/effect-conventions.md#a-layer-is-a-module-level-binding) | `inline-service-shape`, `layer-binding`, `named-span`                     |
| `outcome.ts` | [Model an outcome](../docs/effect-conventions.md#model-an-outcome-not-a-boolean-pair), [Guard an index](../docs/effect-conventions.md#guard-an-index-the-compiler-cannot-see)                          | `no-ok-union`, `no-by-index-read`                                         |
| `match.ts`   | [One constructor per variant](../docs/effect-conventions.md#one-constructor-per-variant), [Branch on a closed union](../docs/effect-conventions.md#branch-on-a-closed-union-with-match)                | `union-constructor`, `match-over-switch`, `no-fallback-beside-exhaustive` |
| `schema.ts`  | [Parse text with a schema](../docs/effect-conventions.md#parse-text-with-a-schema-not-with-a-guard)                                                                                                    | none — the boundary case the guide names                                  |

The repository typechecks and lints these files, so an example cannot drift from
the rules it demonstrates.
