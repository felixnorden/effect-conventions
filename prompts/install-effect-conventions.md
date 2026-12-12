---
description: Install and verify the Effect conventions (Oxlint presets, plugin, docs, skill)
argument-hint: "[path or package to scope]"
---

Wire this repository into `@ftrdotdev/effect-conventions`, then prove the setup.
Scope: ${@:-the repository root}.

## 1. Inspect before you change

- Read `package.json`: package manager (lockfile), workspaces, existing scripts.
- Read `oxlint.config.ts` and `oxfmt.config.ts` if they exist.
- Read `tsconfig.json` for an existing `@effect/language-service` plugin block.
- Report what exists. Do not overwrite a config this tool did not write.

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

- `oxlint.config.ts` extending `recommended` from
  `@ftrdotdev/effect-conventions/oxlint`, with the preset last.
- `oxfmt.config.ts`.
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
`effect-tsgo --tsrs-lint oxlint --type-aware`, not the bare `oxlint` binary.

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
