# Tools outside the usual four

`Effect`, `Context.Service`, `Layer` and `Result` cover the base case. Most of the
library beyond them replaces a primitive a repository would otherwise hand-roll.
Reach for the module before writing the primitive.

| You are about to write                       | Reach for                       | What the module adds                                                 |
| -------------------------------------------- | ------------------------------- | -------------------------------------------------------------------- |
| a work queue or a worker loop between fibers | `Queue`                         | `Queue.take` as an effect, bounded and unbounded capacity, shutdown  |
| an event emitter                             | `PubSub`                        | `PubSub.publish`, every subscriber receives the value, with capacity |
| a variable shared across fibers              | `Ref`                           | atomic read-modify-write, no lock                                    |
| a handle for a running effect                | `Fiber`                         | `Fiber.join`, `Fiber.interrupt`, and the typed error channel         |
| an async generator pipeline                  | `Stream`                        | incremental pulls, backpressure, `Stream.runForEach`                 |
| a `Map` with expiry or a size limit          | `Cache`                         | `Cache.make` with capacity and time-to-live as policy                |
| `process.env` reads                          | `Config`                        | a typed recipe read from a `ConfigProvider`, with a typed failure    |
| a mutex around a section                     | `Semaphore`                     | `Semaphore.withPermits`                                              |
| a one-shot promise between fibers            | `Deferred`                      | `Deferred.succeed`, `Deferred.await`, interruption                   |
| an adjacency map and a hand-written walk     | `Graph`                         | `Graph.directed`, nodes, edges, traversals                           |
| a retry loop with `setTimeout`               | `Schedule`                      | `Schedule.spaced` and composition; a test advances `TestClock`       |
| a counter or histogram kept in a log line    | `Metric`                        | `Metric.counter`, `Metric.gauge`, `Metric.histogram`                 |
| `Date.now()` and millisecond arithmetic      | `Clock`, `Duration`, `DateTime` | the clock as a service, so a test controls time                      |

## How to choose

- State shared across fibers belongs in `Ref`, `Queue`, `PubSub`, `Deferred` or a
  `Cache`, not in a `let` captured by closures.
- A loop over effects is `Effect.forEach` with a concurrency option; a policy over
  time is a `Schedule`; a stream of values is a `Stream`.
- The `effectNative` preset names the globals these modules replace:
  `global-timers`, `process-env`, `global-date`, `global-random`, `global-json`,
  `global-fetch`, `new-promise`, `node-builtin-import`.

## Where this is enforced

No local rule requires a module from this page. The `effectNative` rules report
the global form, and the guide's data-module section covers `Array`, `String`,
`Record`, `Number` and `Order`. This page is the discovery step between the two:
it answers "does Effect already have this" before a primitive is written.
