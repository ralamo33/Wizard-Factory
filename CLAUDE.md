# Wizard-Factory

This is a monorepo with strict linting and module boundaries.

The public Wizard Factory explainer is starter content. The Knights Radiant theme, Orders, and Squires workflow are an opt-in auth demo. Use the new app's requirements when replacing them. See [Placeholder starter content](README.md#placeholder-starter-content) for the relevant source paths.

## Where code goes

- **`domain`** holds the rules as zod schemas, with types derived from them via `z.infer`. No functions, no `Result`, no hand-written interfaces. Enforced by `arch/schema-exports`.
- **`service`** holds the functions that act on domain data and all buisness logic.
- **`store`** accesses Postgres through Drizzle, only called by `service` directly. Drizzle and postgres live only here and in `auth`.
- **`auth`** is the Better Auth server: its tables in the `auth` Postgres schema, their migrations, and a narrow API (`authHandler`, `viewerFromHeaders`). It never imports `store`.
- **`trpc`** is the API: `appRouter` wires procedures to `service` functions. this way presentation layer can communicate with the service without importing service directly
- **`web`** consumes `trpc`, a presentation layer

- Everything that creates or changes domain data goes through `service`.
  Example: `domain/src/identity/user.ts` (`userSchema`, `User`) → `service/src/identity/userAggregate.ts` (`UserAggregate.create`) → `service/src/identity/userApplicationService.ts` (`saveUser`) → `store/src/identity/userRepository.ts` (`users(tx).save`).

Each package with its own rules has a `CLAUDE.md`: `domain`, `store`, `service`, `trpc`, `web`. The `arch/*` rules live in `exportRules.ts`.

Every `CLAUDE.md` has a sibling `AGENTS.md` that is a relative symlink to it (`ln -s CLAUDE.md AGENTS.md`), so non-Claude agents read the same rules. Edit only `CLAUDE.md`; when adding a new one, add its `AGENTS.md` symlink in the same change.

## Module boundaries

`web → trpc → service → store` and `trpc → auth`; every package may import `domain`. `web` may only `import type` from `auth`.

## Auth

- Authentication is off by default (see README for server and client flags). When enabled, authentication is Better Auth with email and password, in a session cookie set by the API host. `better-auth` (server) is imported only in `auth`; `better-auth/react` and `better-auth/client` only in `web`. Enforced by dependency-cruiser.
- `trpc/src/apiServer.ts` routes `/api/auth/*` to `authHandler` before tRPC; `trpc/src/context.ts` turns the cookie into `ctx.viewer` with `viewerFromHeaders`.
- `drizzle-orm` and `postgres` are imported only in `store` and `auth`. Enforced by dependency-cruiser.
- `auth` owns the `auth` schema (`user`, `session`, `account`, `verification`, no RLS) with its own drizzle-kit config and migrations; `store` owns `public`. Better Auth connects as `auth_user`, which the `auth` migrations grant rights on the `auth` tables only. App tables never reference `auth.user` with a foreign key.
- API-level authorization lives in `trpc` procedure types. Row-level authorization lives in RLS policies in `store`. `service` never re-checks ownership by hand, and never filters by userId to fake RLS.
- Ownership standard: an owned table has `user_id text not null`, holding the Better Auth user id, with policies on `auth.jwt()->>'sub'`.
- The caller's identity only ever comes from the verified session (`ctx.viewer`), never from request input.

## Bounded contexts

`domain`, `store` and `service` are sliced by bounded context, with the same folder name in each `src` (today: `identity`). This is how the project grows: a new business capability gets a new context folder in each of those packages, never a new layer. `web` has its own layout; see `web/CLAUDE.md`.
Name contexts after business capabilities (`identity`, `billing`, `catalog`), not technical terms.
`shared/` (in `domain`, `store` and `service`) is the one place allowed to hold cross-context code. Files inside are named for their role (`listQuery.ts`); everything business-specific stays in its context.

## LLM calls

- Every LLM call goes through `service/src/shared/llmGateway.ts`, to the shared Cloudflare AI Gateway (`ralamo-apps`): `complete` for text, `decide` for typed decisions (OpenAI's Decisions API), `generateImage` for images.
- Code names a route (`light`, `medium`, `heavy`) or image option (`light`, `heavy`), never a model or provider. Which model serves each, the fallbacks and the spend cap live in the `wizard-ai-gateway` repo, whose Worker (`AI_WORKER_URL`) serves `decide` and images.
- Provider keys live only in Cloudflare. The API holds just `CLOUDFLARE_AI_GATEWAY_TOKEN`, sent as `cf-aig-authorization`; never send an `Authorization` header, which would replace the stored provider key.

## Deployment

- Every Railway `service(...)` in `.railway/railway.ts` gets a public URL: a custom domain on the app's parent domain, like `web` and `api`. Add it with `railway domain <host> --service <name> --port <port>`, then create the DNS records Railway returns in Cloudflare with `CLOUDFLARE_API_TOKEN` from `.env`.

- Logs go to stdout and, over OTLP, to the Grafana Cloud stack every app shares, labelled by `APP_NAME` (`service_namespace`). Alert rules and uptime checks are code in `.grafana/grafana.ts`, applied by CI on `main`; the email contact point and routing tree are account-wide and set once with `pnpm grafana:shared`.

## Checks

- When a task is done, commit, push, and open a PR if the branch has none, then poll CI on the PR and fix what fails. GitHub is where changes get reviewed, so this is standing approval to push in this repo.
- The full suite (`pnpm check`, `pnpm test:e2e`, gitleaks) runs only in CI. Locally, run only the targeted test or typecheck you need to know the change works.
- Push only finished work: do everything locally first, including TDD's failing-test step and the local checks, then push once and only then wait on CI. Push again only to fix a CI failure; never push red-test or work-in-progress commits to see what CI says.

## Unused code

- When knip (or anything else) flags an export or code as unused, delete it by default. Add a knip ignore only when the user explicitly asks to keep it.

## List APIs

- Sort, filter and page on the server; the store applies them (`store/src/shared/listQuery.ts`).
- Every list API is paginated by default: `pageLimit` 100, optionally up to 1000.
- Responses return `{ items, hasNextPage }`, never a total.
