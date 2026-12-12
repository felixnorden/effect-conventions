/**
 * Loads the `@effect/tsgo` presets, or fails with the instruction that fixes it.
 *
 * The peer is declared optional so a repository can take
 * `@ftrdotdev/effect-conventions/oxlint/rules` without the upstream package.
 * The full preset needs it, and a bare `ERR_MODULE_NOT_FOUND` from inside this
 * package names neither the missing package nor the fix, so the import is
 * wrapped.
 */
import type { OxlintConfig } from "oxlint";

import { PINNED } from "../cli/versions.ts";

/** The upstream presets the full exports are built from. */
export interface UpstreamPresets {
  readonly antipattern: OxlintConfig;
  readonly correctness: OxlintConfig;
  readonly effectNative: OxlintConfig;
  readonly recommended: OxlintConfig;
  readonly strict: OxlintConfig;
  readonly style: OxlintConfig;
}

/** How the presets are imported, injected so the failure path can be tested. */
export type PresetImporter = () => Promise<UpstreamPresets>;

/**
 * The `@effect/tsgo` version this package tests against, read from the same
 * table `init` installs, so the install instruction and the pin cannot drift.
 */
export const SUPPORTED_TSGO = PINNED["@effect/tsgo"];

const MISSING_PEER =
  "@ftrdotdev/effect-conventions/oxlint builds on the @effect/tsgo presets, so " +
  "@effect/tsgo must be installed. Install the tested version with " +
  `\`bun add -d @effect/tsgo@${SUPPORTED_TSGO}\` (or the equivalent add command ` +
  "for your package manager), then rerun the lint. For the ten rules without the " +
  "upstream presets, import " +
  "@ftrdotdev/effect-conventions/oxlint/rules instead.";

/** A resolution failure, which is the one a reader can fix by installing. */
const isModuleNotFound = (cause: unknown): boolean =>
  typeof cause === "object" &&
  cause !== null &&
  (cause as { readonly code?: unknown }).code === "ERR_MODULE_NOT_FOUND";

/**
 * The upstream presets, with a failure that names the missing package.
 *
 * Only a resolution failure gets that message: a `@effect/tsgo` that is
 * installed but whose presets throw for another reason is a different defect,
 * and telling the reader to install it again would hide the cause.
 */
export const loadUpstreamPresets = async (
  importPresets: PresetImporter,
): Promise<UpstreamPresets> => {
  try {
    return await importPresets();
  } catch (cause) {
    if (!isModuleNotFound(cause)) throw cause;
    throw new Error(MISSING_PEER, { cause });
  }
};
