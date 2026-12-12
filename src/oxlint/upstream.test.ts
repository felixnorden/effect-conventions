/**
 * The optional peer: the full preset needs `@effect/tsgo`, and the failure must
 * name the fix. The importer is injected, so the failure path runs without
 * uninstalling anything.
 */
import { describe, expect, it } from "bun:test";

import { PINNED } from "../cli/versions.ts";
import type { UpstreamPresets } from "./upstream.ts";
import { loadUpstreamPresets, SUPPORTED_TSGO } from "./upstream.ts";

const notFound = (): Error =>
  Object.assign(new Error("Cannot find package '@effect/tsgo'"), {
    code: "ERR_MODULE_NOT_FOUND",
  });

const missing = (): Promise<UpstreamPresets> => Promise.reject(notFound());

describe("loadUpstreamPresets", () => {
  it("returns the presets when the peer is installed", async () => {
    const presets = await loadUpstreamPresets(async () => ({
      antipattern: {},
      correctness: {},
      effectNative: {},
      recommended: {},
      strict: {},
      style: {},
    }));
    expect(Object.keys(presets).sort()).toEqual([
      "antipattern",
      "correctness",
      "effectNative",
      "recommended",
      "strict",
      "style",
    ]);
  });

  it("names the package, the tested version and the alternative entry", async () => {
    const failure = await loadUpstreamPresets(missing).catch((cause: unknown) => cause);
    expect(failure).toBeInstanceOf(Error);
    const message = String(failure);
    expect(message).toContain("@effect/tsgo");
    expect(message).toContain(`bun add -d @effect/tsgo@${SUPPORTED_TSGO}`);
    expect(message).toContain("@ftrdotdev/effect-conventions/oxlint/rules");
  });

  it("keeps the resolution error as the cause", async () => {
    const failure = await loadUpstreamPresets(missing).catch((cause: unknown) => cause);
    expect((failure as Error).cause).toBeInstanceOf(Error);
  });

  it("reads the version from the pinned table", () => {
    expect(SUPPORTED_TSGO).toBe(PINNED["@effect/tsgo"]);
  });

  it("rethrows a failure that is not a missing package", async () => {
    const broken = new Error("preset export renamed");
    const failure = await loadUpstreamPresets(() => Promise.reject(broken)).catch(
      (cause: unknown) => cause,
    );
    expect(failure).toBe(broken);
    expect(String(failure)).not.toContain("must be installed");
  });
});
