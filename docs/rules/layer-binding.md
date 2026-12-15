# `layer-binding`

`@ftrdotdev/effect-conventions/layer-binding` · warning in `recommended`, error in `strict`

A layer is a module-level binding named after its service. This rule reports
names that hide which service they bind.

## Reports

```ts
export const liveLayer = Layer.succeed(Store, { read: () => 1 }); // reported
export const StoreLiveLayer = Layer.succeed(Store, { read: () => 2 }); // reported
export const tuiConfigLive = (path: string) => Layer.succeed(Store, { read: () => path.length }); // reported
```

The name check reads module-level bindings built from `Layer.*`, `.layer(…)`,
`this.toLayer(…)`, or a `Layer.Layer` annotation.

## Why

The name is read at the call site: `TrackerStoreLayer` names the service.
`Live`, `Impl`, `Default`, `Fake`, `Mock`, `Prod` and `Stub` are rejected
anywhere; `With`, `Use` and `Make` at an edge; `Test` only as the final word after a service.

A module-level binding is also tree-shakeable, so it is dropped when nothing names it.

## Fix

```ts
export const TrackerStoreLayer = Layer.effect(TrackerStore, makeStore);
export const TrackerStoreTestLayer = (store: Store) => Layer.succeed(TrackerStore, store);
```

| You need                     | Name it                  |
| ---------------------------- | ------------------------ |
| A layer that never varies    | `<Service>Layer`         |
| A layer that takes arguments | `<Service>Layer(args)`   |
| A test binding               | `<Service>TestLayer`     |
| A second way to bind it      | `<Service><Source>Layer` |

## Exceptions

A test double is still `<Service>TestLayer`. A generated module may suppress the rule; name the generator in the reason.

## Upstream

`effecttsgo/no-static-layer-on-service` owns the static half: a layer held as a
static member of a service class. This rule owns the module-level name.
