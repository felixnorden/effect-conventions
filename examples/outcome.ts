/**
 * Outcomes, not boolean pairs: `Result` for a step that can refuse, `Option`
 * for a lookup, and `at` for an index the compiler cannot see.
 */
import { Array as Arr, Option, Result } from "effect";

/** A step that succeeds with a value or refuses with a named reason. */
export const findTitle = (
  items: readonly { readonly id: string; readonly title: string }[],
  id: string,
): Result.Result<string, "missing"> => {
  const found = Arr.findFirst(items, (item) => item.id === id);
  return Option.match(found, {
    onNone: () => Result.fail("missing" as const),
    onSome: (item) => Result.succeed(item.title),
  });
};

/** A lookup that may find nothing: the caller decides what absence means. */
export const firstTitle = (items: readonly { readonly title: string }[]): Option.Option<string> =>
  Option.map(Arr.head(items), (item) => item.title);

/**
 * The index a parallel array shares with the walk that built it.
 *
 * `noUncheckedIndexedAccess` types the read as possibly missing, so the check is
 * real: it throws at the walk that broke the pairing, not at a default that
 * hides it.
 */
export const at = <A>(values: readonly A[], index: number): A => {
  const value = values[index];
  if (value === undefined) {
    throw new Error(`index ${index} is outside an array of ${values.length}`);
  }
  return value;
};

/** Reading the parallel array through `at` is the convention. */
export const tagAt = (tagByIndex: readonly string[], index: number): string =>
  at(tagByIndex, index);
