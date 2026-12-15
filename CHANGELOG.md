# Changelog

## 0.1.2

### Patch Changes

- Bump the pinned toolchain to `@effect/tsgo@0.78.0` and `tsrs@7.1.0-rc.3`; default `init` to `oxlint-tsgolint` with patched `oxlint`, keep `tsrs` auto-selection and wrapper support, and hand static layer checks to upstream `effecttsgo/no-static-layer-on-service`.
- Point the skill at upstream rule pages and keep unrelated CSS/styling edits out of its trigger scope.

## 0.1.1

### Patch Changes

- Report `this.toLayer` and module `.layer` constructors, restrict layer naming to
  module-level bindings, reject variant words inside PascalCase stems, and stop
  treating arbitrary calls with a layer argument as layer bindings.
- Cover optional and string-key `ok`/`kind` arms, extra union arms, empty
  constructors, destructuring writes, wrapped and anonymous layers, bare fallback
  references, class-expression tags, deep re-exports, and type-only imports.
- Keep the dependencies `init` installs when it writes the generated scripts;
  detect a non-first `plugins` block; and report multiple Oxlint or Oxfmt configs.
- Tighten `no-ok-union` to exactly one success arm and one failure arm.
- Clean `dist` before each build, and make `doctor` warn when the check script
  does not run lint.

## 0.1.0

First release.

### Rules

Ten structural Oxlint rules, one module each. `recommended` reports all ten as
warnings; `strict` raises all ten to errors, the same ladder as the upstream
presets.

- `no-ok-union` and `no-fallback-beside-exhaustive` cover defects whose cost is silent.
- `layer-binding`, `no-deep-effect-import`, `inline-service-shape`,
  `union-constructor`, `match-over-switch`, `named-span`,
  `effect-data-module-alias` and `no-by-index-read` cover a name or a shape.

Six rules came from the plugin two repositories shared; four are new, and one
candidate — a tag-key format rule — was dropped because
`effecttsgo/deterministic-keys` already owns it and prints the expected key.

### Presets

`recommended` and `strict`, on top of the `@effect/tsgo` presets, plus
`effectNativeOff` derived from the upstream set so it cannot drift.

### Conventions change

A layer is a module-level `<Service>Layer` binding, not a `static` member of the
service class. `effecttsgo/no-static-layer-on-service` will own the static case
once it ships in a pinned release.

### Elsewhere

- `init` and `doctor` detect the JSON config forms (`.oxlintrc.json`,
  `.oxlintrc.jsonc`, `.oxfmtrc.json`, `.oxfmtrc.jsonc`) and refuse to write a
  competing config.
- The guide, ten rule pages, a tools page, an upstream comparison, install,
  adoption, and version pages.
- Rule ids carry the package prefix: `@ftrdotdev/effect-conventions/<rule>`.
- Four compiling examples.
- A skill trigger evaluation on `deepseek-v4.1-flash`, with `deepseek-v4-pro`
  as the fallback (`bun run eval:skill`).
- The CLI is built on Effect and `effect/cli`, runs on Node 22.18+ (Bun runs it
  too), and dogfoods the `effectNative` preset for `src/cli`.
- An agent skill, and an `AGENTS.md` the skill defers to for wiring and the
  one-line fixes.
- An install prompt, shipped as a Pi package command (`/install-effect-conventions`).
- `effect-conventions init | doctor | print-prompt`.
