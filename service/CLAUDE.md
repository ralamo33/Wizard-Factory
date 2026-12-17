# service

The business logic, Domain-Driven-Design style. Everything that creates or changes domain data goes through here. Bounded-context rules are in the root `CLAUDE.md`.

## File roles in a context

A context is flat, so a file's suffix is its role:

- `<entity>Aggregate.ts` (e.g. `identity/userAggregate.ts`): exactly one class, `<Entity>Aggregate`, holding the entity's invariants, plus any types it needs to export (e.g. its error type, `InvalidUser`); no other values. Enforced by `arch/aggregate-shape`.
- `<entity>ApplicationService.ts` (e.g. `identity/userApplicationService.ts`): the use cases. Load through the store, decide through the aggregate, persist the aggregate's `state`.
- `index.ts`: the public API; re-exports each use case by name, one per statement.

## Aggregates are immutable classes

- `domain` is schemas only, so every rule beyond shape validation lives in an aggregate. Its public methods are the full list of possible mutations.
- Immutable because Drizzle has no change tracking (repositories take plain domain values), `throw` is banned so a half-applied mutation must be impossible, and everything else is readonly.
- `private constructor`, no `extends`. State lives in `readonly #state`, typed with a domain type; every field is `#private` and `readonly`, no setters, no TypeScript accessibility modifiers. Enforced by eslint `no-restricted-syntax` on `*Aggregate.ts`.
- Static factories build it: `create(input)` validates with `Result.parse(schema)` and returns `Result<Aggregate, E>`; add a rehydrating factory only when a use case loads one.
- Every public instance method is a mutation returning `Result<Self, E>` with a new instance; the `state` getter is the only read. Private `#methods` hold invariant checks. Enforced by `arch/aggregate-shape`.
- No `async`, no `@app/store`, no `Date.now()`, `new Date()`, `Date()` or `Math.random()`: time and randomness come in as arguments.
- An aggregate never leaves its context; only domain types cross `index.ts`. Classes are banned in every other service file.

## Rules

- Every export is a function. Enforced by `arch/function-exports` (off in `*Aggregate.ts`).
- Every exported use case takes `viewer: Viewer` first and returns `Result` / `ResultAsync`. Enforced by `arch/viewer-first` and `arch/result-exports` on `*ApplicationService.ts`.
- Only `*ApplicationService.ts` imports `@app/store`, and runs store work inside `transactionSealed`. Enforced by eslint `no-restricted-imports`.
- A context reaches only its own store context, via `@app/store/<context>`. Add the subpath to `store/package.json` `exports` for each new context.
- A context never imports another service context: `transactionSealed` opens a new transaction per call, so one use case calling another would not be atomic. Enforced by dependency-cruiser `service-contexts-isolated`.
- Wrap store functions in service functions; never re-export them. Enforced by eslint `no-restricted-syntax` on `service/src`.
- `@typescript-eslint/prefer-readonly-parameter-types` uses `treatMethodsAsReadonly` in `service/src`, so an aggregate can be a parameter.
- Files never import from a parent directory.
- `service/src/index.ts` only re-exports context indexes.

Import rules are enforced by dependency-cruiser.
