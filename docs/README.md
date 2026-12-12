# Documentation

| Page                                             | Use it when                                        |
| ------------------------------------------------ | -------------------------------------------------- |
| [`effect-conventions.md`](effect-conventions.md) | Before the first line of Effect code               |
| [`tools.md`](tools.md)                           | Before hand-rolling a queue, ref, cache or stream  |
| [`rules/`](rules/README.md)                      | A finding needs its premise and its fix            |
| [`upstream.md`](upstream.md)                     | Adding a rule, or wondering why one is missing     |
| [`overrides.md`](overrides.md)                   | Every upstream rule this package changes           |
| [`install.md`](install.md)                       | Wiring the package into a repository               |
| [`adoption.md`](adoption.md)                     | The first run reports findings on existing code    |
| [`versions.md`](versions.md)                     | Bumping the toolchain, or a lint run behaves oddly |

## Package layout

| Import                                        | What it is                                                                |
| --------------------------------------------- | ------------------------------------------------------------------------- |
| `@ftrdotdev/effect-conventions/oxlint`        | `recommended`, `strict`, `effectNativeOff`, `jsPlugins`, `ignorePatterns` |
| `@ftrdotdev/effect-conventions/oxlint/rules`  | the ten rules alone, no `@effect/tsgo` dependency                         |
| `@ftrdotdev/effect-conventions/oxlint/plugin` | the Oxlint JS plugin                                                      |
| `effect-conventions`                          | the CLI: `init`, `doctor`, `print-prompt`                                 |
| `skills/effect-conventions`                   | the agent skill                                                           |
| `prompts/install-effect-conventions.md`       | the `/install-effect-conventions` prompt                                  |
