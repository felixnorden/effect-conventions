/**
 * The CLI, exercised on a throwaway repository: the JSONC edit, the files
 * `init` writes, the refusal to overwrite, and what `doctor` reports.
 */
import { afterEach, describe, expect, it } from "bun:test";
import { NodeServices } from "@effect/platform-node";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Effect } from "effect";

import { runDoctor, type DoctorOptions } from "./doctor.ts";
import {
  addCommand,
  detectPackageManager,
  insertLanguageServicePlugin,
  type Manifest,
  type PackageManager,
} from "./files.ts";
import { runInit, type InitOptions, type InitResult } from "./init.ts";
import { expandArguments, installPrompt, stripFrontmatter } from "./prompt.ts";

const directories: string[] = [];

const writeFixtureJson = async (file: string, value: unknown): Promise<void> => {
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`);
};

const makeRepository = async (): Promise<string> => {
  const directory = await mkdtemp(path.join(tmpdir(), "effect-conventions-cli-"));
  directories.push(directory);
  await writeFixtureJson(path.join(directory, "package.json"), {
    name: "fixture",
    private: true,
    scripts: { typecheck: "tsc --noEmit", test: "bun test" },
  });
  await writeFile(
    path.join(directory, "tsconfig.json"),
    `{\n  // The compiler settings this repository keeps.\n  "compilerOptions": {\n    "strict": true\n  }\n}\n`,
  );
  return directory;
};

const options = (cwd: string, overrides: Partial<InitOptions> = {}): InitOptions => ({
  cwd,
  version: "0.1.0",
  dryRun: false,
  install: false,
  patch: false,
  skill: true,
  force: false,
  ...overrides,
});

const readManifest = async (directory: string): Promise<Manifest> =>
  JSON.parse(await readFile(path.join(directory, "package.json"), "utf8")) as Manifest;

/** Runs a CLI effect against the real platform services (Node). */
const run = <A, E>(effect: Effect.Effect<A, E, NodeServices.NodeServices>): Promise<A> =>
  Effect.runPromise(effect.pipe(Effect.provide(NodeServices.layer)));

const init = (directory: string, overrides: Partial<InitOptions> = {}): Promise<InitResult> =>
  run(runInit(options(directory, overrides)));

const doctor = (directory: string, options?: DoctorOptions) => run(runDoctor(directory, options));

const packageManager = (directory: string) => run(detectPackageManager(directory));

afterEach(async () => {
  await Promise.all(
    directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe("insertLanguageServicePlugin", () => {
  const tsconfig = `{\n  // A comment the editor needs.\n  "compilerOptions": {\n    "strict": true\n  }\n}\n`;

  it("inserts the plugin and keeps the comments", () => {
    const result = insertLanguageServicePlugin(tsconfig, { name: "@effect/language-service" });
    expect(result.changed).toBe(true);
    expect(result.text).toContain("// A comment the editor needs.");
    expect(result.text).toContain('"plugins": [');
    expect(result.text).toContain("@effect/language-service");
    const parsed: unknown = JSON.parse(result.text.replace(/^\s*\/\/.*$/gm, ""));
    expect(parsed).toBeObject();
  });

  it("indents the block at the file's own indentation", () => {
    const result = insertLanguageServicePlugin(tsconfig, { name: "@effect/language-service" });
    expect(result.text).toContain('\n    "plugins": [');
    expect(result.text).toContain('\n        "name": "@effect/language-service"');
  });

  it("does nothing on a second run", () => {
    const first = insertLanguageServicePlugin(tsconfig, { name: "@effect/language-service" });
    const second = insertLanguageServicePlugin(first.text, { name: "@effect/language-service" });
    expect(second.changed).toBe(false);
    expect(second.reason).toContain("already listed");
  });

  it("does nothing when plugins is not the first property", () => {
    const withPlugins = `{\n  "compilerOptions": {\n    "strict": true,\n    "plugins": []\n  }\n}\n`;
    const result = insertLanguageServicePlugin(withPlugins, { name: "@effect/language-service" });
    expect(result.changed).toBe(false);
    expect(result.reason).toContain("plugins array");
    expect(result.text).toBe(withPlugins);
  });

  it("does nothing when the file already holds a plugins array", () => {
    const withPlugins = `{\n  "compilerOptions": {\n    "plugins": []\n  }\n}\n`;
    const result = insertLanguageServicePlugin(withPlugins, { name: "@effect/language-service" });
    expect(result.changed).toBe(false);
    expect(result.reason).toContain("plugins array");
  });

  it("reports a tsconfig without compilerOptions", () => {
    const result = insertLanguageServicePlugin(`{ "files": [] }\n`, { name: "x" });
    expect(result.changed).toBe(false);
    expect(result.reason).toContain("compilerOptions");
  });
});

describe("init", () => {
  it("writes the configs, the scripts and the skill", async () => {
    const directory = await makeRepository();
    const result = await init(directory);

    expect(result.wrote).toContain("oxlint.config.ts");
    expect(result.wrote).toContain("oxfmt.config.ts");
    expect(result.wrote).toContain("tsconfig.json");
    expect(result.wrote).toContain("package.json");

    const lintConfig = await readFile(path.join(directory, "oxlint.config.ts"), "utf8");
    expect(lintConfig).toContain("extends: [recommended]");

    const manifest = await readManifest(directory);
    expect(manifest.scripts?.lint).toBe(
      'effect-tsgo oxlint --type-aware --deny-warnings --ignore-pattern "node_modules/**" .',
    );
    expect(manifest.scripts?.postinstall).toBe("effect-tsgo patch --typescript --oxlint");
    expect(manifest.scripts?.check).toBe(
      "bun run fmt:check && bun run lint && bun run typecheck && bun run test",
    );
    expect(manifest.scripts?.typecheck).toBe("tsc --noEmit");

    expect(manifest.devDependencies?.["@effect/tsgo"]).toBe("0.76.2");
    expect(manifest.devDependencies?.["oxlint-tsgolint"]).toBe("7.0.2009");
    expect(manifest.devDependencies?.tsrs).toBeUndefined();
    // `effect` is the consuming repository's dependency, not a tool.
    expect(manifest.devDependencies?.effect).toBeUndefined();
    expect(result.commands.some((command) => command.includes("effect@"))).toBe(false);

    const tsconfig = await readFile(path.join(directory, "tsconfig.json"), "utf8");
    expect(tsconfig).toContain("// The compiler settings this repository keeps.");
    expect(tsconfig).toContain('"diagnostics": false');

    expect(
      existsSync(path.join(directory, ".agents", "skills", "effect-conventions", "SKILL.md")),
    ).toBe(true);
  });

  it("uses tsrs when that engine is asked for", async () => {
    const directory = await makeRepository();
    const result = await init(directory, { engine: "tsrs" });

    const manifest = await readManifest(directory);
    expect(manifest.scripts?.lint).toBe(
      'effect-tsgo --tsrs-lint oxlint --type-aware --deny-warnings --ignore-pattern "node_modules/**" .',
    );
    expect(manifest.devDependencies?.tsrs).toBe("7.1.0-rc.2");
    expect(manifest.devDependencies?.["oxlint-tsgolint"]).toBeUndefined();
    expect(result.commands.length).toBeGreaterThan(0);
  });

  it("uses tsrs when the repository already lists it", async () => {
    const directory = await makeRepository();
    const manifest = await readManifest(directory);
    await writeFixtureJson(path.join(directory, "package.json"), {
      ...manifest,
      devDependencies: { tsrs: "7.1.0-rc.2" },
    });

    await init(directory);

    const next = await readManifest(directory);
    expect(next.scripts?.lint).toBe(
      'effect-tsgo --tsrs-lint oxlint --type-aware --deny-warnings --ignore-pattern "node_modules/**" .',
    );
    expect(next.devDependencies?.tsrs).toBe("7.1.0-rc.2");
    expect(next.devDependencies?.["oxlint-tsgolint"]).toBeUndefined();
  });

  it("uses tsrs when the existing lint script selects it", async () => {
    const directory = await makeRepository();
    const manifest = await readManifest(directory);
    const lint = "effect-tsgo --tsrs-lint oxlint --type-aware --deny-warnings .";
    await writeFixtureJson(path.join(directory, "package.json"), {
      ...manifest,
      scripts: { ...manifest.scripts, lint },
    });

    await init(directory);

    const next = await readManifest(directory);
    expect(next.scripts?.lint).toBe(lint);
    expect(next.devDependencies?.tsrs).toBe("7.1.0-rc.2");
    expect(next.devDependencies?.["oxlint-tsgolint"]).toBeUndefined();
  });

  it("uses tsrs when it is installed but not listed", async () => {
    const directory = await makeRepository();
    await mkdir(path.join(directory, "node_modules", "tsrs"), { recursive: true });
    await writeFile(
      path.join(directory, "node_modules", "tsrs", "package.json"),
      JSON.stringify({ name: "tsrs", version: "7.1.0-rc.2" }),
    );

    await init(directory);

    const next = await readManifest(directory);
    expect(next.scripts?.lint).toContain("--tsrs-lint");
    expect(next.devDependencies?.tsrs).toBe("7.1.0-rc.2");
  });

  it("changes nothing on a dry run", async () => {
    const directory = await makeRepository();
    const result = await init(directory, { dryRun: true });

    expect(result.wrote).toContain("oxlint.config.ts");
    expect(existsSync(path.join(directory, "oxlint.config.ts"))).toBe(false);
    expect(existsSync(path.join(directory, ".agents"))).toBe(false);
    const manifest = await readManifest(directory);
    expect(manifest.scripts?.lint).toBeUndefined();
    expect(manifest.devDependencies).toBeUndefined();
  });

  it("names the doctor command for the detected manager", async () => {
    const directory = await makeRepository();
    await writeFile(path.join(directory, "pnpm-lock.yaml"), "");

    const result = await init(directory, { install: true, dryRun: true });

    expect(result.commands[0]?.startsWith("pnpm add")).toBe(true);
    expect(result.nextSteps[0]).toBe("pnpm exec effect-conventions doctor");
  });

  it("does not send a --no-patch run to the patch", async () => {
    const directory = await makeRepository();

    const result = await init(directory, { patch: false });

    expect(result.nextSteps[0]).toContain("doctor");
    expect(result.nextSteps[0]).not.toContain("patch");
  });

  it("reports an existing postinstall instead of dropping the patch", async () => {
    const directory = await makeRepository();
    const manifest = await readManifest(directory);
    await writeFixtureJson(path.join(directory, "package.json"), {
      ...manifest,
      scripts: { ...manifest.scripts, postinstall: "husky install" },
    });

    const result = await init(directory);

    const skipped = result.skipped.find(
      (entry) => entry.file === "package.json scripts.postinstall",
    );
    expect(skipped?.reason).toContain("append `effect-tsgo patch --typescript --oxlint`");
    expect((await readManifest(directory)).scripts?.postinstall).toBe("husky install");
  });

  it("leaves an existing oxlint config alone and says why", async () => {
    const directory = await makeRepository();
    const existing = `export default { rules: {} };\n`;
    await writeFile(path.join(directory, "oxlint.config.ts"), existing);

    const result = await init(directory);

    expect(await readFile(path.join(directory, "oxlint.config.ts"), "utf8")).toBe(existing);
    const skipped = result.skipped.find((entry) => entry.file === "oxlint.config.ts");
    expect(skipped?.reason).toContain("already exists");
  });

  it("recognises a config that already extends the preset", async () => {
    const directory = await makeRepository();
    await writeFile(
      path.join(directory, "oxlint.config.ts"),
      'import { recommended } from "@ftrdotdev/effect-conventions/oxlint";\n',
    );

    const result = await init(directory);

    const skipped = result.skipped.find((entry) => entry.file === "oxlint.config.ts");
    expect(skipped?.reason).toBe("already extends the shared preset");
  });

  it("overwrites an existing config with --force", async () => {
    const directory = await makeRepository();
    await writeFile(path.join(directory, "oxlint.config.ts"), "export default {};\n");

    await init(directory, { force: true });

    expect(await readFile(path.join(directory, "oxlint.config.ts"), "utf8")).toContain(
      "extends: [recommended]",
    );
  });

  it("leaves an existing skill alone without --force", async () => {
    const directory = await makeRepository();
    const skill = path.join(directory, ".agents", "skills", "effect-conventions", "SKILL.md");
    await mkdir(path.dirname(skill), { recursive: true });
    await writeFile(skill, "my edited skill\n");

    const result = await init(directory);

    expect(
      result.skipped.find((entry) => entry.file === ".agents/skills/effect-conventions")?.reason,
    ).toContain("already exists");
    expect(await readFile(skill, "utf8")).toBe("my edited skill\n");

    await init(directory, { force: true });
    expect(await readFile(skill, "utf8")).toContain("name: effect-conventions");
  });

  it("keeps the dependencies a successful install wrote", async () => {
    const directory = await makeRepository();
    const bin = await mkdtemp(path.join(tmpdir(), "effect-conventions-bin-"));
    directories.push(bin);
    const fakeBun = `#!/usr/bin/env node
const { readFileSync, writeFileSync } = require("node:fs");
const manifest = JSON.parse(readFileSync("package.json", "utf8"));
manifest.devDependencies ??= {};
for (const spec of process.argv.slice(2)) {
  if (spec === "add" || spec === "-d" || spec === "--save-dev") continue;
  const at = spec.lastIndexOf("@");
  const name = at > 0 ? spec.slice(0, at) : spec;
  const version = at > 0 ? spec.slice(at + 1) : "latest";
  manifest.devDependencies[name] = version;
}
writeFileSync("package.json", JSON.stringify(manifest, null, 2) + "\\n");
`;
    await writeFile(path.join(bin, "bun"), fakeBun, { mode: 0o755 });
    const original = process.env.PATH;
    process.env.PATH = `${bin}${path.delimiter}${original ?? ""}`;
    try {
      await init(directory, { install: true, patch: false, skill: false });
    } finally {
      process.env.PATH = original;
    }

    const manifest = await readManifest(directory);
    expect(manifest.devDependencies?.["@ftrdotdev/effect-conventions"]).toBe("0.1.0");
    expect(manifest.devDependencies?.["@effect/tsgo"]).toBe("0.76.2");
    expect(manifest.devDependencies?.["oxlint-tsgolint"]).toBe("7.0.2009");
  });

  it("reports a failed command with its exit code", async () => {
    const directory = await makeRepository();
    const bin = await mkdtemp(path.join(tmpdir(), "effect-conventions-bin-"));
    directories.push(bin);
    await writeFile(path.join(bin, "bun"), "#!/bin/sh\nexit 3\n", { mode: 0o755 });
    const original = process.env.PATH;
    process.env.PATH = `${bin}${path.delimiter}${original ?? ""}`;
    try {
      const failure = (await init(directory, { install: true, skill: false }).catch(
        (cause: unknown) => cause,
      )) as { readonly message?: string };
      expect(failure.message).toContain("exited with code 3");
    } finally {
      process.env.PATH = original;
    }
  });

  it("refuses to run without a package.json", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "effect-conventions-empty-"));
    directories.push(directory);
    const failure = await init(directory).catch((cause: unknown) => cause);
    expect(String(failure)).toContain("no package.json");
  });
});

describe("config discovery", () => {
  it("reports every Oxlint config when two exist", async () => {
    const directory = await makeRepository();
    await writeFile(path.join(directory, ".oxlintrc.json"), "{}\n");
    await writeFile(path.join(directory, "oxlint.config.ts"), "export default {};\n");

    const result = await init(directory);

    expect(result.wrote).not.toContain("oxlint.config.ts");
    const skipped = result.skipped.map((entry) => entry.file);
    expect(skipped).toEqual(expect.arrayContaining(["oxlint.config.ts", ".oxlintrc.json"]));
    expect(existsSync(path.join(directory, ".oxlintrc.json"))).toBe(true);
    expect(existsSync(path.join(directory, "oxlint.config.ts"))).toBe(true);

    const report = await doctor(directory);
    const entry = report.checks.find((check) => check.label === "Oxlint config");
    expect(entry?.status).toBe("fail");
    expect(entry?.detail).toContain("multiple configs");
    expect(entry?.detail).toContain(".oxlintrc.json");
    expect(entry?.detail).toContain("oxlint.config.ts");
  });

  it("reports every Oxfmt config when two exist", async () => {
    const directory = await makeRepository();
    await writeFile(path.join(directory, ".oxfmtrc.json"), "{}\n");
    await writeFile(path.join(directory, "oxfmt.config.ts"), "export default {};\n");

    const result = await init(directory);

    expect(result.wrote).not.toContain("oxfmt.config.ts");
    const skipped = result.skipped.map((entry) => entry.file);
    expect(skipped).toEqual(expect.arrayContaining(["oxfmt.config.ts", ".oxfmtrc.json"]));
    expect(existsSync(path.join(directory, "oxfmt.config.ts"))).toBe(true);

    const report = await doctor(directory);
    const entry = report.checks.find((check) => check.label === "Oxfmt config");
    expect(entry?.status).toBe("fail");
    expect(entry?.detail).toContain("multiple configs");
  });

  it("refuses to write a TS config beside a JSON one", async () => {
    const directory = await makeRepository();
    await writeFile(path.join(directory, ".oxlintrc.json"), "{}\n");

    const result = await init(directory);

    expect(result.wrote).not.toContain("oxlint.config.ts");
    expect(existsSync(path.join(directory, "oxlint.config.ts"))).toBe(false);
    const skipped = result.skipped.find((entry) => entry.file === ".oxlintrc.json");
    expect(skipped?.reason).toContain("JSON");
  });

  it("recognises the preset in a .mts config", async () => {
    const directory = await makeRepository();
    await writeFile(
      path.join(directory, "oxlint.config.mts"),
      'import { recommended } from "@ftrdotdev/effect-conventions/oxlint";\n',
    );

    const result = await init(directory);

    const skipped = result.skipped.find((entry) => entry.file === "oxlint.config.mts");
    expect(skipped?.reason).toBe("already extends the shared preset");
    const report = await doctor(directory);
    expect(report.checks.find((entry) => entry.label === "oxlint.config.mts")?.status).toBe("ok");
  });

  it("replaces an ESM config at its own path with --force", async () => {
    const directory = await makeRepository();
    await writeFile(path.join(directory, "oxlint.config.mjs"), "export default {};\n");

    const result = await init(directory, { force: true });

    expect(result.wrote).toContain("oxlint.config.mjs");
    expect(existsSync(path.join(directory, "oxlint.config.ts"))).toBe(false);
    expect(await readFile(path.join(directory, "oxlint.config.mjs"), "utf8")).toContain(
      "extends: [recommended]",
    );
  });

  it("leaves a .js config in a CommonJS package alone with --force", async () => {
    const directory = await makeRepository();
    const original = "module.exports = {};\n";
    await writeFile(path.join(directory, "oxlint.config.js"), original);

    const result = await init(directory, { force: true });

    expect(result.wrote).not.toContain("oxlint.config.js");
    expect(await readFile(path.join(directory, "oxlint.config.js"), "utf8")).toBe(original);
    const skipped = result.skipped.find((entry) => entry.file === "oxlint.config.js");
    expect(skipped?.reason).toContain("CommonJS");
  });

  it("replaces a .js config in an ESM package with --force", async () => {
    const directory = await makeRepository();
    const manifest = await readManifest(directory);
    await writeFixtureJson(path.join(directory, "package.json"), {
      ...manifest,
      type: "module",
    });
    await writeFile(path.join(directory, "oxlint.config.js"), "export default {};\n");

    const result = await init(directory, { force: true });

    expect(result.wrote).toContain("oxlint.config.js");
    expect(await readFile(path.join(directory, "oxlint.config.js"), "utf8")).toContain(
      "extends: [recommended]",
    );
  });

  it("does not treat the rules-only entry as the preset", async () => {
    const directory = await makeRepository();
    await writeFile(
      path.join(directory, "oxlint.config.ts"),
      'import { rules } from "@ftrdotdev/effect-conventions/oxlint/rules";\nexport default { rules };\n',
    );

    const result = await init(directory);
    const skipped = result.skipped.find((entry) => entry.file === "oxlint.config.ts");
    expect(skipped?.reason).toContain("Add `ignorePatterns`");

    const report = await doctor(directory);
    expect(report.checks.find((entry) => entry.label === "oxlint.config.ts")?.status).toBe("fail");
  });

  it("keeps a JSON config even with --force", async () => {
    const directory = await makeRepository();
    const original = "{}\n";
    await writeFile(path.join(directory, ".oxlintrc.json"), original);

    await init(directory, { force: true });

    expect(await readFile(path.join(directory, ".oxlintrc.json"), "utf8")).toBe(original);
    expect(existsSync(path.join(directory, "oxlint.config.ts"))).toBe(false);
  });

  it("refuses to write a TS config beside a JS one", async () => {
    const directory = await makeRepository();
    await writeFile(path.join(directory, "oxlint.config.mjs"), "export default {};\n");

    const result = await init(directory);

    expect(result.wrote).not.toContain("oxlint.config.ts");
    expect(existsSync(path.join(directory, "oxlint.config.ts"))).toBe(false);
  });

  it("refuses to write oxfmt.config.ts beside .oxfmtrc.json", async () => {
    const directory = await makeRepository();
    await writeFile(path.join(directory, ".oxfmtrc.json"), "{}\n");

    const result = await init(directory);

    expect(result.wrote).not.toContain("oxfmt.config.ts");
    const skipped = result.skipped.find((entry) => entry.file === ".oxfmtrc.json");
    expect(skipped?.reason).toContain("ignorePatterns");
  });

  it("reports a JSON config as a doctor failure with the migration step", async () => {
    const directory = await makeRepository();
    await writeFile(path.join(directory, ".oxlintrc.json"), "{}\n");

    const report = await doctor(directory);

    const entry = report.checks.find((check) => check.label === ".oxlintrc.json");
    expect(entry?.status).toBe("fail");
    expect(entry?.detail).toContain("JSON Oxlint config");
  });
});

describe("doctor", () => {
  /** Writes the installed package manifests a real install would leave behind. */
  const installPackages = async (
    directory: string,
    versions: Readonly<Record<string, string>>,
  ): Promise<void> => {
    for (const [name, version] of Object.entries(versions)) {
      const file = path.join(directory, "node_modules", ...name.split("/"), "package.json");
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, `${JSON.stringify({ name, version })}\n`);
    }
  };

  it("reports declared but uninstalled tooling as a failure", async () => {
    const directory = await makeRepository();
    await init(directory);

    const report = await doctor(directory);
    const byLabel = new Map(report.checks.map((entry) => [entry.label, entry]));

    expect(byLabel.get("oxlint.config.ts")?.status).toBe("ok");
    expect(byLabel.get("tsconfig.json")?.status).toBe("ok");
    expect(byLabel.get("effect-conventions")?.status).toBe("warn");
    expect(byLabel.get("@effect/tsgo")?.status).toBe("fail");
    expect(byLabel.get("@effect/tsgo")?.detail).toContain("declared 0.76.2");
    expect(byLabel.get("patch")?.status).toBe("fail");
    expect(report.ok).toBe(false);
  });

  it("reports the installed versions once they are on disk", async () => {
    const directory = await makeRepository();
    await init(directory);
    await installPackages(directory, {
      "@effect/tsgo": "0.76.2",
      "@ftrdotdev/effect-conventions": "0.1.0",
      oxfmt: "0.82.0",
      oxlint: "1.97.0",
      "oxlint-tsgolint": "7.0.2009",
      typescript: "7.0.2",
    });

    const report = await doctor(directory);
    const byLabel = new Map(report.checks.map((entry) => [entry.label, entry]));

    expect(byLabel.get("effect-conventions")?.status).toBe("ok");
    expect(byLabel.get("@effect/tsgo")?.status).toBe("ok");
    expect(byLabel.get("oxlint-tsgolint")?.status).toBe("ok");
    expect(byLabel.get("@effect/tsgo")?.detail).toBe("0.76.2");
  });

  it("warns when an installed version differs from the tested one", async () => {
    const directory = await makeRepository();
    await init(directory);
    await installPackages(directory, { "@effect/tsgo": "0.76.1" });

    const report = await doctor(directory);
    const tsgo = report.checks.find((entry) => entry.label === "@effect/tsgo");
    expect(tsgo?.status).toBe("warn");
    expect(tsgo?.detail).toContain("installed 0.76.1");
  });

  it("reports a patch skipped by --no-patch as a warning", async () => {
    const directory = await makeRepository();
    await init(directory);

    const report = await doctor(directory, { skipPatch: true });

    const patch = report.checks.find((entry) => entry.label === "patch");
    expect(patch?.status).toBe("warn");
    expect(patch?.detail).toContain("--no-patch");
  });

  it("reports a patched binding as ok even with --no-patch", async () => {
    const directory = await makeRepository();
    await init(directory);
    const types = path.join(directory, "node_modules", "oxlint", "dist", "index.d.ts");
    await mkdir(path.dirname(types), { recursive: true });
    await writeFile(types, "export type Rule = effecttsgo/Rule;\n");

    const report = await doctor(directory, { skipPatch: true });

    expect(report.checks.find((entry) => entry.label === "patch")?.status).toBe("ok");
  });

  it("warns when the check script does not run lint", async () => {
    const directory = await makeRepository();
    const manifest = await readManifest(directory);
    await writeFixtureJson(path.join(directory, "package.json"), {
      ...manifest,
      scripts: { ...manifest.scripts, check: "echo done" },
    });

    const report = await doctor(directory);
    const entry = report.checks.find((check) => check.label === "check script");
    expect(entry?.status).toBe("warn");
    expect(entry?.detail).toContain("does not run lint");
  });

  it("reports a bare oxlint script as a warning", async () => {
    const directory = await makeRepository();
    const manifest = await readManifest(directory);
    await writeFixtureJson(path.join(directory, "package.json"), {
      ...manifest,
      scripts: { ...manifest.scripts, lint: "oxlint ." },
    });

    const report = await doctor(directory);
    const lint = report.checks.find((entry) => entry.label === "lint script");
    expect(lint?.status).toBe("warn");
    expect(lint?.detail).toContain("effect-tsgo");
  });

  it("fails without a package.json", async () => {
    const report = await doctor(path.join(tmpdir(), "effect-conventions-does-not-exist"));
    expect(report.ok).toBe(false);
  });
});

describe("package manager detection", () => {
  const cases: readonly (readonly [string, PackageManager])[] = [
    ["bun.lock", "bun"],
    ["bun.lockb", "bun"],
    ["pnpm-lock.yaml", "pnpm"],
    ["yarn.lock", "yarn"],
    ["package-lock.json", "npm"],
  ];

  for (const [lockfile, expected] of cases) {
    it(`detects ${expected} from ${lockfile}`, async () => {
      const directory = await mkdtemp(path.join(tmpdir(), "effect-conventions-pm-"));
      directories.push(directory);
      await writeFile(path.join(directory, lockfile), "");
      expect(await packageManager(directory)).toBe(expected);
    });
  }

  it("defaults to bun with no lockfile", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "effect-conventions-pm-"));
    directories.push(directory);
    expect(await packageManager(directory)).toBe("bun");
  });

  it("builds the install command each manager understands", () => {
    expect(addCommand("bun", ["x@1"])).toEqual(["bun", "add", "-d", "x@1"]);
    expect(addCommand("pnpm", ["x@1"])).toEqual(["pnpm", "add", "-D", "x@1"]);
    expect(addCommand("yarn", ["x@1"])).toEqual(["yarn", "add", "-D", "x@1"]);
    expect(addCommand("npm", ["x@1"])).toEqual(["npm", "install", "--save-dev", "x@1"]);
  });
});

describe("install prompt", () => {
  it("drops the frontmatter Pi reads", () => {
    const text = stripFrontmatter("---\ndescription: x\n---\nBody\n");
    expect(text).toBe("Body\n");
  });

  it("fills the Pi argument placeholders with their defaults", () => {
    expect(expandArguments("Scope: ${@:-the root}. ${@} $ARGUMENTS")).toBe("Scope: the root.  ");
    expect(expandArguments("Format ${@:-json}", "yaml")).toBe("Format json");
  });

  it("prints the prompt the package ships", async () => {
    const prompt = await run(installPrompt);
    expect(prompt).toContain("effect-conventions init");
    expect(prompt).toContain("doctor");
    expect(prompt.startsWith("Wire this repository")).toBe(true);
    expect(prompt).not.toContain("argument-hint");
    expect(prompt).not.toContain("${@");
  });
});

const cli = async (
  args: readonly string[],
  cwd: string,
): Promise<{ readonly code: number; readonly stdout: string; readonly stderr: string }> => {
  const child = Bun.spawn([process.execPath, path.resolve(import.meta.dir, "main.ts"), ...args], {
    cwd,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  return { code: await child.exited, stdout, stderr };
};

describe("the CLI entry point", () => {
  it("prints the package version", async () => {
    const manifest: unknown = JSON.parse(
      await readFile(path.resolve(import.meta.dir, "..", "..", "package.json"), "utf8"),
    );
    const version = (manifest as { readonly version?: string }).version ?? "";
    const result = await cli(["--version"], path.resolve(import.meta.dir, "..", ".."));
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(version);
  });

  it("prints help", async () => {
    const result = await cli(["--help"], path.resolve(import.meta.dir, "..", ".."));
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("USAGE");
    expect(result.stdout).toContain("init");
  });

  it("parses init flags and prints the dry-run plan", async () => {
    const directory = await makeRepository();
    const result = await cli(
      ["init", "--dry-run", "--no-install", "--no-patch", "--no-skill", "--cwd", directory],
      directory,
    );
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("Would write:");
    expect(result.stdout).toContain("oxlint.config.ts");
  });

  it("rejects an unknown subcommand", async () => {
    const result = await cli(["nope"], path.resolve(import.meta.dir, "..", ".."));
    expect(result.code).not.toBe(0);
  });
});

describe("the version the CLI reports", () => {
  it("reads a version from this package's manifest", async () => {
    const manifest: unknown = JSON.parse(
      await readFile(path.resolve(import.meta.dir, "..", "..", "package.json"), "utf8"),
    );
    expect((manifest as Manifest).version).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
