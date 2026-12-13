/**
 * One `describe` per rule: the finding it must produce, and the nearby shapes
 * it must leave alone.
 *
 * Every case runs the published plugin through the pinned Oxlint, so a rule is
 * proved through the same seam a consumer uses.
 */
import { describe, expect, it } from "bun:test";

import { lintRule } from "../../test-support/oxlint-fixture.ts";
import { ruleId } from "./rules-only.ts";

const NO_OK_UNION = ruleId("no-ok-union");
const LAYER_BINDING = ruleId("layer-binding");
const NO_DEEP_IMPORT = ruleId("no-deep-effect-import");
const UNION_CONSTRUCTOR = ruleId("union-constructor");
const MATCH_OVER_SWITCH = ruleId("match-over-switch");
const NO_BY_INDEX_READ = ruleId("no-by-index-read");
const INLINE_SERVICE_SHAPE = ruleId("inline-service-shape");
const NAMED_SPAN = ruleId("named-span");
const DATA_MODULE_ALIAS = ruleId("effect-data-module-alias");
const NO_FALLBACK_BESIDE_EXHAUSTIVE = ruleId("no-fallback-beside-exhaustive");

describe("no-ok-union", () => {
  it("reports an ok union written as an alias", async () => {
    const found = await lintRule(
      NO_OK_UNION,
      `export type Read = { ok: true; value: number } | { ok: false; reason: string };\n`,
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain("Result.Result<Value, Failure>");
  });

  it("leaves optional ok flags alone", async () => {
    const found = await lintRule(
      NO_OK_UNION,
      `export type Read = { ok?: true; value: number } | { ok?: false; reason: string };\n`,
    );
    expect(found).toHaveLength(0);
  });

  it("reports string-literal ok keys", async () => {
    const found = await lintRule(
      NO_OK_UNION,
      `export type Read = { "ok": true; value: number } | { "ok": false; reason: string };\n`,
    );
    expect(found).toHaveLength(1);
  });

  it("reports an ok union written inline as a return type", async () => {
    const found = await lintRule(
      NO_OK_UNION,
      `export const read = (): { ok: true } | { ok: false } => ({ ok: true });\n`,
    );
    expect(found).toHaveLength(1);
  });

  it("leaves a Result-typed function alone", async () => {
    const found = await lintRule(
      NO_OK_UNION,
      `import { Result } from "effect";\nexport const read = (): Result.Result<number, "missing"> => Result.succeed(1);\n`,
    );
    expect(found).toHaveLength(0);
  });

  it("leaves a union with an extra arm alone", async () => {
    const found = await lintRule(
      NO_OK_UNION,
      `export type Read = { ok: true; value: number } | { ok: false; reason: string } | null;\n`,
    );
    expect(found).toHaveLength(0);
  });

  it("leaves two arms with the same ok flag alone", async () => {
    const found = await lintRule(
      NO_OK_UNION,
      `export type Read = { ok: true; value: number } | { ok: true; reason: string };\n`,
    );
    expect(found).toHaveLength(0);
  });

  it("leaves a union of one ok arm alone", async () => {
    const found = await lintRule(NO_OK_UNION, `export type Read = { ok: true }; \n`);
    expect(found).toHaveLength(0);
  });
});

describe("layer-binding", () => {
  const service = `import { Context, Layer } from "effect";
export class Store extends Context.Service<Store, { readonly read: () => number }>()("app/Store") {}
`;

  it("reports a layer held as a static member", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `${service}
export class Holder extends Context.Service<Holder, {}>()("app/Holder") {
  static readonly layer = Layer.succeed(Holder, {});
}
`,
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain("Move it to module scope");
  });

  it("reports a Command.Service layer built with this.toLayer", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `import { Command, Effect } from "effect";
export class StartExport extends Command.Service<StartExport>()("app/StartExport") {
  static readonly layer = this.toLayer(Effect.succeed({}));
}
`,
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain("static layer");
  });

  it("leaves a static non-layer member alone", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `${service}
export class Holder extends Context.Service<Holder, {}>()("app/Holder") {
  static readonly version = 1;
}
`,
    );
    expect(found).toHaveLength(0);
  });

  it("reports a lower-case binding built by a .layer constructor", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `import { ConfigProvider } from "effect";
const configLayer = ConfigProvider.layer(ConfigProvider.fromUnknown({}));
`,
    );
    expect(found).toHaveLength(1);
  });

  it("reports a lower-case binding whose .layer call is chained", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `import { ConfigProvider } from "effect";
const configLayer = ConfigProvider.layer(ConfigProvider.fromUnknown({})).pipe((layer) => layer);
`,
    );
    expect(found).toHaveLength(1);
  });

  it("reports a static layer wrapped in a type assertion", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `${service}
export class Holder extends Context.Service<Holder, {}>()("app/Holder") {
  static readonly layer = Layer.succeed(Holder, {}) as Layer.Layer<Holder>;
}
`,
    );
    expect(found).toHaveLength(1);
  });

  it("reports a private static layer", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `${service}
export class Holder extends Context.Service<Holder, {}>()("app/Holder") {
  static readonly #layer = Layer.succeed(Holder, {});
}
`,
    );
    expect(found).toHaveLength(1);
  });

  it("reports a static layer on a class expression", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `${service}
export const Holder = class extends Context.Service<Holder, {}>()("app/Holder") {
  static readonly layer = Layer.succeed(Holder, {});
};
`,
    );
    expect(found).toHaveLength(1);
  });

  it("reports module-level layers wrapped in assertions or conditionals", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `${service}
export const StoreLive = Layer.succeed(Store, { read: () => 1 }) as Layer.Layer<Store>;
export const StoreFake = Layer.succeed(Store, { read: () => 2 }) satisfies Layer.Layer<Store>;
export const StoreConditional = true
  ? Layer.succeed(Store, { read: () => 3 })
  : Layer.succeed(Store, { read: () => 4 });
`,
    );
    expect(found).toHaveLength(3);
  });

  it("reports a static layer on an anonymous or wrapped class expression", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `${service}
export default class extends Context.Service<Store, {}>()("app/Default") {
  static readonly layer = Layer.succeed(Store, { read: () => 1 });
}

export const Wrapped = (class extends Context.Service<Store, {}>()("app/Wrapped") {
  static readonly layer = Layer.succeed(Store, { read: () => 2 });
}) as unknown;
`,
    );
    expect(found).toHaveLength(2);
  });

  it("leaves an Effect wrapper with a layer argument alone", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `import { Effect, Layer } from "effect";
const program = Effect.provide({} as any, Layer.succeed({} as any, {}));
`,
    );
    expect(found).toHaveLength(0);
  });

  it("reports a layer passed through the pipe function", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `import { Layer, pipe } from "effect";
const configLayer = pipe(Layer.succeed({} as any, {}));
`,
    );
    expect(found).toHaveLength(1);
  });

  it("leaves a local layer helper alone", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `${service}
export const make = () => {
  const testLayer = Layer.succeed(Store, { read: () => 1 });
  return testLayer;
};
`,
    );
    expect(found).toHaveLength(0);
  });

  it("reports the lower-case names layer and liveLayer", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `${service}
export const layer = Layer.succeed(Store, { read: () => 1 });
export const liveLayer = Layer.succeed(Store, { read: () => 2 });
`,
    );
    expect(found).toHaveLength(2);
  });

  it("reports module-level testLayer, viewLayer, and configLayer", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `${service}
const testLayer = Layer.succeed(Store, { read: () => 1 });
const viewLayer = Layer.succeed(Store, { read: () => 2 });
const configLayer = Layer.succeed(Store, { read: () => 3 });
`,
    );
    expect(found).toHaveLength(3);
  });

  it("rejects a variant word inside the stem", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `${service}
const StoreFakeConfigLayer = Layer.succeed(Store, { read: () => 1 });
const StoreLiveTestLayer = Layer.succeed(Store, { read: () => 2 });
const StoreTestFooLayer = Layer.succeed(Store, { read: () => 3 });
const StoreTestWithLayer = Layer.succeed(Store, { read: () => 4 });
`,
    );
    expect(found).toHaveLength(4);
  });

  it("rejects TestLayer and TestStoreLayer", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `${service}
const TestLayer = Layer.succeed(Store, { read: () => 1 });
const TestStoreLayer = Layer.succeed(Store, { read: () => 2 });
`,
    );
    expect(found).toHaveLength(2);
  });

  it("reports a variant word before the Layer suffix", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `${service}
export const StoreLiveLayer = Layer.succeed(Store, { read: () => 1 });
export const FakeStoreLayer = Layer.succeed(Store, { read: () => 2 });
`,
    );
    expect(found).toHaveLength(2);
  });

  it("reports a misnamed layer factory", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `${service}
export const tuiConfigLive = (path: string) => Layer.succeed(Store, { read: () => path.length });
`,
    );
    expect(found).toHaveLength(1);
  });

  it("accepts the three layer shapes", async () => {
    const found = await lintRule(
      LAYER_BINDING,
      `${service}
export const StoreLayer = Layer.succeed(Store, { read: () => 1 });
export const StoreTestLayer = Layer.succeed(Store, { read: () => 2 });
export const StoreOfflineLayer = Layer.succeed(Store, { read: () => 3 });
export const StoreWithPathLayer = (path: string) => Layer.succeed(Store, { read: () => path.length });
`,
    );
    expect(found).toHaveLength(0);
  });
});

describe("no-deep-effect-import", () => {
  it("reports a deep import of a stable module", async () => {
    const found = await lintRule(
      NO_DEEP_IMPORT,
      `import { Result } from "effect/Result";\nexport const ok = Result.succeed(1);\n`,
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain('Import Result from "effect"');
  });

  it("reports a type-only deep import", async () => {
    const found = await lintRule(NO_DEEP_IMPORT, `import type { Schema } from "effect/Schema";\n`);
    expect(found).toHaveLength(1);
  });

  it("reports a named re-export", async () => {
    const found = await lintRule(NO_DEEP_IMPORT, `export { Result } from "effect/Result";\n`);
    expect(found).toHaveLength(1);
  });

  it("reports a star re-export", async () => {
    const found = await lintRule(NO_DEEP_IMPORT, `export * from "effect/Result";\n`);
    expect(found).toHaveLength(1);
  });

  it("reports a dynamic deep import", async () => {
    const found = await lintRule(
      NO_DEEP_IMPORT,
      `export const load = () => import("effect/Result");\n`,
    );
    expect(found).toHaveLength(1);
  });

  it("reports a deep import with an extension", async () => {
    const found = await lintRule(NO_DEEP_IMPORT, `import { Result } from "effect/Result.js";\n`);
    expect(found).toHaveLength(1);
  });

  it("leaves an unstable module imported by its path alone", async () => {
    const found = await lintRule(
      NO_DEEP_IMPORT,
      `import { FileSystem } from "effect/FileSystem";\nexport type Fs = typeof FileSystem;\n`,
    );
    expect(found).toHaveLength(0);
  });

  it("leaves the root import alone", async () => {
    const found = await lintRule(NO_DEEP_IMPORT, `import { Result } from "effect";\n`);
    expect(found).toHaveLength(0);
  });
});

describe("union-constructor", () => {
  const union = `export type SettleDecision =
  | { readonly kind: "stay" }
  | { readonly kind: "settle"; readonly at: number };
`;

  it("reports a kind union with no constructor object", async () => {
    const found = await lintRule(UNION_CONSTRUCTOR, union);
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain("SETTLE_DECISION");
  });

  it("leaves a union with an extra non-literal arm alone", async () => {
    const found = await lintRule(
      UNION_CONSTRUCTOR,
      `export type SettleDecision =
  | { readonly kind: "stay" }
  | { readonly kind: "settle"; readonly at: number }
  | null;
`,
    );
    expect(found).toHaveLength(0);
  });

  it("reports string-literal kind keys", async () => {
    const found = await lintRule(
      UNION_CONSTRUCTOR,
      `export type SettleDecision =
  | { readonly "kind": "stay" }
  | { readonly "kind": "settle"; readonly at: number };
`,
    );
    expect(found).toHaveLength(1);
  });

  it("reports an empty constructor object", async () => {
    const found = await lintRule(
      UNION_CONSTRUCTOR,
      `${union}
export const SETTLE_DECISION = {};
`,
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain("empty object");
  });

  it("leaves the union alone once the constructor object exists", async () => {
    const found = await lintRule(
      UNION_CONSTRUCTOR,
      `${union}
export const SETTLE_DECISION = {
  stay: () => ({ kind: "stay" as const }),
  settle: (at: number) => ({ kind: "settle" as const, at }),
};
`,
    );
    expect(found).toHaveLength(0);
  });

  it("leaves a non-exported union alone", async () => {
    const found = await lintRule(
      UNION_CONSTRUCTOR,
      `type SettleDecision = { readonly kind: "stay" } | { readonly kind: "settle" };\nexport type Copy = SettleDecision;\n`,
    );
    expect(found).toHaveLength(0);
  });

  it("leaves a union that is not made of kind arms alone", async () => {
    const found = await lintRule(UNION_CONSTRUCTOR, `export type Level = "low" | "high";\n`);
    expect(found).toHaveLength(0);
  });
});

describe("match-over-switch", () => {
  const branch = `export type SettleDecision = { readonly kind: "stay" } | { readonly kind: "settle" };
export const textFor = (decision: SettleDecision): string => {
  switch (decision.kind) {
    case "stay":
      return "s";
    case "settle":
      return "x";
  }
};
`;

  it("reports a value-returning switch on kind in a file that imports Effect", async () => {
    const found = await lintRule(MATCH_OVER_SWITCH, `import { Match } from "effect";\n${branch}`);
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain("Match.exhaustive");
  });

  it("leaves the same switch alone in a file with no Effect import", async () => {
    const found = await lintRule(MATCH_OVER_SWITCH, branch);
    expect(found).toHaveLength(0);
  });

  it("leaves a switch alone after only a type-only Effect import", async () => {
    const found = await lintRule(
      MATCH_OVER_SWITCH,
      `import type { Match } from "effect";\n${branch}`,
    );
    expect(found).toHaveLength(0);
  });

  it("leaves a switch alone after only a specifier-level type import", async () => {
    const found = await lintRule(
      MATCH_OVER_SWITCH,
      `import { type Match } from "effect";\n${branch}`,
    );
    expect(found).toHaveLength(0);
  });

  it("leaves a switch alone after a side-effect Effect import", async () => {
    const found = await lintRule(MATCH_OVER_SWITCH, `import "effect";\n${branch}`);
    expect(found).toHaveLength(0);
  });

  it("leaves a side-effect dispatch alone", async () => {
    const found = await lintRule(
      MATCH_OVER_SWITCH,
      `import { Effect } from "effect";
export const run = (kind: "a" | "b"): void => {
  switch (kind) {
    case "a":
      Effect.runSync(Effect.void);
      return;
    case "b":
      return;
  }
};
`,
    );
    expect(found).toHaveLength(0);
  });

  it("leaves a switch with a default arm alone", async () => {
    const found = await lintRule(
      MATCH_OVER_SWITCH,
      `import { Match } from "effect";
export const textFor = (decision: { kind: string }): string => {
  switch (decision.kind) {
    case "stay":
      return "s";
    default:
      return "x";
  }
};
`,
    );
    expect(found).toHaveLength(0);
  });
});

describe("no-by-index-read", () => {
  it("reports a direct read of a parallel array", async () => {
    const found = await lintRule(
      NO_BY_INDEX_READ,
      `const tagByIndex = ["a"];\nexport const first = tagByIndex[0];\n`,
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain("at(values, index)");
  });

  it("reports a read through a byIndex field", async () => {
    const found = await lintRule(
      NO_BY_INDEX_READ,
      `export const read = (walk: { readonly byIndex: readonly string[] }, index: number): string | undefined =>\n  walk.byIndex[index];\n`,
    );
    expect(found).toHaveLength(1);
  });

  it("leaves the write that builds the array alone", async () => {
    const found = await lintRule(
      NO_BY_INDEX_READ,
      `const tagByIndex: string[] = [];\ntagByIndex[0] = "a";\n`,
    );
    expect(found).toHaveLength(0);
  });

  it("leaves destructuring writes alone", async () => {
    const found = await lintRule(
      NO_BY_INDEX_READ,
      `const tagByIndex = ["a"];
[tagByIndex[0]] = ["b"];
({ value: tagByIndex[0] } = { value: "c" });
for (tagByIndex[0] of ["d"]) {
  tagByIndex[0];
}
`,
    );
    expect(found).toHaveLength(1);
  });

  it("leaves a for-in write alone", async () => {
    const found = await lintRule(
      NO_BY_INDEX_READ,
      `const tagByIndex = ["a"];
for (tagByIndex[0] in { a: 1 }) {
  tagByIndex[0];
}
`,
    );
    expect(found).toHaveLength(1);
  });

  it("leaves non-index string properties alone", async () => {
    const found = await lintRule(
      NO_BY_INDEX_READ,
      `const tagByIndex = ["a"];
export const size = tagByIndex["length"];
`,
    );
    expect(found).toHaveLength(0);
  });

  it("reports a numeric string index", async () => {
    const found = await lintRule(
      NO_BY_INDEX_READ,
      `const tagByIndex = ["a"];
export const first = tagByIndex["0"];
`,
    );
    expect(found).toHaveLength(1);
  });

  it("reports a read used as a default value", async () => {
    const found = await lintRule(
      NO_BY_INDEX_READ,
      `const tagByIndex = ["a"];
const [first = tagByIndex[0]] = [];
export const value = first;
`,
    );
    expect(found).toHaveLength(1);
  });

  it("leaves an array with another name alone", async () => {
    const found = await lintRule(
      NO_BY_INDEX_READ,
      `const tags = ["a"];\nexport const first = tags[0];\n`,
    );
    expect(found).toHaveLength(0);
  });
});

describe("inline-service-shape", () => {
  it("reports a named interface as the service shape", async () => {
    const found = await lintRule(
      INLINE_SERVICE_SHAPE,
      `import { Context } from "effect";
interface StoreShape { readonly read: () => number }
export class Store extends Context.Service<Store, StoreShape>()("app/Store") {}
`,
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain("inline");
  });

  it("reports the function form with a named shape", async () => {
    const found = await lintRule(
      INLINE_SERVICE_SHAPE,
      `import { Context } from "effect";
interface StoreShape { readonly read: () => number }
export const Store = Context.Service<StoreShape>("app/Store");
`,
    );
    expect(found).toHaveLength(1);
  });

  it("reports Context.Tag with a named shape", async () => {
    const found = await lintRule(
      INLINE_SERVICE_SHAPE,
      `import { Context } from "effect";
interface PortShape { readonly write: () => void }
export class Port extends Context.Tag("app/Port")<Port, PortShape>() {}
`,
    );
    expect(found).toHaveLength(1);
  });

  it("reports a class expression with a named shape", async () => {
    const found = await lintRule(
      INLINE_SERVICE_SHAPE,
      `import { Context } from "effect";
interface StoreShape { readonly read: () => number }
export const Store = class extends Context.Service<Store, StoreShape>()("app/Store") {};
`,
    );
    expect(found).toHaveLength(1);
  });

  it("leaves an inline shape alone", async () => {
    const found = await lintRule(
      INLINE_SERVICE_SHAPE,
      `import { Context } from "effect";
export class Store extends Context.Service<Store, { readonly read: () => number }>()("app/Store") {}
`,
    );
    expect(found).toHaveLength(0);
  });

  it("leaves the one-argument Self-only form alone", async () => {
    const found = await lintRule(
      INLINE_SERVICE_SHAPE,
      `import { Context } from "effect";
export class Store extends Context.Service<Store>()("app/Store", { make: () => ({ read: () => 1 }) }) {}
`,
    );
    expect(found).toHaveLength(0);
  });
});

describe("named-span", () => {
  it("reports an unnamed Effect.fn", async () => {
    const found = await lintRule(
      NAMED_SPAN,
      `import { Effect } from "effect";\nexport const plan = Effect.fn(function* () { return 1; });\n`,
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain('Effect.fn("Service.method")');
  });

  it("reports Effect.fn called with no arguments", async () => {
    const found = await lintRule(
      NAMED_SPAN,
      `import { Effect } from "effect";\nexport const plan = Effect.fn();\n`,
    );
    expect(found).toHaveLength(1);
  });

  it("leaves a span name wrapped in an assertion alone", async () => {
    const found = await lintRule(
      NAMED_SPAN,
      `import { Effect } from "effect";
export const plan = Effect.fn("Nudger.plan" as const)(function* () { return 1; });
export const retry = Effect.fn("Nudger.retry"!)(function* () { return 1; });
`,
    );
    expect(found).toHaveLength(0);
  });

  it("leaves a named span alone", async () => {
    const found = await lintRule(
      NAMED_SPAN,
      `import { Effect } from "effect";\nexport const plan = Effect.fn("Nudger.plan")(function* () { return 1; });\n`,
    );
    expect(found).toHaveLength(0);
  });

  it("leaves Effect.fnUntraced alone", async () => {
    const found = await lintRule(
      NAMED_SPAN,
      `import { Effect } from "effect";\nexport const mid = Effect.fnUntraced(function* () { return 1; });\n`,
    );
    expect(found).toHaveLength(0);
  });
});

describe("effect-data-module-alias", () => {
  it("reports an unaliased data module", async () => {
    const found = await lintRule(
      DATA_MODULE_ALIAS,
      `import { Array } from "effect";\nexport const first = Array.head([1]);\n`,
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain("Array as Arr");
  });

  it("reports Record, String and Number", async () => {
    const found = await lintRule(
      DATA_MODULE_ALIAS,
      `import { Number, Record, String } from "effect";\nexport const all = [Number, Record, String];\n`,
    );
    expect(found).toHaveLength(3);
  });

  it("leaves the alias form alone", async () => {
    const found = await lintRule(
      DATA_MODULE_ALIAS,
      `import { Array as Arr, String as Str } from "effect";\nexport const both = [Arr.head([1]), Str.trim(" a ")];\n`,
    );
    expect(found).toHaveLength(0);
  });

  it("leaves type-only imports alone", async () => {
    const found = await lintRule(
      DATA_MODULE_ALIAS,
      `import type { Array } from "effect";\nimport { type String } from "effect";\nexport type Value = Array<number>;\n`,
    );
    expect(found).toHaveLength(0);
  });

  it("leaves a module that does not shadow a global alone", async () => {
    const found = await lintRule(
      DATA_MODULE_ALIAS,
      `import { Effect, Order } from "effect";\nexport const both = [Effect.void, Order.String];\n`,
    );
    expect(found).toHaveLength(0);
  });
});

describe("no-fallback-beside-exhaustive", () => {
  it("reports a chain with exhaustive and a fallback", async () => {
    const found = await lintRule(
      NO_FALLBACK_BESIDE_EXHAUSTIVE,
      `import { Match } from "effect";
export const textFor = (value: "a" | "b"): string =>
  Match.value(value).pipe(Match.when("a", () => "A"), Match.exhaustive, Match.orElse(() => "?"));
`,
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain("opposite jobs");
  });

  it("reports the fallback before exhaustive", async () => {
    const found = await lintRule(
      NO_FALLBACK_BESIDE_EXHAUSTIVE,
      `import { Match } from "effect";
export const textFor = (value: "a" | "b"): string =>
  Match.value(value).pipe(Match.otherwise(() => "?"), Match.exhaustive);
`,
    );
    expect(found).toHaveLength(1);
  });

  it("reports a bare fallback reference", async () => {
    const found = await lintRule(
      NO_FALLBACK_BESIDE_EXHAUSTIVE,
      `import { Match } from "effect";
export const textFor = (value: "a" | "b"): string =>
  Match.value(value).pipe(Match.when("a", () => "A"), Match.exhaustive, Match.orElse);
`,
    );
    expect(found).toHaveLength(1);
  });

  it("leaves exhaustive alone", async () => {
    const found = await lintRule(
      NO_FALLBACK_BESIDE_EXHAUSTIVE,
      `import { Match } from "effect";
export const textFor = (value: "a" | "b"): string =>
  Match.value(value).pipe(Match.when("a", () => "A"), Match.exhaustive);
`,
    );
    expect(found).toHaveLength(0);
  });

  it("leaves an open domain with only a fallback alone", async () => {
    const found = await lintRule(
      NO_FALLBACK_BESIDE_EXHAUSTIVE,
      `import { Match } from "effect";
export const prefix = (value: string): string => Match.value(value).pipe(Match.otherwise(() => "?"));
`,
    );
    expect(found).toHaveLength(0);
  });
});
