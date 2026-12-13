# `layer-binding`

`@ftrdotdev/effect-conventions/layer-binding` · warning in `recommended`, error in `strict`

A layer is a module-level binding named after its service. It is never a
`static` member of the service class.

The static check reads a service class's static members: a `Layer.*` call,
`this.toLayer(…)`, or a `Layer.Layer` annotation. Anything else is left alone.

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
`layer`, `liveLayer`, and the `Live`/`Impl`/`Default` words do not.

## Fix

```ts
export const TrackerStoreLayer = Layer.effect(TrackerStore, makeStore);
export const TrackerStoreTestLayer = (store: Store) => Layer.succeed(TrackerStore, store);
export const MentionResolverOfflineLayer = Layer.succeed(…);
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
