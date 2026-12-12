# Adoption

Adopt in steps. Existing Effect code will report findings on the first run; do not
switch rules off to reach a green gate. Fix in the order below, and record each
deviation with its reason in `oxlint.config.ts`.

## Three levels

| Level         | Extend                                                        | What you get                                                          |
| ------------- | ------------------------------------------------------------- | --------------------------------------------------------------------- |
| Rules only    | `rulesOnly` from `@ftrdotdev/effect-conventions/oxlint/rules` | The ten structural rules; no `@effect/tsgo` dependency                |
| `recommended` | `recommended` from `@ftrdotdev/effect-conventions/oxlint`     | The four upstream presets and the ten rules at the guide's severities |
| `strict`      | `strict` from `@ftrdotdev/effect-conventions/oxlint`          | Everything at `error`, including the `effectNative` set               |

`rulesOnly` suits a repository that has not adopted the type-aware presets: no
patch, no `--type-aware` run, and the conventions a syntax tree decides still
fail.

```ts
import { defineConfig } from "oxlint";
import { ignorePatterns, rulesOnly } from "@ftrdotdev/effect-conventions/oxlint/rules";

export default defineConfig({ ignorePatterns, extends: [rulesOnly] });
```

## First pass, in this order

Each step removes the most findings for the least risk.

1. `no-ok-union`: convert one module at a time; the call sites change with it.
2. `no-deep-effect-import`: rewrite the imports. No behaviour change.
3. `effect-data-module-alias`: add the alias. No behaviour change, except where a
   shadowed global was already broken.
4. `named-span`: name each `Effect.fn`. No behaviour change.
5. `layer-binding`: move each static layer to module scope and rename it. The
   first change that touches call sites: `TrackerStore.layer` becomes `TrackerStoreLayer`.
6. `inline-service-shape`: inline each shape. Type-only change.
7. `match-over-switch`: convert the value-returning switches, one module at a time.
8. `union-constructor`: add the object, then route construction through it.
9. `no-by-index-read`: add `at` where the pairing exists, then replace reads.
10. `no-fallback-beside-exhaustive`: remove the fallback or the exhaustive arm. It
    has no false positive, and the gate denies warnings, so it fails there.

## Overrides a repository usually needs

Each entry is a scope, not a rule exception, so it stays correct as the code
changes.

```ts
import { defineConfig } from "oxlint";
import { effectNativeOff, recommended } from "@ftrdotdev/effect-conventions/oxlint";

export default defineConfig({
  ignorePatterns: ["node_modules/**", "**/dist/**"],
  extends: [recommended],
  overrides: [
    {
      // Repository tooling runs outside any Effect runtime: no API to migrate a
      // platform global to.
      files: ["**/scripts/**", "**/*.mjs"],
      rules: { ...effectNativeOff },
    },
    {
      // A package with no `effect` dependency cannot satisfy the native rules.
      files: ["packages/<no-effect-package>/**"],
      rules: { ...effectNativeOff },
    },
    {
      // The one accepted Promise boundary, named by the module it wraps.
      files: ["packages/<pkg>/src/<boundary>.ts"],
      rules: { "effecttsgo/async-function": "off", "effecttsgo/new-promise": "off" },
    },
    {
      // A CLI prints its result: stdout is output, not a diagnostic.
      files: ["packages/<pkg>/src/main.ts"],
      rules: {
        "effecttsgo/global-console": "off",
        "effecttsgo/global-console-in-effect": "off",
      },
    },
  ],
});
```

## Suppressing one line

Suppress the line, not the rule, and state the reason:

```ts
// oxlint-disable-next-line @ftrdotdev/effect-conventions/layer-binding -- generated: the name is the generator's
export const generated_layer = Layer.succeed(…);
```

A suppression without a reason is a review finding. A suppression that outlives
one change belongs in `oxlint.config.ts`.

## Moving from a repository-local plugin

Two repositories shipped the same six rules in
`oxlint-plugins/effect-conventions.ts` before this package existed.

1. Add this preset beside the local plugin. Both can load at once.
2. Turn off the local rules one at a time as the shared ones report the same
   findings.
3. Delete the local plugin and its `jsPlugins` entry.

The shared rules are supersets: `layer-binding` also reports a static layer, and
`no-deep-effect-import` covers `Match` and the four data modules as well as
`Result`, `Option`, `Effect` and `Schema`.

## Keep the docs reachable

Link `node_modules/@ftrdotdev/effect-conventions/docs/effect-conventions.md` from
`AGENTS.md`. Add `effect-conventions doctor` to the gate when the repository pins
its own versions.
