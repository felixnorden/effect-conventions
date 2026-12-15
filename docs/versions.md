# Versions

One combination is tested together. Each component constrains the others, and an
unsupported pair fails in ways that look like rule bugs: a rule the patched Oxlint
does not know, or a type-aware run that reports nothing.

| Component         | Version      | Why                                                         |
| ----------------- | ------------ | ----------------------------------------------------------- |
| `@effect/tsgo`    | `0.76.2`     | Presets, the patched Oxlint binding, the `effecttsgo` rules |
| `oxlint`          | `1.97.0`     | In `0.76.2`'s supported list (`1.94`, `1.96`, `1.97`)       |
| `oxlint-tsgolint` | `7.0.2009`   | The only type-aware backend `0.76.2` supports               |
| `tsrs`            | `7.1.0-rc.2` | The supported type-aware alternative; faster to start here  |
| `oxfmt`           | `0.82.0`     | Formatter; independent of the other four                    |
| `typescript`      | `7.0.2`      | The native compiler `0.76.2` supports                       |

`effect` is not on this list: it is the consuming repository's dependency, not a
tool, and this package never imports it at runtime.

`@effect/tsgo@0.76.2` supports TypeScript `7.0.2`, `7.1.0-beta`, `7.1.1-rc`, and
Oxlint `1.94.0`, `1.96.0`, `1.97.0`. A version outside those lists is not a
supported pair, whatever the package manager resolves. `doctor` reports a version
difference as a warning; a warning is not a supported pair.

## Type-aware linting: `tsgolint` (default) or `tsrs`

| Command                                       | Engine     | Use when                                                         |
| --------------------------------------------- | ---------- | ---------------------------------------------------------------- |
| `effect-tsgo oxlint --type-aware`             | `tsgolint` | Default: wrapper loads the patched binding and `oxlint-tsgolint` |
| `effect-tsgo --tsrs-lint oxlint --type-aware` | `tsrs`     | Opt-in: runs type-aware rules on `tsrs` through the wrapper      |

Both produce the same diagnostics; the config does not change. `tsrs` does not
read `tsgolint`'s Go profiling variables (`OXLINT_TSGOLINT_TRACE`,
`OXLINT_TSGOLINT_CPU`, `OXLINT_TSGOLINT_HEAP`, `OXLINT_TSGOLINT_ALLOCS`).

`postinstall` runs `effect-tsgo patch --typescript --oxlint`. On the pinned
`@effect/tsgo@0.76.2`, run the default path through `effect-tsgo oxlint`: a bare
`oxlint` still fails type-aware Effect rules with `unknown rule: effecttsgo/...`
even after `patch`, because the wrapper supplies the patched linter path. The
upstream Oxlint setup guide documents bare `oxlint` after `patch`; keep the
wrapper until the pinned release matches that behavior. `--tsrs-lint` selects
the patched `tsrs` build. Both wrapper commands also work without patching on
read-only package stores.

Pass `--ignore-pattern "node_modules/**"` whenever the lint path is `.`. Otherwise
the walk reaches `node_modules`, finds a dependency's own `oxlint.config.ts`, and
fails with a duplicate-plugin error naming `@ftrdotdev/effect-conventions`. Naming source
directories avoids the walk.

## What `patch` rewrites

`effect-tsgo patch --typescript --oxlint` changes files inside `node_modules`:

- the TypeScript compiler used by `tsc`;
- the Oxlint native binding, which is what makes the `effecttsgo` rules exist;
- Oxlint's `dist/index.d.ts`, which is what lets `oxlint.config.ts` name those
  rules and typecheck;
- the `tsgolint` binary, when installed.

A read-only package store (pnpm's global store, Yarn PnP, Nix) cannot be patched.
Use the `effect-tsgo <tool>` commands there, and keep `diagnostics: false` in the
TypeScript plugin options either way.

## Upgrading

1. Read the new release notes and its supported-version table.
2. Bump `@effect/tsgo`, `oxlint`, `oxlint-tsgolint`, `tsrs` and `typescript` in
   one change.
3. Run `effect-conventions doctor`, then `bun run check`.
4. Fix every new finding, or record the deviation and its reason in
   `oxlint.config.ts`.
5. Update [`upstream.md`](./upstream.md) when a rule moves into a preset.

A rule that arrives in a preset this package extends reports without a config
change. That is the intended failure mode: the gate catches it here first.
