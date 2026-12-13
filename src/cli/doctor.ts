/**
 * `doctor`: report whether this repository still matches the combination this
 * package tests.
 *
 * Every check answers one question a person can act on. A failure means the
 * toolchain cannot report what the guide promises; a warning means it probably
 * works, but one piece is missing or drifted.
 */
import { Array as Arr, Effect, FileSystem, Path, String as Str } from "effect";
import type { PlatformError } from "effect/PlatformError";

import {
  declaredVersion,
  extendsSharedPreset,
  findConfigFiles,
  installedPackageVersion,
  isJsonConfig,
  OXFMT_CONFIG_FILES,
  OXLINT_CONFIG_FILES,
  readJsonOrUndefined,
  readTextOrEmpty,
  type Manifest,
} from "./files.ts";
import { PINNED, type Engine, type PinnedPackage } from "./versions.ts";

export type Status = "ok" | "warn" | "fail";

export interface Check {
  readonly label: string;
  readonly status: Status;
  readonly detail: string;
}

export interface DoctorReport {
  readonly checks: readonly Check[];
  readonly ok: boolean;
}

export interface DoctorOptions {
  /** `init --no-patch` skipped the patch on purpose; report it without failing. */
  readonly skipPatch?: boolean;
}

const check = (label: string, status: Status, detail: string): Check => ({ label, status, detail });

/** The engine a lint script names, when it names one. */
const engineOf = (lintScript: string | undefined): Engine =>
  lintScript !== undefined && Str.includes(lintScript, "--tsrs-lint") ? "tsrs" : "tsgolint";

export const runDoctor = (
  cwd: string,
  options: DoctorOptions = {},
): Effect.Effect<DoctorReport, PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const checks: Check[] = [];
    const manifestPath = path.join(cwd, "package.json");
    const read = yield* Effect.result(readJsonOrUndefined<Manifest>(manifestPath));
    if (read._tag === "Failure") {
      return {
        checks: [
          check("package.json", "fail", `cannot read ${manifestPath}: ${read.failure.message}`),
        ],
        ok: false,
      };
    }
    const manifest = read.success;
    if (manifest === undefined) {
      return { checks: [check("package.json", "fail", `no package.json in ${cwd}`)], ok: false };
    }

    const lintScript = manifest.scripts?.lint;
    const engine = engineOf(lintScript);
    checks.push(
      check(
        "type-aware engine",
        engine === "tsrs" ? "ok" : "warn",
        engine === "tsrs"
          ? "tsrs, through `effect-tsgo --tsrs-lint`"
          : "tsgolint, through `effect-tsgo`; tsrs starts faster where it is available",
      ),
    );

    const ownDeclared = declaredVersion(manifest, "@ftrdotdev/effect-conventions");
    const ownInstalled = yield* installedPackageVersion(cwd, "@ftrdotdev/effect-conventions");
    checks.push(
      ownInstalled !== undefined
        ? check("effect-conventions", "ok", `installed at ${ownInstalled}`)
        : ownDeclared === undefined
          ? check("effect-conventions", "fail", "not listed in package.json")
          : check("effect-conventions", "warn", `declared ${ownDeclared} but not installed`),
    );

    // The pinned set, one row per package the engine needs.
    const enginePackage: readonly PinnedPackage[] = [
      engine === "tsrs" ? "tsrs" : "oxlint-tsgolint",
    ];
    const wanted: readonly PinnedPackage[] = [
      "@effect/tsgo",
      "oxlint",
      "oxfmt",
      "typescript",
      ...enginePackage,
    ];
    for (const name of wanted) {
      const pinned = PINNED[name];
      const declared = declaredVersion(manifest, name);
      const installed = yield* installedPackageVersion(cwd, name);
      checks.push(
        installed === undefined
          ? check(
              name,
              "fail",
              declared === undefined
                ? `not installed; the tested version is ${pinned}`
                : `not installed; declared ${declared}; the tested version is ${pinned}`,
            )
          : installed === pinned
            ? check(name, "ok", installed)
            : check(name, "warn", `installed ${installed}; the tested version is ${pinned}`),
      );
    }

    // The config that carries the presets.
    const lintConfigs = yield* findConfigFiles(cwd, OXLINT_CONFIG_FILES);
    const lintConfigName = lintConfigs[0];
    const lintConfig =
      lintConfigName === undefined ? "" : yield* readTextOrEmpty(path.join(cwd, lintConfigName));
    if (lintConfigs.length > 1) {
      checks.push(
        check(
          "Oxlint config",
          "fail",
          `multiple configs found (${Arr.join(lintConfigs, ", ")}); Oxlint refuses a directory with two`,
        ),
      );
    } else {
      checks.push(
        lintConfigName === undefined
          ? check("oxlint.config.ts", "fail", "missing")
          : isJsonConfig(lintConfigName)
            ? check(
                lintConfigName,
                "fail",
                "a JSON Oxlint config cannot extend the shared preset; move it to oxlint.config.ts",
              )
            : extendsSharedPreset(lintConfig)
              ? check(lintConfigName, "ok", "extends the shared preset")
              : check(
                  lintConfigName,
                  "fail",
                  "does not import @ftrdotdev/effect-conventions/oxlint",
                ),
      );
    }

    // Oxfmt has the same one-config rule; report a competing pair even though
    // its contents are not otherwise checked here.
    const fmtConfigs = yield* findConfigFiles(cwd, OXFMT_CONFIG_FILES);
    if (fmtConfigs.length > 1) {
      checks.push(
        check(
          "Oxfmt config",
          "fail",
          `multiple configs found (${Arr.join(fmtConfigs, ", ")}); Oxfmt refuses a directory with two`,
        ),
      );
    }

    // The diagnostic owner.
    const tsconfig = yield* readTextOrEmpty(path.join(cwd, "tsconfig.json"));
    if (tsconfig === "") {
      checks.push(check("tsconfig.json", "fail", "missing"));
    } else if (!Str.includes(tsconfig, "@effect/language-service")) {
      checks.push(
        check(
          "tsconfig.json",
          "warn",
          "no @effect/language-service plugin; the editor gets no quickinfo",
        ),
      );
    } else {
      checks.push(
        /"diagnostics"\s*:\s*false/.test(tsconfig)
          ? check("tsconfig.json", "ok", "language service with diagnostics off")
          : check("tsconfig.json", "warn", "diagnostics are on; Oxlint already reports each issue"),
      );
    }

    checks.push(
      lintScript === undefined
        ? check("lint script", "fail", "no lint script")
        : Str.includes(lintScript, "effect-tsgo")
          ? check("lint script", "ok", lintScript)
          : check(
              "lint script",
              "warn",
              `runs bare oxlint (${lintScript}); use effect-tsgo so the patched binding loads`,
            ),
    );

    // The patch, read from the file it rewrites.
    const oxlintTypes = yield* readTextOrEmpty(
      path.join(cwd, "node_modules", "oxlint", "dist", "index.d.ts"),
    );
    checks.push(
      Str.includes(oxlintTypes, "effecttsgo/")
        ? check("patch", "ok", "the patched Oxlint binding and types are in place")
        : options.skipPatch === true
          ? check(
              "patch",
              "warn",
              "skipped by --no-patch; run `effect-tsgo patch --typescript --oxlint` before linting",
            )
          : oxlintTypes === ""
            ? check("patch", "fail", "oxlint is not installed")
            : check("patch", "fail", "run `effect-tsgo patch --typescript --oxlint`"),
    );

    const engineBinary = path.join(
      cwd,
      "node_modules",
      ".bin",
      engine === "tsrs" ? "tsrs" : "tsgolint",
    );
    checks.push(
      (yield* fileSystem.exists(engineBinary))
        ? check("engine binary", "ok", path.relative(cwd, engineBinary))
        : check("engine binary", "warn", `${engine} is not installed`),
    );

    // The skill, which is how an agent finds the guide.
    checks.push(
      (yield* fileSystem.exists(
        path.join(cwd, ".agents", "skills", "effect-conventions", "SKILL.md"),
      ))
        ? check("skill", "ok", ".agents/skills/effect-conventions")
        : check(
            "skill",
            "warn",
            "not copied; run `effect-conventions init --skill` or copy it by hand",
          ),
    );

    // The integration every repository keeps: does the gate run lint?
    const checkScript = manifest.scripts?.check;
    const checkRunsLint =
      checkScript !== undefined && /\b(?:lint|effect-tsgo|oxlint)\b/.test(checkScript);
    checks.push(
      checkScript === undefined
        ? check("check script", "warn", "no check script; the gate does not run the presets")
        : checkRunsLint
          ? check("check script", "ok", checkScript)
          : check(
              "check script",
              "warn",
              `does not run lint (${checkScript}); add the lint script to the gate`,
            ),
    );

    return { checks, ok: Arr.every(checks, (entry) => entry.status !== "fail") };
  });

/** The widths a table needs, given the rows it prints. */
export const columnWidths = (checks: readonly Check[]): { label: number; detail: number } => ({
  label: Math.max(...Arr.map(checks, (entry) => entry.label.length), "check".length),
  detail: Math.max(...Arr.map(checks, (entry) => entry.detail.length), "detail".length),
});
