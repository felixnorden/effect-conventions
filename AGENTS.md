# Effect conventions

One team's Effect conventions, packaged: ten structural Oxlint rules, two
presets, a guide, compiling examples and a setup CLI. The rules extend the
`@effect/tsgo` presets; upstream keeps every type-aware Effect diagnostic.

The authoritative reasoning is [`docs/effect-conventions.md`](docs/effect-conventions.md).
Read it before the first line of Effect code. The exemplars are in
[`examples/`](examples/README.md); copy their shape and their names.

In a consuming repository the package is a devDependency, so every path on this
page also resolves under
`node_modules/@ftrdotdev/effect-conventions/`.

## Contents

- [Wiring a repository](#wiring-a-repository)
- [The ten rules, and the fix](#the-ten-rules-and-the-fix)
- [Where the detail is](#where-the-detail-is)
- [Skill evaluation](#skill-evaluation)
- [Working in this repository](#working-in-this-repository)
  - [The gate](#the-gate)
  - [Adding or changing a rule](#adding-or-changing-a-rule)
  - [The CLI](#the-cli)
  - [Docs](#docs)
  - [Versions](#versions)
  - [Releases](#releases)

## Wiring a repository

One command:

```sh
npx @ftrdotdev/effect-conventions init
```

`init` adds itself and the pinned toolchain, runs `effect-tsgo patch`, writes
`oxlint.config.ts` and `oxfmt.config.ts`, adds the language-service block and
the scripts, copies the skill, then runs `doctor` and exits with its verdict.
`--dry-run` prints the plan and stops before the first change. The CLI runs on
Node 22.18 or newer (`engines.node`); Bun runs it too. It drives whichever package
manager the lockfile names.

The manual path is [`docs/install.md`](docs/install.md). What must hold:

1. `oxlint.config.ts` extends the preset, with the preset last:

   ```ts
   import { defineConfig } from "oxlint";
   import { ignorePatterns, recommended } from "@ftrdotdev/effect-conventions/oxlint";

   export default defineConfig({ ignorePatterns, extends: [recommended] });
   ```

   `ignorePatterns` belongs in the root config because Oxlint does not merge it
   through `extends`, and a walk into `node_modules` finds a dependency's own
   config and registers this plugin twice.

   The JSON forms cannot carry the preset: a `.oxlintrc.json` cannot extend a
   named config, and Oxlint and Oxfmt each refuse a directory with two configs.
   Move the JSON config to `oxlint.config.ts`; the CLI detects the JSON name and
   refuses to write beside it.

2. `tsconfig.json` carries `@effect/language-service` with `diagnostics: false`.
   Oxlint is the only owner of the Effect diagnostics; the official setup guide
   recommends the same so a finding does not appear twice.

3. The default engine is `oxlint-tsgolint`; `postinstall` patches Oxlint, but run
   it through `effect-tsgo` because the pinned `0.76.2` bare binary still misses
   type-aware Effect rules:

   ```sh
   effect-tsgo oxlint --type-aware --deny-warnings --ignore-pattern "node_modules/**" .
   ```

   `init --engine tsrs`, or a repository that already has `tsrs`, writes
   `effect-tsgo --tsrs-lint oxlint --type-aware` instead; the wrapper selects
   the patched `tsrs` build. On a read-only package store, the same commands work
   without patching.

4. `npx effect-conventions doctor` reports the installed versions, the config,
   the patch and the skill. It exits 1 when a required piece is missing or broken;
   a version drift is a warning.

## The ten rules, and the fix

| Rule                            | When it reports, do this                                                                                                                                 |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `no-ok-union`                   | Replace `{ ok: true } \| { ok: false }` with `Result.Result<Value, Failure>`, narrow with `Result.isSuccess`.                                            |
| `layer-binding`                 | Move the layer out of the class to `export const <Service>Layer`. Rename `liveLayer`/`TestXLayer` to `<Service>Layer`/`<Service>TestLayer`.              |
| `no-deep-effect-import`         | Import from `"effect"`, not `"effect/Result"`. Keep `effect/FileSystem` and other unstable paths deep.                                                   |
| `inline-service-shape`          | Write the service shape inline in `Context.Service<Self, { … }>()`. A named interface is for a value the service carries.                                |
| `union-constructor`             | Add `const SETTLE_DECISION = { … }` beside `SettleDecision`, and build every variant through it.                                                         |
| `match-over-switch`             | Convert the value-returning `switch` to `Match.value(x).pipe(Match.discriminators("kind")({ … }), Match.exhaustive)`. Keep `switch` for `void` dispatch. |
| `no-fallback-beside-exhaustive` | Remove `Match.orElse`/`Match.otherwise` from a chain that has `Match.exhaustive`. A closed union has no fallback.                                        |
| `named-span`                    | Write `Effect.fn("Service.method")`. Use `Effect.fnUntraced` for a helper inside a method.                                                               |
| `effect-data-module-alias`      | `import { Array as Arr, String as Str, Record as Rec, Number as Num } from "effect"`.                                                                    |
| `no-by-index-read`              | Read a `…ByIndex` array with `at(values, index)`, never `values[index] ?? default`.                                                                      |

`recommended` warns on all ten; `strict` raises all ten to `error`. The gate still
fails on a warning, because `init` writes `--deny-warnings`.

## Where the detail is

| You need                                        | Read                                                       |
| ----------------------------------------------- | ---------------------------------------------------------- |
| The reasoning behind a rule                     | [`docs/effect-conventions.md`](docs/effect-conventions.md) |
| The premise, fix and exceptions for one finding | `docs/rules/<rule>.md`                                     |
| A module to reach for before a primitive        | [`docs/tools.md`](docs/tools.md)                           |
| What upstream owns, and why a rule is missing   | [`docs/upstream.md`](docs/upstream.md)                     |
| Every upstream rule this package changes        | [`docs/overrides.md`](docs/overrides.md)                   |
| The order to fix an existing repository         | [`docs/adoption.md`](docs/adoption.md)                     |
| The pinned toolchain and the lint command       | [`docs/versions.md`](docs/versions.md)                     |
| The setup steps by hand                         | [`docs/install.md`](docs/install.md)                       |

## Skill evaluation

`bun run eval:skill` measures whether the skill triggers: it installs the skill
into a throwaway project and checks whether a non-interactive session read
`SKILL.md`. Flash runs first; pro reruns a case that disagrees with the case. It
calls a paid provider, so it is not part of `bun run check`. The `eval/`
directory of the source repository documents the cases and the latest run.
`eval/last-run.json` caches the result by the `SKILL.md` and `cases.json`
checksum; the runner skips the paid sessions until either changes. Use
`--force` to rerun, or bump `CACHE_VERSION` in `eval/trigger.ts` when the runner
or model flow changes.

## Working in this repository

### The gate

`bun run check` runs format, typecheck, build, lint with `--deny-warnings`, and
the tests. It must exit 0. Never suppress a rule to reach it: fix the code, or
record the deviation with its reason in `oxlint.config.ts` and in
`docs/overrides.md`.

### Adding or changing a rule

1. `src/oxlint/rules/<name>.ts` — the rule, with `meta.docs.url` built from
   `docsUrl("<name>")`.
2. `src/oxlint/rules-only.ts` — one severity, `warn`. `strict` maps the table to
   `error`.
3. `docs/rules/<name>.md` — the five sections, at most 55 lines, metadata first.
4. `docs/rules/README.md` — one catalog row.
5. `src/oxlint/rules.test.ts` — one case per reported shape. `presets.test.ts`
   and `docs.test.ts` check the naming, the severity and the template.
6. If the rule overlaps an upstream rule, add the row in `docs/upstream.md`. If
   it changes an upstream severity, add the row in `docs/overrides.md`.

### Docs

The README stays under 110 lines, the guide under 280, a rule page under 55.
State the premise and the reason; cut filler. Every relative link is checked by
`src/docs.test.ts`, including this file.

### The CLI

`src/cli` runs on Effect and `effect/cli`; `src/oxlint` is the Oxlint plugin and
stays outside Effect. `effectNative` is enabled for `src/cli` only, so a platform
global there has a replacement; the plugin and its tests are exempt.

### Versions

`src/cli/versions.ts` is the pin. `docs/versions.md`, `docs/install.md` and the
README repeat it, and `src/docs.test.ts` fails when one drifts. Bump all four in
one change, then run `bun run check`.

### Releases

Every change that ships needs a changeset:

```sh
bunx changeset
```

Commit the generated `.changeset/*.md`. `bun run version` applies the pending
changesets to `package.json` and `CHANGELOG.md`; `bun run release` publishes and
tags the result. Publishing needs npm 2FA. Do not edit `package.json`'s version
by hand.
