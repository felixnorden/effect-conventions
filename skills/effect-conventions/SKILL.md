---
name: effect-conventions
description: Applies the @ftrdotdev/effect-conventions rules for services and layers, Result/Option modelling, Match branching, Effect.fn spans, module aliases and imports. Use when writing or reviewing Effect code, when an effect-conventions Oxlint finding appears, or when wiring the presets into an oxlint.config.ts. Do not use for unrelated CSS or styling-only edits.
---

# Effect conventions

This skill encodes one team's Effect conventions, shipped as the
`@ftrdotdev/effect-conventions` package: ten Oxlint rules, two presets, a guide
and compiling examples. Never invent a shape: copy the shape and the names from
an exemplar in `examples/`.

The package is a devDependency, so its files sit under
`node_modules/@ftrdotdev/effect-conventions/`:

```
AGENTS.md                    ← the reference: wiring, the ten fixes, this repo
docs/effect-conventions.md   ← read before the first line of Effect code
docs/tools.md               ← a module to reach for before a primitive
docs/rules/README.md        ← the catalog; one page per rule
docs/upstream.md            ← what upstream owns, and why a rule is missing
docs/overrides.md           ← every upstream rule this package changes
docs/adoption.md            ← the order to fix existing code
docs/versions.md            ← the pinned toolchain and the lint command
examples/                   ← service, outcome, match, schema
```

Read `docs/effect-conventions.md` before the first line of Effect code. For an
Effect API question, `node_modules/effect/AGENTS.md` is the library guide. For a
finding, read the page for that rule under `docs/rules/`; the one-line fixes for
all ten are in `AGENTS.md`.

## Workflow

Copy this checklist and tick each item as it holds:

```
Effect conventions:
- [ ] Read the guide section for the shape being written
- [ ] Named the result shape: error channel, `Result`, or `Option`
- [ ] Service shape inline in `Context.Service<Self, { … }>()`
- [ ] Layer at module scope, named `<Service>Layer`
- [ ] Layers composed in one composition root
- [ ] Test through `<Service>TestLayer`
- [ ] Gate passes, and nothing was suppressed
```

Two shapes decide most of the code. A service is a class whose tag holds the
contract inline; a layer is a module-level `const` beside the tag. Copy
`examples/service.ts` for both, `examples/outcome.ts` for a `Result`,
`examples/match.ts` for a closed union, and `examples/schema.ts` for a boundary.

## When a rule reports

1. Read the rule page before editing: local rules under `docs/rules/<rule>.md`;
   upstream `effecttsgo/*` rules under
   `node_modules/@effect/tsgo/docs/rules/<kebab-name>.md`. It states the premise,
   the fix and the exceptions.
2. Fix the code. `recommended` warns and `strict` errors; the repository's gate
   denies warnings, so the finding fails it either way.
3. Re-run the gate. If the finding returns, the fix missed the premise; read the
   page again. A path that genuinely has no Effect runtime gets a scope in
   `oxlint.config.ts` with a reason (`docs/adoption.md` lists the usual ones),
   never a suppression to reach a green gate.

## Wiring is not in this file

If `oxlint.config.ts` does not import `@ftrdotdev/effect-conventions/oxlint`, read
`AGENTS.md` ("Wiring a repository"), then run
`npx effect-conventions doctor` (the CLI needs Node 22.18+). `docs/install.md` is the
manual path. The
config needs `ignorePatterns` as well as `extends`: Oxlint does not merge it
through a preset.

## Reach for the module before the primitive

Before writing a queue, event emitter, lock, cache, ref, stream, retry loop or
counter, read `docs/tools.md`. Effect usually has the construct, and the
`effectNative` rules flag the global form it replaces.

## Do not

- Do not add a second config for the Effect rules; extend the preset.
- Do not suppress a rule to reach a green gate. Fix the code, or record the
  reason in `oxlint.config.ts`.
- Do not copy the guide into a repository doc that drifts; link
  `node_modules/@ftrdotdev/effect-conventions/docs/effect-conventions.md`.
- Do not set `barrelImportPackages` or `namespaceImportPackages` to `effect`;
  both contradict the import convention (`docs/overrides.md`).
