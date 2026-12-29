# Wizard-Factory

A pnpm monorepo: a React app talking to a tRPC API, with layer boundaries enforced by lint rules.

## Placeholder starter content

The Knights Radiant theme, Orders, and Squires workflow are placeholder examples inherited by every new app. They demonstrate the landing page, signed-in forms, and server-side filtering and pagination. Replace them with your app's own branding and features before launch.

The sample Squires API is in `trpc/src/appRouter.ts`, with its implementation in the `identity` folders in `domain`, `service`, and `store`.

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

Open http://localhost:8080. The browser calls the API directly at `VITE_API_URL` (default http://localhost:3000); `WEB_ORIGIN` (comma-separated) must list the origin in the browser, for CORS and Better Auth's trusted origins. `BETTER_AUTH_URL` is the API's public origin and `BETTER_AUTH_SECRET` signs session cookies. The containers don't run migrations; apply them against Postgres separately (`db:bootstrap`, then `db:migrate`, then `db:setup` in `store`, then `db:migrate` and `db:setup` in `auth`). Better Auth connects as `auth_user` (`AUTH_DATABASE_URL`), which can reach only the `auth` schema tables. Scheduled jobs connect as `jobs_user` (`JOBS_DATABASE_URL`, password `JOBS_DATABASE_PASSWORD`), which bypasses row level security on the tables granted to it but cannot change the schema.

For e2e, `pnpm --filter @app/auth db:seed` creates the test user from `E2E_USER_EMAIL` and `E2E_USER_PASSWORD`; it is safe to re-run.

## Create a new app

```sh
pnpm new-app            # add --dry-run to stop before creating the GitHub repo and Railway project
pnpm new-app --resume --name <name>   # finish a run that stopped after the Railway project was created
```

It asks for the app name and platform, and for mobile apps the ID of an Expo project whose slug is the app name (`--expo-project-id`). The parent domain is the Cloudflare token's only zone (it asks when there are several), the hosts are `<name>.<parent>` and `<name>api.<parent>`, and the repo is private under your GitHub login; override any of these with `--domain`, `--web`, `--api`, `--owner` and `--visibility`. It copies the committed tree to `~/Workspace/<name>`, renames it, runs install, lint and typecheck, then creates the GitHub repo and the Railway project with its secrets, asks for a Railway project token and stores it as `RAILWAY_TOKEN` in the repo's `prod` GitHub environment, copies `EXPO_TOKEN` from the factory's `.env` there for mobile apps, then adds the custom domains and creates their DNS records in Cloudflare. Last, for mobile apps, it runs the first TestFlight build with you signed in to Apple, so EAS creates the credentials and the App Store Connect app, then asks for that app's ID (`--asc-app-id`) and pushes it; after that every green `main` goes to TestFlight.

It requires `CLOUDFLARE_API_TOKEN`, a Cloudflare API token with Zone → DNS → Edit on the parent domain's zone; add `export CLOUDFLARE_API_TOKEN=...` to `~/.bashrc`.

## Checks

```sh
pnpm check      # everything CI runs: tsconfig, types, format, lint, sherif, knip, depcruise, tests
pnpm test:e2e   # Playwright end-to-end tests
```

There are no git hooks: CI runs these checks and gitleaks on every push to a pull request.

## iPhone and iPad

The Expo app supports email sign-up and sign-in, the online squire roll, and offline oath submission. Set `EXPO_PUBLIC_API_URL` in `mobile-presentation/.env` to the device-reachable origin of the API (for example, `https://api.example.com`). Use the same origin for the server’s `BETTER_AUTH_URL`. Apply the store migrations before starting the updated API. Run `pnpm --filter @app/mobile-presentation start` to launch Metro.

A submitted oath is saved in SQLite before the app confirms it is queued. Delivery runs on submit, reconnect, foreground, and periodic retry while the app is active. Signing out retains pending oaths for the original account. Each delivery uses that account’s session and the original submission ID.

### Mobile end-to-end test

The Maestro journey runs on macOS with Xcode, the Maestro CLI, and a booted iOS simulator. Use a disposable simulator and a migrated test database. The journey resets the app's local data and creates two accounts and an oath on each run.

1. Install the CLI with `brew install mobile-dev-inc/tap/maestro`. Run `pnpm install` from the repository root.
2. Create a root `.env.e2e` with `DATABASE_URL`, `AUTH_DATABASE_URL`, and `BETTER_AUTH_SECRET` for your test database. The runner starts the real API on port 39571 and stops it during the offline steps.
3. Find the booted simulator with `xcrun simctl list devices booted` and set `SIMULATOR_UDID` to its identifier. From the repository root, run the commands below. Repeat with an iPad simulator to exercise the tablet layout.

```sh
EXPO_PUBLIC_API_URL=http://localhost:39571 pnpm --filter @app/mobile-presentation exec expo run:ios --configuration Release --device "$SIMULATOR_UDID"
pnpm --filter @app/mobile-presentation test:e2e
```

## Reliability

See [Wizard SRE](sre/README.md) for project registration, deployment notifications and shared Grafana routing.
