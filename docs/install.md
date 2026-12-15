# Install

Two paths: the CLI, or the same steps by hand. Both end in the same files.

## The CLI

```sh
npx @ftrdotdev/effect-conventions init
```

The CLI runs on Node 22.18 or newer (`engines.node`); Bun runs it too. It drives
whichever package manager the lockfile names. It adds itself to the manifest, so there is no separate install
step. `init` runs from the repository root and:

1. detects the package manager from the lockfile (`bun`, `pnpm`, `yarn`, `npm`);
2. adds the pinned toolchain from [`versions.md`](./versions.md);
3. runs `effect-tsgo patch --typescript --oxlint`;
4. writes `oxlint.config.ts` and `oxfmt.config.ts`;
5. adds the language-service block to `tsconfig.json`, with `diagnostics: false`;
6. adds any missing script: `lint`, `lint:fix`, `fmt`, `fmt:check`,
   `postinstall`, `check`;
7. copies the skill into `.agents/skills/effect-conventions/`;
8. runs `doctor` and exits with its verdict.

| Flag            | Effect                                                                          |
| --------------- | ------------------------------------------------------------------------------- |
| `--dry-run`     | Print every file and command, change nothing                                    |
| `--no-install`  | Write the files and the manifest edits, run no command                          |
| `--no-patch`    | Skip `effect-tsgo patch`                                                        |
| `--no-skill`    | Do not copy the skill                                                           |
| `--force`       | Replace an ESM config; JSON and CommonJS stay                                   |
| `--engine tsrs` | Use `tsrs`; otherwise reuse an installed `tsrs` or default to `oxlint-tsgolint` |

`init` refuses to overwrite an existing config it did not write, and prints what
to add instead. That includes the JSON forms: Oxlint reads `.oxlintrc.json` and
`.oxlintrc.jsonc`, Oxfmt reads `.oxfmtrc.json` and `.oxfmtrc.jsonc`, and either
tool refuses a directory that holds two configs. A JSON Oxlint config cannot
extend a named config, so move it to `oxlint.config.ts` before `init` writes one;
for Oxfmt, add `ignorePatterns: ["**/dist/**"]` to the JSON file.

```ts
import { ignorePatterns, recommended } from "@ftrdotdev/effect-conventions/oxlint";

export default defineConfig({ ignorePatterns, extends: [recommended] });
```

Then check the result. `doctor` exits 1 when a required piece is missing or broken; a version drift is a warning:

```sh
npx effect-conventions doctor
```

## By hand

```sh
bun add -d @ftrdotdev/effect-conventions@0.1.1 \
  @effect/tsgo@0.76.2 oxlint@1.97.0 oxlint-tsgolint@7.0.2009 \
  oxfmt@0.82.0 typescript@7.0.2
npx effect-tsgo patch --typescript --oxlint
```

`oxlint-tsgolint` is the default engine; run `effect-tsgo oxlint` so the patched
binding loads (a bare `oxlint` still misses type-aware Effect rules on the pinned
`0.76.2`). For the opt-in `tsrs` engine, install `tsrs@7.1.0-rc.2` instead of
`oxlint-tsgolint@7.0.2009` and use `effect-tsgo --tsrs-lint oxlint` scripts.
`init` reuses `tsrs` when the repository already has it.

The `/oxlint` entry loads the `@effect/tsgo` presets, so `@effect/tsgo` must be
installed; the by-hand command above installs it. `/oxlint/rules` does not need
it.

`oxlint.config.ts`. `ignorePatterns` belongs here because Oxlint does not merge it
through `extends`, and a walk into `node_modules` would load a dependency's own
config and register this plugin twice:

```ts
import { defineConfig } from "oxlint";
import { ignorePatterns, recommended } from "@ftrdotdev/effect-conventions/oxlint";

export default defineConfig({ ignorePatterns, extends: [recommended] });
```

`oxfmt.config.ts`:

```ts
import { defineConfig } from "oxfmt";

export default defineConfig({ ignorePatterns: ["**/dist/**"] });
```

`tsconfig.json`, inside `compilerOptions`:

```jsonc
{
  "plugins": [
    {
      "name": "@effect/language-service",
      "diagnostics": false,
      "effectFn": ["span", "untraced", "inferred-span", "suggested-span"],
      "refactors": true,
      "allowedUnstableApis": [],
    },
  ],
}
```

`package.json` scripts:

```json
{
  "scripts": {
    "lint": "effect-tsgo oxlint --type-aware --deny-warnings --ignore-pattern \"node_modules/**\" .",
    "lint:fix": "effect-tsgo oxlint --type-aware --fix --deny-warnings --ignore-pattern \"node_modules/**\" .",
    "fmt": "oxfmt .",
    "fmt:check": "oxfmt --check .",
    "postinstall": "effect-tsgo patch --typescript --oxlint",
    "check": "bun run fmt:check && bun run lint && bun run typecheck && bun run test"
  }
}
```

## The skill

`init` copies the skill into `.agents/skills/effect-conventions`. To do it by
hand:

```sh
mkdir -p .agents/skills
cp -R node_modules/@ftrdotdev/effect-conventions/skills/effect-conventions .agents/skills/
```

The skill reads the docs from the installed package, so it stays in step with the
rules. Commit `.agents/skills/effect-conventions` when the repository should carry
it for everyone; gitignore it when each machine restores it.

## The prompt

```sh
pi install npm:@ftrdotdev/effect-conventions
```

The Pi package installs the installation prompt as
`/install-effect-conventions`; it does not install the skill, which `init` copies
into the repository. For any other agent,
`npx effect-conventions print-prompt` prints the same text from
[`prompts/install-effect-conventions.md`](../prompts/install-effect-conventions.md).

## After install

Read [`effect-conventions.md`](./effect-conventions.md) once, then run the gate.
Existing Effect code will report findings; work them down in the order
[`adoption.md`](./adoption.md) gives, and record each deviation with its reason in
`oxlint.config.ts`.
