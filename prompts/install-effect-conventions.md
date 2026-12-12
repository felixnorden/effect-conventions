---
description: Install and verify the Effect conventions (Oxlint presets, plugin, docs, skill)
argument-hint: "[path or package to scope]"
---

Wire this repository into `@ftrdotdev/effect-conventions`, then prove the setup.
Scope: ${@:-the repository root}.

## 1. Inspect before you change

- Read `package.json`: workspaces, existing scripts, and the `packageManager`
  field.
- Read the lockfile to confirm the package manager:
  `bun.lock`/`bun.lockb`, `pnpm-lock.yaml`, `yarn.lock`, or
  `package-lock.json`. `init` follows the lockfile and drives that manager's add
  command; it defaults to Bun only when no lockfile exists. If
  `packageManager` and the lockfile disagree, report it before changing
  anything. Do not create a second lockfile. When only `packageManager` names a
  manager, use `init --no-install`, then install with that manager.
- Read the Oxlint config under every name Oxlint accepts:
  `oxlint.config.{ts,mts,cts,js,mjs,cjs}` or `.oxlintrc.json(c)`.
- Read the Oxfmt config under every name Oxfmt accepts:
  `oxfmt.config.{ts,mts,cts,js,mjs,cjs}` or `.oxfmtrc.json(c)`.
- Both tools refuse a directory that holds two configs. Report every name present.
- Read `tsconfig.json` for an existing `@effect/language-service` plugin block.
- Report what exists. Do not overwrite a config this tool did not write.

A `.oxlintrc.json` or `.oxlintrc.jsonc` cannot extend the shared named preset.
Stop and report it: the file has to move to `oxlint.config.ts` (or another
ESM config that can import the preset) before `init` can wire the preset.
`init` will not write beside it.

## 2. Run the setup

```sh
npx @ftrdotdev/effect-conventions init --dry-run
npx @ftrdotdev/effect-conventions init
```

`init` adds the package itself; there is no separate `bun add`.

The CLI runs on Node 22.18 or newer; it detects the lockfile and drives that
package manager for the install. `--dry-run` prints every file and command before
anything changes.

What must exist afterwards:

- An Oxlint config (normally `oxlint.config.ts`) extending `recommended` from
  `@ftrdotdev/effect-conventions/oxlint`, with `ignorePatterns` and the preset
  last. An existing `oxlint.config.{mts,js,mjs}` keeps its name;
  `--force` replaces an ESM config in place, never a JSON or CommonJS one.
- An Oxfmt config (normally `oxfmt.config.ts`) with
  `ignorePatterns: ["**/dist/**"]`. A JSON Oxfmt config is fine; add the key
  there. `--force` still never replaces it.
- `tsconfig.json` carrying `@effect/language-service` with `diagnostics: false`.
- scripts: `lint`, `lint:fix`, `fmt`, `fmt:check`, `postinstall` (the tsgo
  patch), and `check`.
- `.agents/skills/effect-conventions/SKILL.md`.

## 3. Prove the toolchain

```sh
npx effect-conventions doctor
bun run lint
```

`doctor` must report the pinned combination. `lint` must run through
`effect-tsgo` with the engine `init` selected (`--tsrs-lint` for `tsrs`, no flag
for `tsgolint`), not the bare `oxlint` binary.

## 4. Fix the first findings, in this order

`no-ok-union` → `no-deep-effect-import` → `effect-data-module-alias` →
`named-span` → `layer-binding` → `inline-service-shape` →
`match-over-switch` → `union-constructor` → `no-by-index-read` →
`no-fallback-beside-exhaustive`.

Read `node_modules/@ftrdotdev/effect-conventions/docs/rules/<rule>.md` before
editing. Fix the code. Do not disable a rule; when a path genuinely has no Effect
runtime, add the shared scope override from
`node_modules/@ftrdotdev/effect-conventions/docs/adoption.md`.

## 5. Report

State, in this order:

1. the files written or changed;
2. `doctor` output, verbatim;
3. the findings that remain, each with the rule name and the file:line;
4. anything you disabled, with the reason and the scope.
