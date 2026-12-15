import { Array as Arr } from "effect";

/**
 * The toolchain this package tests against.
 *
 * `init` installs exactly these versions and `doctor` compares what is installed
 * with them. `effect` is not here: it is the consuming repository's dependency,
 * not a tool, and this package never imports it at runtime.
 * `docs/versions.md` explains why each one is coupled to the others.
 */
export const PINNED = {
  "@effect/tsgo": "0.78.0",
  oxfmt: "0.82.0",
  oxlint: "1.97.0",
  "oxlint-tsgolint": "7.0.2009",
  tsrs: "7.1.0-rc.3",
  typescript: "7.0.2",
} as const;

export type PinnedPackage = keyof typeof PINNED;

/** The type-aware engine the lint scripts call. */
export type Engine = "tsgolint" | "tsrs";

/** Packages `init` adds, in the order the version list reads. */
export const installedPackages = (engine: Engine): readonly PinnedPackage[] =>
  engine === "tsrs"
    ? ["@effect/tsgo", "oxfmt", "oxlint", "tsrs", "typescript"]
    : ["@effect/tsgo", "oxfmt", "oxlint", "oxlint-tsgolint", "typescript"];

/**
 * The lint command. The default `tsgolint` engine runs the patched `oxlint`
 * binary directly after `postinstall` patches it. The opt-in `tsrs` engine uses
 * the `effect-tsgo --tsrs-lint` wrapper to select the patched `tsrs` build.
 *
 * `--ignore-pattern "node_modules/**"` is load-bearing: a walk that reaches
 * `node_modules` finds a dependency's own `oxlint.config.ts`, which registers
 * this plugin a second time and fails the run with "already registered".
 */
export const lintCommand = (engine: Engine, fix = false): string =>
  Arr.join(
    Arr.filter(
      [
        ...(engine === "tsrs" ? ["effect-tsgo", "--tsrs-lint"] : []),
        "oxlint",
        "--type-aware",
        fix ? "--fix" : undefined,
        "--deny-warnings",
        "--ignore-pattern",
        '"node_modules/**"',
        ".",
      ],
      (part): part is string => part !== undefined,
    ),
    " ",
  );

/** The script table `init` adds, keeping any script that already exists. */
export const scripts = (engine: Engine): Readonly<Record<string, string>> => ({
  lint: lintCommand(engine),
  "lint:fix": lintCommand(engine, true),
  fmt: "oxfmt .",
  "fmt:check": "oxfmt --check .",
  postinstall: "effect-tsgo patch --typescript --oxlint",
});

/** The TypeScript plugin block, with Oxlint as the only diagnostic owner. */
export const languageServicePlugin: Readonly<Record<string, unknown>> = {
  name: "@effect/language-service",
  diagnostics: false,
  effectFn: ["span", "untraced", "inferred-span", "suggested-span"],
  refactors: true,
  allowedUnstableApis: [],
};
