/**
 * A closed union branched with `Match.exhaustive`, and the constructor object
 * that builds each variant in one place.
 */
import { Match } from "effect";

export type SettleDecision =
  | { readonly kind: "stay" }
  | { readonly kind: "settle"; readonly at: number };

/** One constructor per variant: name it after the type, in screaming snake. */
export const SETTLE_DECISION = {
  stay: (): SettleDecision => ({ kind: "stay" }),
  settle: (at: number): SettleDecision => ({ kind: "settle", at }),
};

/** A closed union: `Match.exhaustive`, and nothing after it. */
export const textFor = (decision: SettleDecision): string =>
  Match.value(decision).pipe(
    Match.discriminators("kind")({
      stay: () => "stay",
      settle: ({ at }) => `settle at ${at}`,
    }),
    Match.exhaustive,
  );

/** An open domain: a fallback, and no exhaustive arm. */
export const prefixOf = (value: string): string =>
  Match.value(value).pipe(
    Match.when("a", () => "A"),
    Match.orElse(() => "?"),
  );
