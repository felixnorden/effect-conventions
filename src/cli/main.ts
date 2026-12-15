#!/usr/bin/env node
/**
 * `effect-conventions` — the setup CLI.
 *
 * `init` writes the configuration a repository needs, `doctor` reports whether
 * the installed toolchain still matches the combination this package tests, and
 * `print-prompt` prints the installation prompt an agent can follow.
 */
import { NodeServices } from "@effect/platform-node";
import { Console, Effect, FileSystem, Option, Path, String as Str } from "effect";
import { Command, Flag } from "effect/cli";

import { CliFailure, type InvalidJson } from "./errors.ts";
import type { PlatformError } from "effect/PlatformError";
import { columnWidths, runDoctor, type DoctorReport } from "./doctor.ts";
import { readJsonOrUndefined } from "./files.ts";
import { runInit, type InitResult } from "./init.ts";
import { installPrompt, installPromptPath } from "./prompt.ts";
import type { Engine } from "./versions.ts";

interface InitConfig {
  readonly dryRun: boolean;
  readonly noInstall: boolean;
  readonly noPatch: boolean;
  readonly noSkill: boolean;
  readonly force: boolean;
  readonly engine: Option.Option<Engine>;
  readonly cwd: Option.Option<string>;
}

interface CwdConfig {
  readonly cwd: Option.Option<string>;
}

/** The version this package publishes, read from its own manifest. */
const ownVersion: Effect.Effect<
  string,
  CliFailure | InvalidJson | PlatformError,
  FileSystem.FileSystem
> = Effect.gen(function* () {
  const manifest = yield* readJsonOrUndefined<{ version?: unknown }>(
    `${import.meta.dirname}/../../package.json`,
  );
  if (typeof manifest?.version !== "string") {
    return yield* CliFailure.make({
      message: "this package has no version in package.json",
    });
  }
  return manifest.version;
});

const resolveCwd = (cwd: Option.Option<string>): Effect.Effect<string, never, Path.Path> =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    return path.resolve(Option.getOrUndefined(cwd) ?? process.cwd());
  });

const printSummary = (result: InitResult, dryRun: boolean): Effect.Effect<void> =>
  Effect.gen(function* () {
    yield* Console.log(dryRun ? "\nWould write:" : "\nWrote:");
    yield* Effect.forEach(result.wrote, (file) => Console.log(`  ${file}`), { concurrency: 1 });
    if (result.skipped.length > 0) {
      yield* Console.log("\nLeft alone:");
      yield* Effect.forEach(
        result.skipped,
        (entry) => Console.log(`  ${entry.file}: ${entry.reason}`),
        { concurrency: 1 },
      );
    }
    if (result.commands.length > 0) {
      yield* Console.log("\nCommands:");
      yield* Effect.forEach(result.commands, (command) => Console.log(`  ${command}`), {
        concurrency: 1,
      });
    }
    yield* Console.log("\nNext:");
    yield* Effect.forEach(result.nextSteps, (step) => Console.log(`  ${step}`), { concurrency: 1 });
  });

const printReport = (report: DoctorReport): Effect.Effect<void> =>
  Effect.gen(function* () {
    const widths = columnWidths(report.checks);
    yield* Console.log(`${Str.padEnd("check", widths.label)}  status  detail`);
    for (const entry of report.checks) {
      const mark = entry.status === "ok" ? "ok  " : entry.status === "warn" ? "warn" : "FAIL";
      yield* Console.log(`${Str.padEnd(entry.label, widths.label)}  ${mark}    ${entry.detail}`);
    }
    yield* Console.log(
      report.ok
        ? "\nThe toolchain matches the tested combination."
        : "\nThe toolchain cannot report what the guide promises; fix every FAIL above.",
    );
  });

const handleInit = Effect.fn("Command.init")(function* (config: InitConfig) {
  const cwd = yield* resolveCwd(config.cwd);
  const version = yield* ownVersion;
  const result = yield* runInit({
    cwd,
    version,
    engine: Option.getOrUndefined(config.engine),
    dryRun: config.dryRun,
    install: !config.noInstall,
    patch: !config.noPatch,
    skill: !config.noSkill,
    force: config.force,
  });
  yield* printSummary(result, config.dryRun);
  if (!config.dryRun && !config.noInstall) {
    const report = yield* runDoctor(cwd, { skipPatch: config.noPatch });
    yield* Console.log("");
    yield* printReport(report);
    if (!report.ok) yield* Effect.sync(() => void (process.exitCode = 1));
  }
});

const handleDoctor = Effect.fn("Command.doctor")(function* (config: CwdConfig) {
  const cwd = yield* resolveCwd(config.cwd);
  const report = yield* runDoctor(cwd);
  yield* printReport(report);
  if (!report.ok) yield* Effect.sync(() => void (process.exitCode = 1));
});

const handlePrintPrompt = Effect.fn("Command.printPrompt")(function* () {
  const prompt = yield* installPrompt;
  yield* Console.log(prompt);
});

const handlePromptPath = Effect.fn("Command.promptPath")(function* () {
  yield* Console.log(installPromptPath());
});

const initCommand = Command.make(
  "init",
  {
    dryRun: Flag.Boolean("dry-run").pipe(Flag.withDefault(false)),
    noInstall: Flag.Boolean("no-install").pipe(Flag.withDefault(false)),
    noPatch: Flag.Boolean("no-patch").pipe(Flag.withDefault(false)),
    noSkill: Flag.Boolean("no-skill").pipe(Flag.withDefault(false)),
    force: Flag.Boolean("force").pipe(Flag.withDefault(false)),
    engine: Flag.optional(Flag.Literals("engine", ["tsgolint", "tsrs"])),
    cwd: Flag.optional(Flag.String("cwd")),
  },
  handleInit,
).pipe(
  Command.withDescription("Wire the repository up: dependencies, patch, configs, scripts, skill"),
);

const doctorCommand = Command.make(
  "doctor",
  { cwd: Flag.optional(Flag.String("cwd")) },
  handleDoctor,
).pipe(Command.withDescription("Check the installed toolchain against the tested combination"));

const printPromptCommand = Command.make("print-prompt", {}, handlePrintPrompt).pipe(
  Command.withDescription("Print the installation prompt an agent can follow"),
);

const promptPathCommand = Command.make("prompt-path", {}, handlePromptPath).pipe(
  Command.withDescription("Print the path of the installation prompt"),
);

const root = Command.make("effect-conventions").pipe(
  Command.withDescription("Effect conventions for Oxlint: init, doctor and the agent prompt"),
  Command.withSubcommands([initCommand, doctorCommand, printPromptCommand, promptPathCommand]),
);

const messageOf = (error: unknown): string =>
  typeof error === "object" && error !== null && "message" in error
    ? String((error as { readonly message: unknown }).message)
    : String(error);

const version = await Effect.runPromise(
  ownVersion.pipe(
    Effect.provide(NodeServices.layer),
    Effect.catchIf(
      () => true,
      () => Effect.succeed("0.0.0"),
    ),
  ),
);

const program = Command.run(root, { version }).pipe(
  Effect.provide(NodeServices.layer),
  Effect.catchIf(
    () => true,
    (error) =>
      Effect.gen(function* () {
        const message = messageOf(error);
        yield* Console.error(message);
        yield* Effect.sync(() => void (process.exitCode = 1));
      }),
  ),
);

await Effect.runPromise(program);
