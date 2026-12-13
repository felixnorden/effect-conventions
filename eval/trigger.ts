/**
 * The skill trigger evaluation.
 *
 * Each case is a task a person might bring to an Effect repository. The runner
 * installs the skill into a throwaway project, runs one non-interactive pi
 * session with `read` as the only tool, and records whether the model read
 * `SKILL.md`. That read is the trigger: pi advertises a skill by name and
 * description, and the model loads the file when the task matches.
 *
 * The first model is the default; when its observation does not match the case,
 * the second model runs the same case. `eval/RESULTS.md` records the last run.
 *
 * Run with `bun run eval:skill`. It calls a paid provider, so it stays out of
 * `bun run check`.
 */
import { createHash } from "node:crypto";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";

interface Case {
  readonly name: string;
  readonly prompt: string;
  readonly expect: "trigger" | "no-trigger";
}

interface Model {
  readonly provider: string;
  readonly id: string;
  readonly label: string;
}

interface Observation {
  readonly read: boolean;
  readonly seconds: number;
  readonly exitCode: number;
  readonly stderr: string;
}

interface Row {
  readonly name: string;
  readonly expect: Case["expect"];
  readonly flash: boolean;
  readonly pro: boolean | undefined;
  readonly pass: boolean;
}

/** The path the model reads when it loads the skill. */
const SKILL_SUFFIX = "skills/effect-conventions/SKILL.md";

/** Flash first; pro only when flash disagrees with the case. */
const MODELS: readonly [Model, Model] = [
  { provider: "opencode-go", id: "deepseek-v4.1-flash", label: "flash" },
  { provider: "opencode-go", id: "deepseek-v4-pro", label: "pro" },
];

const repoRoot = path.resolve(import.meta.dir, "..");

/** Bump when the runner, model list, or prompt flow changes. */
const CACHE_VERSION = 1;

const lastRunPath = path.join(import.meta.dir, "last-run.json");

/** The files whose contents decide whether the cached eval still applies. */
const evalInputs = [
  path.join(repoRoot, "skills", "effect-conventions", "SKILL.md"),
  path.join(import.meta.dir, "cases.json"),
];

const writeJson = (file: string, value: unknown): void => {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
};

/** The last run, when its input checksum still matches. */
interface CachedRun {
  readonly checksum: string;
  readonly at: string;
  readonly passed: boolean;
  readonly cases: readonly { readonly name: string; readonly pass: boolean }[];
}

/** A stable checksum of the skill and the cases it is evaluated against. */
const evalChecksum = (): string => {
  const hash = createHash("sha256").update(`effect-conventions-eval-v${CACHE_VERSION}\0`);
  for (const file of evalInputs) {
    hash.update(path.relative(repoRoot, file)).update("\0");
    hash.update(readFileSync(file)).update("\0");
  }
  return hash.digest("hex");
};

const readCache = (): CachedRun | undefined => {
  try {
    const value: unknown = JSON.parse(readFileSync(lastRunPath, "utf8"));
    if (typeof value !== "object" || value === null) return undefined;
    const entry = value as Record<string, unknown>;
    if (
      typeof entry.checksum !== "string" ||
      typeof entry.at !== "string" ||
      typeof entry.passed !== "boolean" ||
      !Array.isArray(entry.cases)
    ) {
      return undefined;
    }
    return value as CachedRun;
  } catch {
    return undefined;
  }
};

/**
 * A throwaway project with the package linked and the skill installed, which is
 * what a consumer repository looks like after `init`.
 */
const workspace = (name: string): string => {
  const directory = mkdtempSync(path.join(tmpdir(), `effect-eval-${name}-`));
  writeJson(path.join(directory, "package.json"), { name: `eval-${name}`, private: true });
  writeJson(path.join(directory, "tsconfig.json"), {
    compilerOptions: { strict: true, noEmit: true },
  });
  mkdirSync(path.join(directory, "src"), { recursive: true });
  writeFileSync(
    path.join(directory, "src", "store.ts"),
    "export class Store {\n  static readonly layer = {};\n}\n",
  );
  mkdirSync(path.join(directory, "node_modules", "@ftrdotdev"), { recursive: true });
  symlinkSync(
    repoRoot,
    path.join(directory, "node_modules", "@ftrdotdev", "effect-conventions"),
    "dir",
  );
  mkdirSync(path.join(directory, ".agents", "skills"), { recursive: true });
  cpSync(
    path.join(repoRoot, "skills", "effect-conventions"),
    path.join(directory, ".agents", "skills", "effect-conventions"),
    { recursive: true },
  );
  return directory;
};

/**
 * A temporary pi agent directory that trusts every evaluation workspace.
 *
 * `defaultProjectTrust` only takes effect in the agent directory, and a project
 * `.agents/skills` directory is a trust-gated resource. Everything else is
 * symlinked from the real agent directory, so the run uses the same credentials.
 */
const agentDirectory = (trusted: readonly string[]): string => {
  const real = process.env.PI_CODING_AGENT_DIR ?? path.join(homedir(), ".config", "pi", "agent");
  const directory = mkdtempSync(path.join(tmpdir(), "effect-eval-agent-"));
  for (const entry of readdirSync(real)) {
    if (entry === "settings.json" || entry === "trust.json" || entry === "sessions") continue;
    symlinkSync(path.join(real, entry), path.join(directory, entry));
  }
  const settings = JSON.parse(readFileSync(path.join(real, "settings.json"), "utf8")) as Record<
    string,
    unknown
  >;
  writeJson(path.join(directory, "settings.json"), {
    ...settings,
    defaultProjectTrust: "always",
  });
  writeJson(
    path.join(directory, "trust.json"),
    Object.fromEntries(trusted.map((entry) => [entry, true])),
  );
  return directory;
};

/** Whether the session read the skill file. */
const readSkill = (stdout: string): boolean => {
  for (const line of stdout.split("\n")) {
    if (line.trim() === "") continue;
    let event: unknown;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (typeof event !== "object" || event === null) continue;
    const entry = event as {
      readonly type?: unknown;
      readonly toolName?: unknown;
      readonly args?: { readonly path?: unknown };
    };
    if (entry.type !== "tool_execution_start" || entry.toolName !== "read") continue;
    const target = entry.args?.path;
    if (typeof target === "string" && target.endsWith(SKILL_SUFFIX)) return true;
  }
  return false;
};

const runModel = async (
  cwd: string,
  agent: string,
  model: Model,
  prompt: string,
): Promise<Observation> => {
  const started = Date.now();
  const child = Bun.spawn(
    [
      "pi",
      "--agent-dir",
      agent,
      "--print",
      "--mode",
      "json",
      "--no-session",
      "--tools",
      "read",
      "--provider",
      model.provider,
      "--model",
      model.id,
      prompt,
    ],
    { cwd, stdout: "pipe", stderr: "pipe" },
  );
  const timer = setTimeout(() => child.kill(), 240_000);
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  clearTimeout(timer);
  return {
    read: readSkill(stdout),
    seconds: Math.round((Date.now() - started) / 1000),
    exitCode,
    stderr: stderr.trim().split("\n").at(-1) ?? "",
  };
};

const matches = (observation: Observation, expected: Case["expect"]): boolean =>
  observation.exitCode === 0 && (expected === "trigger" ? observation.read : !observation.read);

const label = (value: boolean | undefined): string =>
  value === undefined ? "-" : value ? "trigger" : "no-trigger";

const main = async (): Promise<number> => {
  const cases = JSON.parse(
    readFileSync(path.join(import.meta.dir, "cases.json"), "utf8"),
  ) as readonly Case[];
  const checksum = evalChecksum();
  if (process.argv.includes("--checksum")) {
    console.log(checksum);
    return 0;
  }

  const caseFlag = process.argv.indexOf("--case");
  const only = caseFlag === -1 ? undefined : process.argv[caseFlag + 1];
  if (caseFlag !== -1 && (only === undefined || only.startsWith("--"))) {
    console.error("--case needs a case name");
    return 2;
  }
  const force = process.argv.includes("--force");
  if (!force && only === undefined) {
    const cached = readCache();
    if (cached?.checksum === checksum) {
      const passed = cached.cases.filter((entry) => entry.pass).length;
      console.log(
        `Skill eval unchanged (${checksum.slice(0, 12)}); last run ${
          cached.passed ? "passed" : "failed"
        } ${passed}/${cached.cases.length} at ${cached.at}. Use --force to rerun.`,
      );
      return cached.passed ? 0 : 1;
    }
  }
  const keep = process.argv.includes("--keep");
  const selected = only === undefined ? cases : cases.filter((entry) => entry.name === only);
  if (selected.length === 0) {
    console.error(`no case named ${only ?? "(none)"}`);
    return 2;
  }

  const workspaces = selected.map((entry) => ({ entry, directory: workspace(entry.name) }));
  const agent = agentDirectory(workspaces.map(({ directory }) => realpathSync(directory)));
  const rows: Row[] = [];

  for (const { entry, directory } of workspaces) {
    const flash = await runModel(directory, agent, MODELS[0], entry.prompt);
    let observed = flash;
    let used: Model = MODELS[0];
    let pass = matches(flash, entry.expect);
    if (!pass) {
      observed = await runModel(directory, agent, MODELS[1], entry.prompt);
      used = MODELS[1];
      pass = matches(observed, entry.expect);
    }
    rows.push({
      name: entry.name,
      expect: entry.expect,
      flash: flash.read,
      pro: used.label === "pro" ? observed.read : undefined,
      pass,
    });
    if (observed.exitCode !== 0 && observed.stderr !== "") {
      console.error(`${entry.name} (${used.label}): ${observed.stderr}`);
    }
  }

  const width = Math.max(...rows.map((row) => row.name.length), "case".length);
  console.log(`${"case".padEnd(width)}  expect      flash        pro          verdict`);
  for (const row of rows) {
    const verdict = row.pass ? "pass" : "fail";
    console.log(
      `${row.name.padEnd(width)}  ${row.expect.padEnd(11)} ${label(row.flash).padEnd(11)} ${label(row.pro).padEnd(11)} ${verdict}`,
    );
  }

  if (!keep) {
    for (const { directory } of workspaces) rmSync(directory, { recursive: true, force: true });
    rmSync(agent, { recursive: true, force: true });
  } else {
    console.log(`\nkept: ${workspaces.map(({ directory }) => directory).join(", ")}`);
  }

  const failed = rows.filter((row) => !row.pass);
  if (only === undefined) {
    writeJson(lastRunPath, {
      checksum,
      at: new Date().toISOString(),
      passed: failed.length === 0,
      cases: rows.map(({ name, pass }) => ({ name, pass })),
    } satisfies CachedRun);
  }
  return failed.length === 0 ? 0 : 1;
};

process.exit(await main());
