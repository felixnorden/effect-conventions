/**
 * A service, its shape, and its layers.
 *
 * Copy this shape: the tag holds the contract inline, the layers sit at module
 * scope, and the test layer replaces the binding a test cannot control.
 */
import { Context, Effect, Layer, Result } from "effect";

/** A value a service carries, so it keeps its own name. */
export interface Item {
  readonly id: string;
  readonly title: string;
}

export class ItemStore extends Context.Service<
  ItemStore,
  {
    readonly read: (id: string) => Result.Result<Item, "missing">;
    readonly list: Effect.Effect<readonly Item[]>;
  }
>()("@ftrdotdev/effect-conventions/examples/service/ItemStore") {}

/** The layer that never varies. */
export const ItemStoreLayer = Layer.succeed(ItemStore, {
  read: (id) => Result.succeed({ id, title: "Example" }),
  list: Effect.succeed([]),
});

/** The test binding: the store a test hands in. */
export const ItemStoreTestLayer = (items: readonly Item[]) =>
  Layer.succeed(ItemStore, {
    read: (id) => {
      const found = items.find((item) => item.id === id);
      return found === undefined ? Result.fail("missing" as const) : Result.succeed(found);
    },
    list: Effect.succeed(items),
  });

/** A service method: a named span, and a typed result. */
export const titles = Effect.fn("ItemStore.titles")(function* () {
  const store = yield* ItemStore;
  const items = yield* store.list;
  return items.map((item) => item.title);
});
