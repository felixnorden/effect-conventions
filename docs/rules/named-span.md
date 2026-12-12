# `named-span`

`@ftrdotdev/effect-conventions/named-span` · warning in `recommended`, error in `strict`

Give every `Effect.fn` span a name: `Effect.fn("Service.method")`.

## Reports

```ts
// reported: the traced form with a body and no name
export const plan = Effect.fn(function* () {
  return yield* Effect.succeed(1);
});
```

`Effect.fn` is an overloaded object: called with a body alone it traces under a
generated name. A string literal or a template literal counts as a name; a
template that interpolates is accepted, because the trace shows the value.
`Effect.fnUntraced` is exempt, because a helper belongs to its caller's span.

## Why

A trace is read next to spans from the runtime and from other services, and the
name is the only handle: `Nudger.plan` sorts, filters and groups; a generated
name does not. The name also matches the method a reader would search for, so a
slow trace points at one function.

## Fix

```ts
export const plan = Effect.fn("Nudger.plan")(function* (input: Input) {
  return yield* Effect.succeed(input);
});
```

| You are writing                          | Use                           |
| ---------------------------------------- | ----------------------------- |
| A service method                         | `Effect.fn("Service.method")` |
| A helper inside a service method         | `Effect.fnUntraced`           |
| A value built once at layer construction | plain `Effect.gen`            |

## Exceptions

None. A template literal is a name, computed or not; its value is what the trace
shows.

## Upstream

`effecttsgo/effect-fn-opportunity` reports a reusable function that returns
`Effect.gen` where `Effect.fn` is due, which is the step before this one; its
rewrite leaves the span unnamed, so this rule names it. `effect-fn-iife` reports
`Effect.fn` used as an IIFE.
