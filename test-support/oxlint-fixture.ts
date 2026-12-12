/**
 * Runs the pinned Oxlint on one source string, with the built plugin loaded.
 *
 * The harness writes a JSON config rather than a TypeScript one, so a fixture
 * needs no module resolution of its own. The plugin is the built
 * `dist/oxlint/plugin.js`, which means every rule test proves the artifact a
 * consumer installs, not the source it was built from.
 *
 * `bun run test` builds the plugin into `dist` first.
 */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

/** The repository root, from this file's directory. */
export const repoRoot = path.resolve(import.meta.dir, "..");

/** The plugin as published. */
export const pluginPath = path.join(repoRoot, "dist", "oxlint", "plugin.js");

const oxlintBin = path.join(repoRoot, "node_modules", ".bin", "oxlint");

export interface Diagnostic {
  /** The rule name, with its plugin prefix: `@ftrdotdev/effect-conventions/no-ok-union`. */
  readonly rule: string;
  readonly severity: "error" | "warning";
  readonly line: number;
  readonly message: string;
}

interface RawDiagnostic {
  readonly code: string;
  readonly severity: string;
  readonly message: string;
  readonly labels?: readonly { readonly span?: { readonly line?: number } }[];
}

/** Every diagnostic the run produced, in file order. */
export const lint = async (
  source: string,
  rules: Readonly<Record<string, "error" | "warn" | "off">>,
  filename = "fixture.ts",
): Promise<readonly Diagnostic[]> => {
  const dir = await mkdtemp(path.join(tmpdir(), "effect-conventions-"));
  try {
    const configPath = path.join(dir, "oxlint.json");
    await writeFile(configPath, `${JSON.stringify({ jsPlugins: [pluginPath], rules }, null, 2)}\n`);
    await writeFile(path.join(dir, filename), source);
    const run = Bun.spawn([oxlintBin, "-c", configPath, "--format", "json", filename], {
      cwd: dir,
      stdout: "pipe",
      stderr: "pipe",
    });
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(run.stdout).text(),
      new Response(run.stderr).text(),
      run.exited,
    ]);
    if (stdout.trim() === "") {
      throw new Error(
        `oxlint produced no JSON (exit ${exitCode}): ${stderr}\n\nconfig: ${configPath}`,
      );
    }
    const parsed: unknown = JSON.parse(stdout);
    if (typeof parsed !== "object" || parsed === null || !("diagnostics" in parsed)) {
      throw new Error(`oxlint JSON has no diagnostics: ${stdout}`);
    }
    const raw = (parsed as { diagnostics: readonly RawDiagnostic[] }).diagnostics;
    return raw.map((entry) => ({
      rule: entry.code,
      severity: entry.severity === "error" ? "error" : "warning",
      line: entry.labels?.[0]?.span?.line ?? 0,
      message: entry.message,
    }));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
};

/** Lints one source with one rule on, and returns only that rule's findings. */
export const lintRule = async (
  rule: string,
  source: string,
  severity: "error" | "warn" = "warn",
): Promise<readonly Diagnostic[]> => {
  // The prefix is the package name, so the rule name follows the last `/`.
  const name = rule.slice(rule.lastIndexOf("/") + 1);
  const diagnostics = await lint(source, { [rule]: severity });
  return diagnostics.filter(
    (diagnostic) => diagnostic.rule.includes(`(${name})`) || diagnostic.rule === rule,
  );
};
