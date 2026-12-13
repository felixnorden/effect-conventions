# `layer-binding`

`@ftrdotdev/effect-conventions/layer-binding` · warning in `recommended`, error in `strict`

A layer is a module-level binding named after its service. It is never a
`static` member of the service class.

The static check reads static members of a service class: a `Layer.*` call, a
`.layer(…)` constructor, `this.toLayer(…)`, or a `Layer.Layer` annotation; the name check reads module-level bindings only.

## Reports

```ts
export class Store extends Context.Service<Store, { readonly read: () => number }>()("app/Store") {
  static readonly layer = Layer.succeed(Store, { read: () => 1 }); // reported
}

export const liveLayer = Layer.succeed(Store, { read: () => 2 }); // reported
export const StoreLiveLayer = Layer.succeed(Store, { read: () => 3 }); // reported
// reported: the name does not say which service it binds
export const tuiConfigLive = (path: string) => Layer.succeed(Store, { read: () => path.length });
```

## Why

A `static` member ships with every import of the service and cannot be
tree-shaken; a module-level `const` is dropped when nothing names it.

The name is read at the call site: `TrackerStoreLayer` names the service.
`Live`, `Impl`, `Default`, `Fake`, `Mock`, `Prod` and `Stub` are rejected
anywhere; `With`, `Use` and `Make` at an edge; `Test` only as the final word after a service.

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

`effecttsgo/no-static-layer-on-service` states the static half, but no preset of
`@effect/tsgo@0.76.2` ships it, and naming a missing rule fails the config parse.
This rule owns the static check until a pinned release carries it.
