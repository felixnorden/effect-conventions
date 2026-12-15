/**
 * `init`: write the configuration, install the pinned toolchain, patch it, and
 * copy the skill.
 *
 * Every action is printed before it happens, `--dry-run` prints without acting,
 * and no file this tool did not write is overwritten without `--force`.
 */
import {
  Array as Arr,
  Console,
  Effect,
  FileSystem,
  Path,
  Record as Rec,
  Stream,
  String as Str,
} from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import type { PlatformError } from "effect/PlatformError";

import { CliFailure, CommandFailed, type InvalidJson } from "./errors.ts";
import {
  addCommand,
  copyDirectory,
  declaredVersion,
  detectPackageManager,
  execCommand,
  extendsSharedPreset,
  findConfigFiles,
  installedPackageVersion,
  insertLanguageServicePlugin,
  isJsonConfig,
  OXFMT_CONFIG_FILES,
  OXLINT_CONFIG_FILES,
  readJsonOrUndefined,
  readTextOrEmpty,
  writeJson,
  writeText,
  type Manifest,
  type PackageManager,
} from "./files.ts";
import {
  installedPackages,
  languageServicePlugin,
  PINNED,
  scripts,
  type Engine,
} from "./versions.ts";

export interface InitOptions {
  readonly cwd: string;
  readonly version: string;
  readonly engine?: Engine | undefined;
  readonly dryRun: boolean;
  readonly install: boolean;
  readonly patch: boolean;
  readonly skill: boolean;
  readonly force: boolean;
}

export interface InitResult {
  readonly wrote: readonly string[];
  readonly skipped: readonly { readonly file: string; readonly reason: string }[];
  readonly commands: readonly string[];
  readonly nextSteps: readonly string[];
}

const LINT_CONFIG = `import { defineConfig } from "oxlint";
import { ignorePatterns, recommended } from "@ftrdotdev/effect-conventions/oxlint";

// The shared conventions: the four @effect/tsgo presets, the ten local rules,
// and the severities docs/upstream.md explains. The preset stays last, so its
// severities win over any entry added above it.
export default defineConfig({
  // Oxlint does not merge ignorePatterns through \`extends\`, so the root config
  // carries them: a walk into node_modules would load a dependency's own config.
  ignorePatterns,
  extends: [recommended],
});
`;

const FMT_CONFIG = `import { defineConfig } from "oxfmt";

export default defineConfig({
  ignorePatterns: ["**/dist/**"],
});
`;

/** The skill directory inside this package, for both `src/cli` and `dist/cli`. */
const skillSource = (path: Path.Path): string =>
  path.resolve(import.meta.dirname, "..", "..", "skills", "effect-conventions");

const commandLine = (command: readonly string[]): string => Arr.join(command, " ");

/**
 * Whether a config name is ESM. `.ts`, `.mts` and `.mjs` always are; a `.js`
 * file is ESM only when its package says `"type": "module"`.
 */
const isEsmConfig = (name: string, packageIsEsm: boolean): boolean =>
  /\.(?:ts|mts|mjs)$/.test(name) || (Str.endsWith(name, ".js") && packageIsEsm);

/** Decodes the collected stdout or stderr of a child process. */
const textOf = (chunks: ReadonlyArray<Uint8Array>): string => {
  const decoder = new TextDecoder();
  const parts = Arr.map(chunks, (chunk) => decoder.decode(chunk, { stream: true }));
  return `${Arr.join(parts, "")}${decoder.decode()}`;
};

/** Runs one command and fails with its exit code when it is not zero. */
const run = (
  command: readonly string[],
  cwd: string,
): Effect.Effect<void, CommandFailed | PlatformError, ChildProcessSpawner.ChildProcessSpawner> =>
  Effect.gen(function* () {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const [executable, ...args] = command;
    if (executable === undefined) {
      return yield* CommandFailed.make({
        command: commandLine(command),
        exitCode: -1,
        message: `no executable in \`${commandLine(command)}\``,
      });
    }
    const result = yield* Effect.scoped(
      Effect.gen(function* () {
        const handle = yield* spawner.spawn(ChildProcess.make(executable, [...args], { cwd }));
        const [stdout, stderr] = yield* Effect.all(
          [Stream.runCollect(handle.stdout), Stream.runCollect(handle.stderr)],
          { concurrency: 2 },
        );
        const exitCode = yield* handle.exitCode;
        return { stdout: textOf(stdout), stderr: textOf(stderr), exitCode };
      }),
    );
    if (Str.trim(result.stdout) !== "") yield* Console.log(Str.trimEnd(result.stdout));
    if (Str.trim(result.stderr) !== "") yield* Console.error(Str.trimEnd(result.stderr));
    if (result.exitCode !== 0) {
      return yield* CommandFailed.make({
        command: commandLine(command),
        exitCode: result.exitCode,
        message: `${commandLine(command)} exited with code ${result.exitCode}`,
      });
    }
  });

export const runInit = (
  options: InitOptions,
): Effect.Effect<
  InitResult,
  CliFailure | CommandFailed | InvalidJson | PlatformError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const fileSystem = yield* FileSystem.FileSystem;
    const wrote: string[] = [];
    const skipped: { file: string; reason: string }[] = [];
    const commands: string[] = [];
    const note = (message: string) =>
      Console.log(`${options.dryRun ? "would" : "did"}: ${message}`);

    const manifestPath = path.join(options.cwd, "package.json");
    const manifest = yield* readJsonOrUndefined<Manifest>(manifestPath);
    if (manifest === undefined) {
      return yield* CliFailure.make({
        message: `no package.json in ${options.cwd}; run this from the repository root`,
      });
    }

    let engine: Engine = options.engine ?? "tsgolint";
    if (options.engine === undefined) {
      const existingLint = manifest.scripts?.lint;
      if (
        (existingLint !== undefined && Str.includes(existingLint, "--tsrs-lint")) ||
        declaredVersion(manifest, "tsrs") !== undefined ||
        (yield* installedPackageVersion(options.cwd, "tsrs")) !== undefined
      ) {
        engine = "tsrs";
      }
    }

    const packageIsEsm = manifest.type === "module";
    const manager: PackageManager = yield* detectPackageManager(options.cwd);
    yield* note(`package manager: ${manager}`);

    // Every package.json edit accumulates here, so the file is written once and
    // `--no-install` still records the versions in the manifest.
    let nextManifest: Manifest = manifest;
    let manifestChanged = false;
    const recordDependencies = (entries: readonly { name: string; version: string }[]): void => {
      nextManifest = {
        ...nextManifest,
        devDependencies: {
          ...nextManifest.devDependencies,
          ...Rec.fromEntries(Arr.map(entries, ({ name, version }) => [name, version] as const)),
        },
      };
      manifestChanged = true;
    };

    // 1. The dependencies, at the tested versions.
    const wanted = [
      { name: "@ftrdotdev/effect-conventions", version: options.version },
      ...Arr.map(installedPackages(engine), (name) => ({
        name,
        version: PINNED[name],
      })),
    ];
    const missing = Arr.filter(
      wanted,
      ({ name, version }) => declaredVersion(manifest, name) !== version,
    );
    if (missing.length === 0) {
      yield* note("the pinned dependencies are already listed");
    } else {
      const specs = Arr.map(missing, ({ name, version }) => `${name}@${version}`);
      const command = addCommand(manager, specs);
      commands.push(commandLine(command));
      yield* note(`add ${Arr.join(specs, ", ")}`);
      if (options.install) {
        if (options.dryRun) {
          yield* note(`run ${commandLine(command)}`);
        } else {
          yield* run(command, options.cwd);
          // The package manager just rewrote package.json. Read it back before
          // the script edits below, or the final write drops the new entries.
          const installed = yield* readJsonOrUndefined<Manifest>(manifestPath);
          if (installed !== undefined) nextManifest = installed;
          recordDependencies(missing);
        }
      } else {
        recordDependencies(missing);
        yield* note("record them in package.json; run the install command when ready");
      }
    }

    // 2. The patch, which installs the patched TypeScript and Oxlint binding/types.
    if (options.patch) {
      const patchCommand = execCommand(manager, "effect-tsgo", [
        "patch",
        "--typescript",
        "--oxlint",
      ]);
      commands.push(commandLine(patchCommand));
      if (!options.install) {
        yield* note(`run \`${commandLine(patchCommand)}\` after installing the dependencies`);
      } else if (options.dryRun) {
        yield* note(`run ${commandLine(patchCommand)}`);
      } else {
        yield* run(patchCommand, options.cwd);
      }
    }

    // 3. The two configs.
    // A JS/TS config that imports the preset needs no write; a JSON one cannot
    // import it. `--force` replaces an ESM config at its own path, never a JSON
    // or CommonJS one.
    const lintConfigs = yield* findConfigFiles(options.cwd, OXLINT_CONFIG_FILES);
    const existingLintConfig = lintConfigs[0];
    const lintName = existingLintConfig ?? "oxlint.config.ts";
    const lintPath = path.join(options.cwd, lintName);
    const lintText = existingLintConfig === undefined ? "" : yield* readTextOrEmpty(lintPath);
    const lintHasPreset = extendsSharedPreset(lintText);
    const lintIsJson = existingLintConfig !== undefined && isJsonConfig(existingLintConfig);
    const lintIsEsm =
      existingLintConfig === undefined || isEsmConfig(existingLintConfig, packageIsEsm);
    const writeLint =
      lintConfigs.length === 0 ||
      (lintConfigs.length === 1 && !lintIsJson && lintIsEsm && !lintHasPreset && options.force);
    if (writeLint) {
      yield* note(`write ${lintName}`);
      if (!options.dryRun) yield* writeText(lintPath, LINT_CONFIG);
      wrote.push(lintName);
    } else if (lintConfigs.length > 1) {
      for (const file of lintConfigs) {
        skipped.push({
          file,
          reason:
            "more than one Oxlint config is present; Oxlint refuses a directory with two. " +
            `Found: ${Arr.join(lintConfigs, ", ")}. Remove all but one.`,
        });
      }
    } else if (existingLintConfig !== undefined) {
      skipped.push({
        file: existingLintConfig,
        reason: lintHasPreset
          ? "already extends the shared preset"
          : lintIsJson
            ? "a JSON Oxlint config cannot extend the shared preset; move it to " +
              "oxlint.config.ts (docs/install.md)"
            : lintIsEsm
              ? "already exists. Add `ignorePatterns` and `extends: [recommended]` from " +
                "`@ftrdotdev/effect-conventions/oxlint` by hand, or rerun with --force"
              : "already exists. A CommonJS config cannot load the ESM preset; " +
                "move it to oxlint.config.ts",
      });
    }

    const fmtConfigs = yield* findConfigFiles(options.cwd, OXFMT_CONFIG_FILES);
    const existingFmtConfig = fmtConfigs[0];
    const fmtName = existingFmtConfig ?? "oxfmt.config.ts";
    const fmtPath = path.join(options.cwd, fmtName);
    const fmtIsJson = existingFmtConfig !== undefined && isJsonConfig(existingFmtConfig);
    const fmtIsEsm =
      existingFmtConfig === undefined || isEsmConfig(existingFmtConfig, packageIsEsm);
    if (fmtConfigs.length > 1) {
      for (const file of fmtConfigs) {
        skipped.push({
          file,
          reason:
            "more than one Oxfmt config is present; Oxfmt refuses a directory with two. " +
            `Found: ${Arr.join(fmtConfigs, ", ")}. Remove all but one.`,
        });
      }
    } else if (existingFmtConfig !== undefined && (fmtIsJson || !fmtIsEsm || !options.force)) {
      skipped.push({
        file: existingFmtConfig,
        reason: fmtIsJson
          ? `already exists; add \`ignorePatterns: ["**/dist/**"]\` to it`
          : fmtIsEsm
            ? 'already exists. Add `ignorePatterns: ["**/dist/**"]`, or rerun with --force'
            : 'already exists. Add `ignorePatterns: ["**/dist/**"]`; a CommonJS config is not replaced by --force',
      });
    } else {
      yield* note(`write ${fmtName}`);
      if (!options.dryRun) yield* writeText(fmtPath, FMT_CONFIG);
      wrote.push(fmtName);
    }

    // 4. The TypeScript plugin block, with Oxlint as the only diagnostic owner.
    const tsconfigPath = path.join(options.cwd, "tsconfig.json");
    const tsconfig = yield* readTextOrEmpty(tsconfigPath);
    if (tsconfig === "") {
      skipped.push({ file: "tsconfig.json", reason: "not found; add the plugin block by hand" });
    } else {
      const patched = insertLanguageServicePlugin(tsconfig, languageServicePlugin);
      if (patched.changed) {
        yield* note("add the @effect/language-service plugin to tsconfig.json");
        if (!options.dryRun) yield* writeText(tsconfigPath, patched.text);
        wrote.push("tsconfig.json");
      } else {
        skipped.push({ file: "tsconfig.json", reason: patched.reason ?? "no change" });
      }
    }

    // 5. The scripts, keeping every one that already exists.
    const nextScripts: Record<string, string> = { ...nextManifest.scripts };
    const addedScripts: string[] = [];
    for (const [name, command] of Rec.toEntries(scripts(engine))) {
      const existing = nextScripts[name];
      if (existing !== undefined) {
        // A repository script wins, and the summary says what to append: a
        // dropped `postinstall` would leave the tsgo patch unwired.
        skipped.push({
          file: `package.json scripts.${name}`,
          reason:
            existing === command
              ? "already set"
              : `already exists (\`${existing}\`); append \`${command}\``,
        });
        continue;
      }
      nextScripts[name] = command;
      addedScripts.push(name);
    }
    if (nextScripts.check === undefined) {
      const prefix = manager === "bun" ? "bun run" : `${manager} run`;
      const gate = [`${prefix} fmt:check`, `${prefix} lint`];
      for (const name of ["typecheck", "test"]) {
        if (nextScripts[name] !== undefined) gate.push(`${prefix} ${name}`);
      }
      nextScripts.check = Arr.join(gate, " && ");
      addedScripts.push("check");
    }
    if (addedScripts.length > 0) {
      yield* note(`add scripts: ${Arr.join(addedScripts, ", ")}`);
      nextManifest = { ...nextManifest, scripts: nextScripts };
      manifestChanged = true;
    }

    // 6. The skill, so an agent in this repository can find the guide.
    if (options.skill) {
      const destination = path.join(options.cwd, ".agents", "skills", "effect-conventions");
      const present = yield* fileSystem.exists(path.join(destination, "SKILL.md"));
      if (present && !options.force) {
        skipped.push({
          file: ".agents/skills/effect-conventions",
          reason: "already exists; rerun with --force to replace it",
        });
      } else {
        yield* note(`copy the skill to ${path.relative(options.cwd, destination)}`);
        if (!options.dryRun) yield* copyDirectory(skillSource(path), destination);
        wrote.push(".agents/skills/effect-conventions/SKILL.md");
      }
    }

    if (manifestChanged) {
      if (!options.dryRun) yield* writeJson(manifestPath, nextManifest);
      wrote.push("package.json");
    }

    const doctorCommand = commandLine(execCommand(manager, "effect-conventions", ["doctor"]));
    return {
      wrote,
      skipped,
      commands,
      nextSteps: [
        options.install
          ? doctorCommand
          : options.patch
            ? "install the dependencies, then run the patch"
            : "install the dependencies, then run `effect-conventions doctor`",
        `${manager === "bun" ? "bun run" : `${manager} run`} lint`,
        "read node_modules/@ftrdotdev/effect-conventions/docs/effect-conventions.md",
        "fix findings in the order docs/adoption.md gives",
      ],
    };
  });
