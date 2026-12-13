# `no-by-index-read`

`@ftrdotdev/effect-conventions/no-by-index-read` · warning in `recommended`, error in `strict`

Read a parallel array through `at(values, index)`. Name the array `…ByIndex`.

## Reports

```ts
const tagByIndex = ["a"];
const first = tagByIndex[0]; // reported

const tag = walk.byIndex[index]; // reported
```

Every computed read of a binding named `byIndex` or ending in `ByIndex`. A write
is left alone, because that is how the walk builds the array. That includes a
destructuring, `for…of` or `for…in` target. A named property such as `length` is
not an element read.

## Why

`noUncheckedIndexedAccess` types the read as `T | undefined`, even when one walk
built both arrays. Three answers are wrong:

- `values[index]!` asserts what the compiler refused to check;
- `values[index] ?? fallback` invents a value for an index that cannot be
  missing, so the fallback hides the day the pairing breaks;
- a guard for a branch the types already exclude adds a case nobody can reach.

The pairing is the invariant, so it gets one name and one check: `at` throws on
an index the array does not hold, at the walk that broke it.

## Fix

```ts
import { at } from "./at.ts";

const item = at(items, index);
const tag = at(tagByIndex, index);
```

One `at` per repository, in the module that owns the walk.

## Exceptions

A read inside the loop that builds the array, where the index came from the same
walk. Suppress with that reasoning on the line; an `at`-shaped read is the same
length and proves the invariant.

## Upstream

No equivalent. The compiler reports the type of the read, not whether the two
arrays still pair.
