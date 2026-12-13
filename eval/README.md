# Skill trigger evaluation

Measures whether the model loads `skills/effect-conventions/SKILL.md` for a task
that should match it, and leaves it unread for a task that should not.

## Run

```sh
bun run eval:skill
bun run eval:skill --case wiring
bun run eval:skill --force
bun run eval:skill --checksum
```

Requires `pi` on `PATH`, a logged-in provider, and network access. Each case
starts one non-interactive session with `read` as the only tool and
`--no-session`.

The runner builds a throwaway project with the package linked under
`node_modules/@ftrdotdev/effect-conventions` and the skill copied to
`.agents/skills/effect-conventions`. Pi trusts a project `.agents/skills`
directory only after a trust decision, so the run uses a temporary agent
directory with `defaultProjectTrust: "always"`; every other agent file is
symlinked from the real one, so the credentials are the same.

The run is not part of `bun run check`. It calls a paid provider, and its result
is a property of the model, not of the repository.

## Cache

`eval/last-run.json` records the input checksum, the verdict and the accepted
cases. The checksum covers `skills/effect-conventions/SKILL.md` and
`eval/cases.json`. When it matches, the runner prints the cached result and exits
without starting a model. `--force` reruns; `--case` always runs one case and
does not overwrite the full-run cache. Bump `CACHE_VERSION` in `trigger.ts` when
the runner or model flow changes.

## Models

| Order    | Model                             | Role                                   |
| -------- | --------------------------------- | -------------------------------------- |
| default  | `opencode-go/deepseek-v4.1-flash` | Runs every case                        |
| fallback | `opencode-go/deepseek-v4-pro`     | Runs a case again when flash disagrees |

A case passes on either model. The table prints which model triggered and which
model ran.

## Cases

`cases.json` holds three trigger cases (a service and its layers, an Oxlint
finding, wiring the presets) and one no-trigger case (a CSS rename). A trigger
case passes when the session read `SKILL.md`; a no-trigger case passes when it
did not.

## Limits

- One run per case: this is a smoke test, not a trigger rate.
- Only the trigger is measured. The answer is not graded for correctness.
- The skill is copied into the project, so pi's discovery path runs; the
  package's own `init` is not exercised.

`RESULTS.md` records the most recent run.
