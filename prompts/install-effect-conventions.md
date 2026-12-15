---
description: Install and verify the Effect conventions (Oxlint presets, plugin, docs, skill)
argument-hint: "[path or package to scope]"
---

Wire this repository into `@ftrdotdev/effect-conventions`, then prove the setup.
Scope: ${@:-the repository root}. Run from there, or add `--cwd <scope>`.

## 1. Inspect

- `package.json`: workspaces, scripts, the `packageManager` field.
- The lockfile: `bun.lock`/`bun.lockb`, `pnpm-lock.yaml`, `yarn.lock`, or
  `package-lock.json`. `init` follows it (default Bun) and uses that manager.
  Report multiple lockfiles or a `packageManager` disagreement; never add a second. If only
  `packageManager` names one, use `init --no-install`, then install with it.
- The Oxlint config under any accepted name: `oxlint.config.{ts,mts,cts,js,mjs,cjs}`
  or `.oxlintrc.json(c)`; Oxfmt: `oxfmt.config.{ts,mts,cts,js,mjs,cjs}` or
  `.oxfmtrc.json(c)`. Report every name; both tools refuse two.
- `tsconfig.json` for an existing `@effect/language-service` block.
- The engine in `devDependencies`: `oxlint-tsgolint` (default) or `tsrs`. `init`
  reuses an existing `tsrs`; use `--engine tsrs` to opt in when it is absent.
  Report an existing `oxlint-tsgolint` before replacing it.
- Whether the repo deliberately uses `rulesOnly` (`/oxlint/rules`). That is a
  lower level, not a partial install; confirm before adding the full preset.

A `.oxlintrc.json(c)`, `.cts`, or `.cjs` config cannot load the ESM preset. Stop
and report it: move it to `oxlint.config.ts` (or another ESM config) before
`init` wires the preset. A `.js` config is ESM only when `package.json` has
`"type": "module"`. `init` will not write beside it.

## 2. Run init

```sh
npx @ftrdotdev/effect-conventions init --dry-run
npx @ftrdotdev/effect-conventions init
```

Node 22.18+ is required, or Bun. `--dry-run` prints every file and command first. `init`
installs the pinned packages (no separate add command), patches TypeScript and
Oxlint, writes the configs and scripts, copies the skill, and ends with `doctor`.

Do not pass `--force` unless the user asks: it replaces ESM configs and the
skill. Resolve init's `Left alone` entries; `init` exits 1 while `doctor` fails.
For an existing ESM Oxlint config, add `ignorePatterns` and `extends` by hand.

What good looks like:

- Oxlint extends `recommended` (or an existing `strict`) with `ignorePatterns`,
  preset last; Oxfmt carries `ignorePatterns: ["**/dist/**"]` (JSON is fine).
- `tsconfig.json` has `@effect/language-service` with `diagnostics: false`.
- scripts: `lint`, `lint:fix`, `fmt`, `fmt:check`, `postinstall`, `check`.
- `.agents/skills/effect-conventions/SKILL.md`.

## 3. Prove it

```sh
<pm> exec effect-conventions doctor
<pm> run lint
<pm> run fmt:check
```

Use the repository manager: `bunx`/`bun run`, `pnpm exec`/`pnpm run`,
`yarn`/`yarn run`, or `npx`/`npm run`. `doctor` must report the tested
combination. `lint` must run through `effect-tsgo`, not bare `oxlint`: default
`effect-tsgo oxlint`, opt-in `tsrs` through `effect-tsgo --tsrs-lint oxlint`.
The pinned `0.76.2` bare binary misses type-aware Effect rules even after
`postinstall`. `lint` must deny warnings, and `fmt:check` must pass.

## 4. Fix the findings

Fix in the order `node_modules/@ftrdotdev/effect-conventions/docs/adoption.md`
gives. Read `docs/rules/<rule>.md` beside it before editing. Do not switch a rule
off to get a green gate. Use the scope overrides in `docs/adoption.md`; a line
suppression needs `-- <reason>`; a durable deviation belongs in
`oxlint.config.ts`, with a reason. Rerun `lint` after the fixes.

## 5. Report

1. files written or changed, and every `Left alone` entry with its resolution;
2. `doctor` output, verbatim;
3. remaining findings, with rule name and file:line;
4. anything suppressed, with reason and scope.
