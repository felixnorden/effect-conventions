/**
 * A value read out of text is decoded, not asserted: the schema carries the
 * shape and the range, and the caller gets the value or nothing.
 */
import { Effect, Schema } from "effect";

/** A port from a configuration line: an integer in the range of a TCP port. */
export const PortFromString = Schema.FiniteFromString.check(
  Schema.isInt(),
  Schema.isBetween({ minimum: 1, maximum: 65535 }),
);

/** `decodeOption` answers the value or nothing; a bad line is not a throw. */
export const portOf = Schema.decodeOption(PortFromString);

/** A value that crosses a boundary is a schema, and a schema can encode. */
export const ItemSchema = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
});

export type Item = typeof ItemSchema.Type;

/** Decoding inside an Effect keeps the failure in the error channel. */
export const decodeItem = Schema.decodeUnknownEffect(ItemSchema);

export const readItem = (input: unknown): Effect.Effect<Item, Schema.SchemaError> =>
  decodeItem(input);
