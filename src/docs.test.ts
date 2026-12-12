/**
 * The docs are a deliverable, so they get a gate: every relative link resolves,
 * every rule page follows one template, and each page states the severity the
 * preset actually sets. Length budgets keep the pages from growing back into
 * essays.
 */
import { describe, expect, it } from "bun:test";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { PINNED } from "./cli/versions.ts";
import { repoRoot } from "../test-support/oxlint-fixture.ts";
import rules from "./oxlint/plugin.ts";
import { ruleId, ruleSeverities } from "./oxlint/rules-only.ts";

const markdownFiles = (directory: string): readonly string[] => {
  const found: string[] = [];
  for (const entry of readdirSync(directory)) {
    const full = path.join(directory, entry);
    if (statSync(full).isDirectory()) found.push(...markdownFiles(full));
    else if (entry.endsWith(".md")) found.push(full);
  }
  return found;
};

const relativeLinks = (text: string): readonly string[] => {
  const found: string[] = [];
  for (const match of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = match[1];
    if (target === undefined) continue;
    if (target.startsWith("http") || target.startsWith("#") || target.startsWith("mailto:")) {
      continue;
    }
    found.push(target.split("#")[0] ?? target);
  }
  return found;
};

const read = (relative: string): string => readFileSync(path.join(repoRoot, relative), "utf8");

const documents = [
  ...markdownFiles(path.join(repoRoot, "docs")),
  path.join(repoRoot, "AGENTS.md"),
  path.join(repoRoot, "README.md"),
  path.join(repoRoot, "eval", "README.md"),
  path.join(repoRoot, "eval", "RESULTS.md"),
  path.join(repoRoot, "examples", "README.md"),
  path.join(repoRoot, "skills", "effect-conventions", "SKILL.md"),
];

const rulePage = (name: string): string => read(`docs/rules/${name}.md`);

describe("the documentation", () => {
  it("resolves every relative link", () => {
    const broken: string[] = [];
    for (const file of documents) {
      for (const target of relativeLinks(readFileSync(file, "utf8"))) {
        if (target === "") continue;
        if (!existsSync(path.resolve(path.dirname(file), target))) {
          broken.push(`${path.relative(repoRoot, file)} -> ${target}`);
        }
      }
    }
    expect(broken).toEqual([]);
  });

  it("links every rule page from the catalog", () => {
    const catalog = read("docs/rules/README.md");
    const missing = Object.keys(rules.rules).filter((name) => !catalog.includes(`./${name}.md`));
    expect(missing).toEqual([]);
  });
});

describe("rule pages", () => {
  it("state the severity the preset sets", () => {
    for (const name of Object.keys(rules.rules)) {
      const severity = ruleSeverities[ruleId(name)];
      const expected = severity === "error" ? "error" : "warning";
      const first = rulePage(name).split("\n").slice(0, 5).join("\n");
      expect(first).toContain(ruleId(name));
      expect(first).toContain(expected);
    }
  });

  it("follow the template", () => {
    for (const name of Object.keys(rules.rules)) {
      const page = rulePage(name);
      for (const heading of ["## Reports", "## Why", "## Fix", "## Exceptions", "## Upstream"]) {
        expect(page).toContain(heading);
      }
      expect(page).not.toContain("## Premise");
    }
  });

  it("stay inside the length budget", () => {
    const over: string[] = [];
    for (const name of Object.keys(rules.rules)) {
      const lines = rulePage(name).trimEnd().split("\n").length;
      if (lines > 55) over.push(`${name}: ${lines}`);
    }
    expect(over).toEqual([]);
  });
});

describe("versions", () => {
  it("keeps the docs in step with the pinned toolchain", () => {
    const pages = ["docs/versions.md", "docs/install.md", "README.md"];
    for (const version of Object.values(PINNED)) {
      for (const page of pages) expect(read(page)).toContain(version);
    }
  });
});

describe("README and guide", () => {
  it("keep the README inside its budget", () => {
    expect(read("README.md").split("\n").length).toBeLessThanOrEqual(110);
  });

  it("keep the guide inside its budget", () => {
    expect(read("docs/effect-conventions.md").split("\n").length).toBeLessThanOrEqual(280);
  });
});

describe("the skill", () => {
  const skill = read("skills/effect-conventions/SKILL.md");

  it("carries the frontmatter the loader reads", () => {
    expect(skill.startsWith("---\n")).toBe(true);
    expect(skill).toContain("\nname: effect-conventions\n");
    expect(skill).toContain("\ndescription: ");
  });

  it("names the package the docs come from", () => {
    expect(skill).toContain("@ftrdotdev/effect-conventions");
  });

  it("defers the wiring steps to AGENTS.md", () => {
    expect(skill).toContain("AGENTS.md");
    expect(skill).not.toContain("patch --typescript");
    expect(existsSync(path.join(repoRoot, "AGENTS.md"))).toBe(true);
  });

  it("meets the frontmatter limits", () => {
    const frontmatter = skill.split("---")[1] ?? "";
    const name = /^name: (.+)$/m.exec(frontmatter)?.[1] ?? "";
    const description = /^description: (.+)$/m.exec(frontmatter)?.[1] ?? "";
    expect(name).toMatch(/^[a-z0-9-]{1,64}$/);
    expect(description.length).toBeGreaterThan(0);
    expect(description.length).toBeLessThanOrEqual(1024);
    expect(frontmatter).not.toContain("<");
  });

  it("stays inside its budget", () => {
    expect(skill.split("\n").length).toBeLessThanOrEqual(95);
  });
});

describe("the agent reference", () => {
  const reference = read("AGENTS.md");

  it("carries a contents list, because it is longer than 100 lines", () => {
    expect(reference.split("\n").length).toBeGreaterThan(100);
    expect(reference).toContain("## Contents");
  });

  it("keeps the wiring steps the skill defers to", () => {
    expect(reference).toContain("## Wiring a repository");
    expect(reference).toContain("ignorePatterns");
  });
});

describe("the install prompt", () => {
  const prompt = read("prompts/install-effect-conventions.md");

  it("declares a description and an argument hint", () => {
    expect(prompt.startsWith("---\n")).toBe(true);
    expect(prompt).toContain("\ndescription: ");
    expect(prompt).toContain("\nargument-hint: ");
  });

  it("tells the agent to verify with doctor", () => {
    expect(prompt).toContain("effect-conventions doctor");
  });
});
