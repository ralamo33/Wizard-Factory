# Wizard-Factory

A pnpm monorepo: a React app talking to a tRPC API, with layer boundaries enforced by lint rules.

## Packages

| Package   | Role                                                        |
| --------- | ----------------------------------------------------------- |
| `domain`  | Zod schemas and their inferred types                        |
| `service` | Functions that validate and act on domain data              |
| `store`   | In-memory state behind functions                            |
| `auth`    | Better Auth server, its `auth` schema tables and migrations |
| `trpc`    | API router (`appRouter`) and standalone HTTP server         |
| `web`     | Vite + React 19 + TanStack Router/Query + Tailwind frontend |
| `tools`   | Repo maintenance scripts (tsconfig checks, `new-app`)       |

```mermaid
graph LR
  web --> trpc --> service --> store
  trpc --> auth
  web --> domain
  auth --> domain
  service --> domain
  store --> domain
```

Dependencies flow one way: `web → trpc → service → store`, and any package may import `domain`. Enforced by dependency-cruiser and the `arch/*` ESLint rules in `exportRules.ts`.

## Getting started

Requires Node 22 and pnpm 10.

```sh
pnpm install
pnpm --filter @app/trpc start   # API on :3000 (API_PORT)
pnpm --filter @app/web start    # Web on :8080 (WEB_PORT), proxies /trpc to the API unless VITE_API_URL is set
```

## Run with Docker

Copy `.env-docker.example` to `.env-docker` and fill in the values, then:

```sh
docker compose --env-file .env-docker up --build
```

Open http://localhost:8080. The browser calls the API directly at `VITE_API_URL` (default http://localhost:3000); `WEB_ORIGIN` (comma-separated) must list the origin in the browser, for CORS and Better Auth's trusted origins. `BETTER_AUTH_URL` is the API's public origin and `BETTER_AUTH_SECRET` signs session cookies. The containers don't run migrations; apply them against Postgres separately (`db:bootstrap`, then `db:migrate`, then `db:setup` in `store`, then `db:migrate` and `db:setup` in `auth`). Better Auth connects as `auth_user` (`AUTH_DATABASE_URL`), which can reach only the `auth` schema tables.

For e2e, `pnpm --filter @app/auth db:seed` creates the test user from `E2E_USER_EMAIL` and `E2E_USER_PASSWORD`; it is safe to re-run.

## Create a new app

```sh
pnpm new-app            # add --dry-run to stop before creating the GitHub repo and Railway project
```

It asks for the app name, parent domain, web and API subdomains, GitHub owner and repo visibility, copies the committed tree to `~/Workspace/<name>`, renames it, runs install, lint and typecheck, then creates the GitHub repo and the Railway project with its secrets and custom domains, and creates the domains' DNS records in Cloudflare.

It requires `CLOUDFLARE_API_TOKEN`, a Cloudflare API token with Zone → DNS → Edit on the parent domain's zone; add `export CLOUDFLARE_API_TOKEN=...` to `~/.bashrc`.

## Checks

```sh
pnpm check      # everything CI runs: tsconfig, types, format, lint, sherif, knip, depcruise, tests
pnpm test:e2e   # Playwright end-to-end tests
```

Husky with lint-staged runs ESLint and Prettier on staged files at commit time.
