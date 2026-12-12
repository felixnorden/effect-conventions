# `inline-service-shape`

`@ftrdotdev/effect-conventions/inline-service-shape` · warning in `recommended`, error in `strict`

Write a service shape inline in the `Context.Service` or `Context.Tag` type
parameter. Do not give the contract a second name.

## Reports

```ts
// reported: StoreShape is a second name for the contract
interface StoreShape {
  readonly read: () => number;
}
export class Store extends Context.Service<Store, StoreShape>()("app/Store") {}
```

Also reported in `Context.Tag("key")<Self, Shape>()` and the function form
`Context.Service<Shape>("key")`.

## Why

The contract is `Tag["Service"]`. A separate interface is exported and imported
as its own thing, so it acquires callers that never mention the tag, and the
contract now has two places to edit. Keeping the shape inline keeps the tag, the
method set and the layer in one screen.

A named interface is still right for a value a service carries or returns:
`LogSink`, `ChromePort`.

## Fix

```ts
export class TrackerStore extends Context.Service<
  TrackerStore,
  {
    readonly read: (id: ItemId) => Effect.Effect<Result.Result<Item, "missing">>;
  }
>()("effect-conventions/tracker/store/TrackerStore") {}
```

To name the shape, derive it: `type StoreShape = TrackerStore["Service"]`.

## Exceptions

When the shape is generic over a value type that the inline form cannot express,
keep the interface unexported and write the reason on the suppression line.

## Upstream

`effecttsgo/service-not-as-class` reports `Context.Service` used as a variable
rather than a class. `non-object-effect-service-type` and
`generic-effect-services` shape-check the v3 surface only, so neither fires in a
v4 project.
