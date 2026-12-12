/**
 * `print-prompt`: print the installation prompt an agent follows.
 *
 * The prompt lives in `prompts/` so a Pi user gets the same text as the
 * `/install-effect-conventions` command. There is one source; this module reads
 * it and drops the frontmatter that only Pi needs.
 */
import { Effect, FileSystem, Option, String as Str } from "effect";
import type { PlatformError } from "effect/PlatformError";

import { readText } from "./files.ts";

/** The prompt file inside this package, for both `src/cli` and `dist/cli`. */
export const installPromptPath = (): string =>
  `${import.meta.dirname}/../../prompts/install-effect-conventions.md`;

/** Drops the YAML frontmatter Pi reads, keeping the instructions. */
export const stripFrontmatter = (text: string): string => {
  if (!Str.startsWith(text, "---\n")) return text;
  const rest = Str.slice(text, 4);
  const end = Str.indexOf(rest, "\n---\n");
  return Option.match(end, {
    onNone: () => text,
    onSome: (index) => Str.trimStart(Str.slice(rest, index + 5)),
  });
};

/**
 * Fills the Pi argument placeholders with their defaults, so the prompt reads as
 * instructions outside Pi too. `${@:-default}` becomes `default`; `${@}` and
 * `$ARGUMENTS` become nothing.
 */
export const expandArguments = (text: string, argument = ""): string =>
  Str.replace(
    // oxlint-disable-next-line effecttsgo/prefer-effect-string -- the fallback is a capture group, which a string replacement cannot supply
    text.replace(/\$\{@:-([^}]*)\}/g, (_match, fallback: string) => fallback),
    /\$\{@\}|\$ARGUMENTS|\$@/g,
    argument,
  );

/** The installation prompt, ready to paste into an agent. */
export const installPrompt: Effect.Effect<string, PlatformError, FileSystem.FileSystem> =
  Effect.map(readText(installPromptPath()), (text) => expandArguments(stripFrontmatter(text)));
