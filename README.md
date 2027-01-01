# Wizard-Factory

Wizard Factory generates TypeScript apps for web, iOS or both. Choose the clients you need and share one tRPC API, PostgreSQL database and deployment workflow. The starter opens to a public explanation of the project without requesting a session.

## Packages

- `domain`: Zod schemas and inferred types.
- `service`: business rules, validation and transaction orchestration.
- `store`: PostgreSQL repositories, Drizzle migrations, transactions and row-level security.
- `auth`: Better Auth server and separate `auth` schema and migrations.
- `trpc`: router and standalone HTTP server.
- `web`: React, Vite, TanStack Router and Query. Public page: `web/src/routes/-home/factorySection.tsx`.
- `mobile-presentation`: Expo screens for iPhone and iPad. Public page: `mobile-presentation/src/Factory.tsx`.
- `mobile-device`: secure session storage and API client.
- `tools`: maintenance scripts (tsconfig checks, `new-app`).

```mermaid
graph LR
  web --> trpc --> service --> store
  trpc --> auth
  web --> domain
  mobile-presentation --> mobile-device
  mobile-device -. router types .-> trpc
  mobile-presentation --> domain
  mobile-device --> domain
  trpc --> domain
  service --> domain
  store --> domain
```

Dependencies flow one way: `web → trpc → service → store`, and any package may import `domain`. Enforced by dependency-cruiser and the `arch/*` ESLint rules in `exportRules.ts`.

## Getting started

Use a current Node 22 LTS release and pnpm 10. Run commands from the repository root. Install dependencies once, then run each server in its own terminal. The public screens do not need a running database.

```sh
pnpm install
pnpm --filter @app/trpc start   # API on :3000 (API_PORT)
pnpm --filter @app/web start    # Web on :8080 (WEB_PORT), proxies /trpc to the API unless VITE_API_URL is set
```

## Database and optional authentication

For database-backed features or tests, provision a dedicated PostgreSQL database with an administrator able to create roles and schemas. Use a disposable database for tests. Copy `.env.example` to `.env` **only if absent**; if the generator already created `.env`, merge the missing keys without overwriting existing credentials.

Replace `replace_me` in `ADMIN_DATABASE_URL` and the three role URLs. Set `DATABASE_PASSWORD`, `AUTH_DATABASE_PASSWORD` and `JOBS_DATABASE_PASSWORD` to distinct values matching the passwords for `app_user`, `auth_user` and `jobs_user` in those URLs. Use the same database throughout. Generate a separate `BETTER_AUTH_SECRET` with `openssl rand -hex 32`. Optional AI settings are not needed for the starter.

Run these on the host. All five scripts read the root `.env`, **not** `.env-docker`:

```sh
pnpm --filter @app/store db:bootstrap
pnpm --filter @app/store db:migrate
pnpm --filter @app/store db:setup
pnpm --filter @app/auth db:migrate
pnpm --filter @app/auth db:setup
```

**Upgrade note:** the `private_profiles` migration permanently removes the old demonstration records from `public.users`. Export them before migration if needed. It does not delete Better Auth accounts or sessions.

After sign-in or session restoration, the protected `ensureProfile` mutation creates or returns a private `public.users` profile (`user_id`, `created_at`). Identity comes from the verified session, never client input. Better Auth manages credentials, email and sessions in the separate `auth` schema.

Only literal `true` enables authentication. Set `AUTH_ENABLED=true` on the server and enable the relevant client flag below. Restart the API and restart or rebuild each client. Without the server flag, `/api/auth/*` returns 404, session lookup is skipped and protected procedures remain inaccessible. Client flags are public build settings, never secrets.

- Web: set `VITE_AUTH_ENABLED=true` in the root `.env` (or `.env-docker` for Compose) to show account controls. With the flag off, account routes redirect home.
- iOS: set `EXPO_PUBLIC_AUTH_ENABLED=true` in `mobile-presentation/.env` to show account controls. See iPhone and iPad below.

## Run with Docker

Compose does not provision PostgreSQL. For authentication, complete the host setup above first. Copy `.env-docker.example` to `.env-docker` if absent. Use matching runtime role URLs with a database host reachable from the container (not container localhost), the same auth secret and the desired flags. Do not copy the administrator URL or standalone role passwords to the container. Rebuild after changing client settings:

```sh
docker compose --env-file .env-docker up --build
```

Open http://localhost:8080. The browser calls the API directly at `VITE_API_URL` (default http://localhost:3000); `WEB_ORIGIN` (comma-separated) must list the origin in the browser, for CORS and Better Auth's trusted origins. `BETTER_AUTH_URL` is the API's public origin and `BETTER_AUTH_SECRET` signs session cookies. The containers don't run migrations. Better Auth connects as `auth_user` (`AUTH_DATABASE_URL`), which can reach only the `auth` schema tables. Scheduled jobs connect as `jobs_user` (`JOBS_DATABASE_URL`), which bypasses row level security on the tables granted to it but cannot change the schema.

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
pnpm check      # local code quality, architecture, type and test checks
pnpm test:e2e   # Playwright end-to-end tests
```

CI separately runs Gitleaks, checks migration drift and previews infrastructure changes on applicable pull requests. End-to-end tests are separate from `pnpm check` and explicitly enable authentication. Use a migrated test database and replace the test email and password placeholders before seeding.

## iPhone and iPad

Run the public Expo app without a session or API. For optional authentication, merge `mobile-presentation/.env.example` into `mobile-presentation/.env` and enable the client flag. Set `EXPO_PUBLIC_API_URL` in `mobile-presentation/.env` to the device-reachable origin of the API (for example, `https://api.example.com`). Use the same origin for the server’s `BETTER_AUTH_URL`. Apply the store migrations before starting the updated API. Run `pnpm --filter @app/mobile-presentation start` to launch Metro.

The app offers sign-in above the public explanation. Existing sessions are restored only when authentication is enabled.

## Placeholder starter content

**Replace the Wizard Factory explanation with your product in the first PRs.** The public screen paths are listed under Packages. Authentication is independent of the page content.

## Reliability

See [Wizard SRE](sre/README.md) for project registration, deployment notifications and shared Grafana routing.
