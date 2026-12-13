/**
 * Files, package managers, and the one structured edit `init` makes.
 *
 * Every read and write goes through the `FileSystem` and `Path` services, so a
 * test can provide a layer instead of touching the disk, and `--dry-run` is one
 * flag on the reporter rather than a condition at each call site.
 */
import { Array as Arr, Effect, FileSystem, Option, Path, String as Str } from "effect";
import type { PlatformError } from "effect/PlatformError";

import { InvalidJson } from "./errors.ts";

export type PackageManager = "bun" | "npm" | "pnpm" | "yarn";

/**
 * The config files Oxlint reads, TypeScript first.
 *
 * Oxlint refuses a directory that holds two of them, and a JSON config cannot
 * extend a named config, so `init` must see every name before it writes one.
 */
export const OXLINT_CONFIG_FILES = [
  "oxlint.config.ts",
  "oxlint.config.mts",
  "oxlint.config.cts",
  "oxlint.config.js",
  "oxlint.config.mjs",
  "oxlint.config.cjs",
  ".oxlintrc.json",
  ".oxlintrc.jsonc",
] as const;

/** The config files Oxfmt reads. It refuses a directory that holds two. */
export const OXFMT_CONFIG_FILES = [
  "oxfmt.config.ts",
  "oxfmt.config.mts",
  "oxfmt.config.cts",
  "oxfmt.config.js",
  "oxfmt.config.mjs",
  "oxfmt.config.cjs",
  ".oxfmtrc.json",
  ".oxfmtrc.jsonc",
] as const;

/**
 * Whether a config imports the preset entry, with `recommended` or `strict`.
 *
 * The quote after `oxlint` is deliberate: the rules-only entry
 * (`/oxlint/rules`) must not count as a wired preset.
 */
export const extendsSharedPreset = (text: string): boolean =>
  /from\s+["']@ftrdotdev\/effect-conventions\/oxlint["']/.test(text) &&
  /\b(?:recommended|strict)\b/.test(text);

/** Whether a config file is one of the JSON forms. */
export const isJsonConfig = (name: string): boolean =>
  Str.endsWith(name, ".json") || Str.endsWith(name, ".jsonc");

/** Every config file present in a directory, in the order given. */
export const findConfigFiles = (
  cwd: string,
  names: readonly string[],
): Effect.Effect<readonly string[], PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const found: string[] = [];
    for (const name of names) {
      if (yield* fileSystem.exists(path.join(cwd, name))) found.push(name);
    }
    return found;
  });

/** The package manager the lockfile names, defaulting to Bun. */
export const detectPackageManager = (
  cwd: string,
): Effect.Effect<PackageManager, PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const has = (name: string) => fileSystem.exists(path.join(cwd, name));
    if ((yield* has("bun.lock")) || (yield* has("bun.lockb"))) return "bun";
    if (yield* has("pnpm-lock.yaml")) return "pnpm";
    if (yield* has("yarn.lock")) return "yarn";
    if (yield* has("package-lock.json")) return "npm";
    return "bun";
  });

/** The command that adds devDependencies with one package manager. */
export const addCommand = (
  manager: PackageManager,
  specs: readonly string[],
): readonly string[] => {
  switch (manager) {
    case "bun":
      return ["bun", "add", "-d", ...specs];
    case "npm":
      return ["npm", "install", "--save-dev", ...specs];
    case "pnpm":
      return ["pnpm", "add", "-D", ...specs];
    case "yarn":
      return ["yarn", "add", "-D", ...specs];
  }
};

/** The command that runs a binary the project installed. */
export const execCommand = (
  manager: PackageManager,
  bin: string,
  args: readonly string[],
): readonly string[] => {
  switch (manager) {
    case "bun":
      return ["bunx", bin, ...args];
    case "npm":
      return ["npx", bin, ...args];
    case "pnpm":
      return ["pnpm", "exec", bin, ...args];
    case "yarn":
      return ["yarn", bin, ...args];
  }
};

/** A package.json, as much of it as the CLI reads. */
export interface Manifest {
  readonly name?: string;
  readonly scripts?: Record<string, string>;
  readonly dependencies?: Record<string, string>;
  readonly devDependencies?: Record<string, string>;
  readonly [field: string]: unknown;
}

/** The version a manifest declares, for a dev or runtime dependency. */
export const declaredVersion = (manifest: Manifest, name: string): string | undefined =>
  manifest.devDependencies?.[name] ?? manifest.dependencies?.[name];

/** Reads a text file. */
export const readText = (
  file: string,
): Effect.Effect<string, PlatformError, FileSystem.FileSystem> =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    return yield* fileSystem.readFileString(file);
  });

/** Reads a text file, answering an empty string when it is missing. */
export const readTextOrEmpty = (
  file: string,
): Effect.Effect<string, PlatformError, FileSystem.FileSystem> =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const present = yield* fileSystem.exists(file);
    return present ? yield* fileSystem.readFileString(file) : "";
  });

/** Writes a text file, creating its directory. */
export const writeText = (
  file: string,
  text: string,
): Effect.Effect<void, PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    yield* fileSystem.makeDirectory(path.dirname(file), { recursive: true });
    yield* fileSystem.writeFileString(file, text);
  });

/** Writes JSON with two-space indent and a trailing newline. */
export const writeJson = (
  file: string,
  value: unknown,
): Effect.Effect<void, PlatformError, FileSystem.FileSystem | Path.Path> =>
  writeText(file, `${serialise(value)}\n`);

/**
 * Parses JSON text outside any Effect combinator: the file content is the
 * boundary, and Schema owns the shape from there.
 */
const parseJsonText = (text: string): unknown =>
  // oxlint-disable-next-line effecttsgo/global-json -- package.json is JSON text; the parse is the boundary
  JSON.parse(text);

/** Parses JSON text, reporting the file when it is malformed. */
const parseJson = <T>(file: string, text: string): Effect.Effect<T, InvalidJson> =>
  Effect.try({
    try: () => parseJsonText(text) as T,
    catch: (cause) => InvalidJson.make({ file, message: String(cause) }),
  });

/** Serialises a manifest for disk. */
const serialise = (value: unknown): string =>
  // oxlint-disable-next-line effecttsgo/global-json -- package.json is JSON text; the format is the boundary
  JSON.stringify(value, null, 2);

/** Reads a JSON file, or `undefined` when it is missing. */
export const readJsonOrUndefined = <T>(
  file: string,
): Effect.Effect<T | undefined, PlatformError | InvalidJson, FileSystem.FileSystem> =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const present = yield* fileSystem.exists(file);
    if (!present) return undefined;
    const text = yield* fileSystem.readFileString(file);
    return yield* parseJson<T>(file, text);
  });

/** Whether a JSONC object body has a top-level property with this key. */
const hasTopLevelProperty = (body: string, key: string): boolean => {
  let depth = 0;
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index];
    if (char === '"') {
      const start = index + 1;
      index += 1;
      while (index < body.length) {
        if (body[index] === "\\") index += 2;
        else if (body[index] === '"') break;
        else index += 1;
      }
      if (depth === 0 && Str.slice(body, start, index) === key) {
        let next = index + 1;
        while (next < body.length && /\s/.test(body[next] ?? "")) next += 1;
        if (body[next] === ":") return true;
      }
      continue;
    }
    if (char === "/" && body[index + 1] === "/") {
      const newline = Option.getOrElse(Str.indexOf(Str.slice(body, index + 2), "\n"), () => -1);
      if (newline === -1) return false;
      index = index + 2 + newline;
      continue;
    }
    if (char === "/" && body[index + 1] === "*") {
      const end = Option.getOrElse(Str.indexOf(Str.slice(body, index + 2), "*/"), () => -1);
      if (end === -1) return false;
      index = index + 2 + end + 1;
      continue;
    }
    if (char === "{" || char === "[") depth += 1;
    else if (char === "}" || char === "]") {
      depth -= 1;
      if (depth < 0) return false;
    }
  }
  return false;
};

/**
 * Inserts the Effect language service plugin into a JSONC `tsconfig.json`.
 *
 * A tsconfig carries comments, so this is a text edit rather than a parse and
 * re-serialise: the insertion happens right after the `compilerOptions` brace,
 * at the indentation the file already uses. A file with no `compilerOptions`,
 * or with a `plugins` key already present, is left untouched and reported.
 */
export const insertLanguageServicePlugin = (
  text: string,
  plugin: Readonly<Record<string, unknown>>,
): { readonly text: string; readonly changed: boolean; readonly reason?: string } => {
  if (Str.includes(text, "@effect/language-service")) {
    return { text, changed: false, reason: "the language service plugin is already listed" };
  }
  const compilerOptions = /"compilerOptions"\s*:\s*\{/.exec(text);
  if (compilerOptions === null) {
    return { text, changed: false, reason: "tsconfig.json has no compilerOptions object" };
  }
  const start = compilerOptions.index + compilerOptions[0].length;
  const body = Str.slice(text, start);
  if (hasTopLevelProperty(body, "plugins")) {
    return { text, changed: false, reason: "compilerOptions already holds a plugins array" };
  }
  const propertyIndent = /^\s*?\n([ \t]+)"/.exec(body)?.[1] ?? "  ";
  const itemIndent = `${propertyIndent}  `;
  const object = Arr.join(
    Arr.map(Str.split(stringifyIndented(plugin), "\n"), (line) => `${itemIndent}${line}`),
    "\n",
  );
  const insertion = `\n${propertyIndent}"plugins": [\n${object}\n${propertyIndent}],`;
  return {
    text: `${Str.slice(text, 0, start)}${insertion}${Str.slice(text, start)}`,
    changed: true,
  };
};

/** JSON for the tsconfig insertion, at two-space indent. */
const stringifyIndented = (value: unknown): string =>
  // oxlint-disable-next-line effecttsgo/global-json -- tsconfig.json is JSONC text; the insertion is textual
  JSON.stringify(value, null, 2);

/** Copies a directory tree, replacing the destination. */
export const copyDirectory = (
  from: string,
  to: string,
): Effect.Effect<void, PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    yield* fileSystem.makeDirectory(path.dirname(to), { recursive: true });
    yield* fileSystem.copy(from, to, { overwrite: true });
  });

/**
 * The version actually on disk, read from the installed package's own manifest.
 * A manifest entry says what was asked for; this says what was installed.
 */
export const installedPackageVersion = (
  cwd: string,
  name: string,
): Effect.Effect<string | undefined, PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const file = path.join(cwd, "node_modules", ...Str.split(name, "/"), "package.json");
    const read = yield* Effect.result(readJsonOrUndefined<{ version?: unknown }>(file));
    const manifest = read._tag === "Success" ? read.success : undefined;
    return typeof manifest?.version === "string" ? manifest.version : undefined;
  });
