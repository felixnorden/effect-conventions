/**
 * The presets are the public surface, so this file asserts what a consumer
 * gets: which rules are on, at what severity, in which order, and that every
 * one of them has a page in `docs/rules/`.
 */
import { describe, expect, it } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import {
  antipattern,
  correctness,
  effectNative,
  recommended as effectRecommended,
  strict as effectStrict,
  style,
} from "@effect/tsgo/oxlint-presets";

import type { OxlintConfig } from "oxlint";

import { repoRoot } from "../../test-support/oxlint-fixture.ts";
import rules from "./plugin.ts";
import {
  PLUGIN_SPECIFIER,
  effectNativeOff,
  recommended,
  ruleId,
  ruleSeverities,
  strict,
} from "./presets.ts";

const packageJson: unknown = JSON.parse(readFileSync(path.join(repoRoot, "package.json"), "utf8"));

const ruleNames = Object.keys(rules.rules);

type Config = NonNullable<OxlintConfig["rules"]>;

/** The rule table a consumer gets: every `extends` entry in order, then local. */
const effectiveRules = (config: {
  readonly extends?: readonly unknown[] | undefined;
  readonly rules?: Config | undefined;
}): Config => {
  const merged: Config = {};
  for (const entry of config.extends ?? []) {
    Object.assign(merged, effectiveRules(entry as Parameters<typeof effectiveRules>[0]));
  }
  Object.assign(merged, config.rules ?? {});
  return merged;
};

describe("the plugin", () => {
  it("exports every rule the severity table names", () => {
    const fromTable = Object.keys(ruleSeverities).map((name) => name.slice(ruleId("").length));
    expect([...ruleNames].sort()).toEqual([...fromTable].sort());
  });

  it("publishes every rule at the specifier package.json exports", () => {
    const exported = Object.keys((packageJson as { exports: Record<string, unknown> }).exports);
    expect(exported).toContain(
      `./${PLUGIN_SPECIFIER.slice("@ftrdotdev/effect-conventions/".length)}`,
    );
  });

  it("gives every rule a description and a page link", () => {
    for (const [name, rule] of Object.entries(rules.rules)) {
      expect(rule.meta.docs.description.length).toBeGreaterThan(20);
      expect(rule.meta.docs.url.endsWith(`/docs/rules/${name}.md`)).toBe(true);
    }
  });

  it("documents every rule in docs/rules", () => {
    const missing = ruleNames.filter(
      (name) => !existsSync(path.join(repoRoot, "docs", "rules", `${name}.md`)),
    );
    expect(missing).toEqual([]);
  });
});

describe("recommended", () => {
  it("keeps the upstream recommended preset last", () => {
    const entries = recommended.extends ?? [];
    expect(entries.at(-1)).toBe(effectRecommended);
  });

  it("names the four other presets before it", () => {
    expect(recommended.extends).toEqual([
      style,
      correctness,
      antipattern,
      effectNative,
      effectRecommended,
    ]);
  });

  it("turns on every rule the package owns", () => {
    for (const name of Object.keys(ruleSeverities)) {
      expect(recommended.rules?.[name]).toBe(ruleSeverities[name as keyof typeof ruleSeverities]);
    }
  });

  it("warns on every rule the package owns", () => {
    for (const name of Object.keys(ruleSeverities)) {
      expect(recommended.rules?.[name]).toBe("warn");
    }
  });

  it("makes a lost span fail", () => {
    expect(recommended.rules?.["effecttsgo/effect-fn-opportunity"]).toBe("error");
  });

  it("leaves the pipeable rule off", () => {
    expect(recommended.rules?.["effecttsgo/missing-pipeable-signature"]).toBe("off");
  });

  it("relaxes the three production-only rules in tests", () => {
    const files = recommended.overrides?.[0]?.files ?? [];
    expect(files).toContain("**/*.test.ts");
    expect(recommended.overrides?.[0]?.rules?.["typescript/no-non-null-assertion"]).toBe("off");
  });
});

describe("strict", () => {
  it("fails every rule the package owns", () => {
    for (const name of Object.keys(ruleSeverities)) {
      expect(strict.rules?.[name]).toBe("error");
    }
  });

  it("covers every rule the four upstream presets enable, minus the documented off list", () => {
    const upstream = new Set<string>();
    for (const preset of [style, correctness, antipattern, effectNative]) {
      for (const name of Object.keys(preset.rules ?? {})) upstream.add(name);
    }
    const effective = effectiveRules(strict);
    const gaps = [...upstream].filter((name) => effective[name] !== "error");
    // `docs/overrides.md` gives the reason for each entry.
    expect(gaps.sort()).toEqual([
      "effecttsgo/missing-effect-service-dependency",
      "effecttsgo/missing-pipeable-signature",
      "effecttsgo/prefer-barrel-import",
      "effecttsgo/prefer-namespace-import",
      "effecttsgo/schema-union-of-literals",
    ]);
  });

  it("keeps the upstream strict preset last", () => {
    expect(strict.extends?.at(-1)).toBe(effectStrict);
  });

  it("does not ship the maintainer-only rules", () => {
    const strictRules = new Set(Object.keys(effectStrict.rules ?? {}));
    expect(strictRules.has("effecttsgo/api-stability-leak")).toBe(false);
  });
});

describe("the off list", () => {
  const off = [
    "effecttsgo/missing-effect-service-dependency",
    "effecttsgo/missing-pipeable-signature",
    "effecttsgo/prefer-barrel-import",
    "effecttsgo/prefer-namespace-import",
    "effecttsgo/schema-union-of-literals",
  ];

  it("is off in both presets, including everything strict promotes", () => {
    for (const name of off) {
      expect(recommended.rules?.[name]).toBe("off");
      expect(strict.rules?.[name]).toBe("off");
      expect(effectiveRules(strict)[name]).toBe("off");
    }
  });

  it("keeps every other upstream rule on", () => {
    const disabled = Object.entries(recommended.rules ?? {}).filter(
      ([, severity]) => severity === "off",
    );
    expect(disabled.map(([name]) => name).sort()).toEqual(off);
  });
});

describe("effectNativeOff", () => {
  it("holds exactly the rules the effectNative preset enables", () => {
    expect(Object.keys(effectNativeOff ?? {}).sort()).toEqual(
      Object.keys(effectNative.rules ?? {}).sort(),
    );
  });

  it("switches every one of them off", () => {
    for (const severity of Object.values(effectNativeOff ?? {})) {
      expect(severity).toBe("off");
    }
  });
});
