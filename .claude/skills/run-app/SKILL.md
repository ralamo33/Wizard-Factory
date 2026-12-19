---
name: run-app
description: Start this project locally (Postgres, the tRPC API, the web app, the iOS app, or the Docker stack) and confirm it works. Use when asked to run, start, launch, open or screenshot the app, to see a change in the browser or simulator, or to set up a local database.
---

# Run the app

Requires Node 22 and pnpm 10. Run `pnpm install` from the repo root first.

## Environment

Every package reads one root `.env`: the scripts pass `--env-file=../.env`, and Vite reads it with only `VITE_` variables exposed to the browser. It holds secrets, so do not read or print it. If it is missing or a variable is unset, tell the user which variables to add rather than writing secrets yourself.

| Variable                                      | Purpose                                                                             |
| --------------------------------------------- | ----------------------------------------------------------------------------------- |
| `ADMIN_DATABASE_URL`                          | Postgres superuser, for the `db:bootstrap` and `db:setup` scripts and the tests     |
| `DATABASE_URL`, `DATABASE_PASSWORD`           | The API's connection as `app_user`; the password must match the one in the URL      |
| `AUTH_DATABASE_URL`, `AUTH_DATABASE_PASSWORD` | Better Auth's connection as `auth_user`; same rule                                  |
| `BETTER_AUTH_SECRET`                          | Signs session cookies (`openssl rand -base64 32`)                                   |
| `BETTER_AUTH_URL`                             | The API's public origin, `http://localhost:3000` locally                            |
| `WEB_ORIGIN`                                  | Browser origins allowed for CORS and auth, comma-separated: `http://localhost:8080` |
| `API_PORT`, `WEB_PORT`                        | Default 3000 and 8080                                                               |
| `VITE_API_URL`                                | Where the browser calls the API; leave unset to use Vite's proxy                    |
| `E2E_USER_EMAIL`, `E2E_USER_PASSWORD`         | The user that `db:seed` creates                                                     |

Sign-in fails from the browser unless `WEB_ORIGIN` lists the exact origin in the address bar.

## Database

Plain Postgres 17. Prepare a database in this order, the same order CI uses. Every step is safe to re-run:

```sh
pnpm --filter @app/store db:bootstrap
pnpm --filter @app/store db:migrate
pnpm --filter @app/store db:setup
pnpm --filter @app/auth db:migrate
pnpm --filter @app/auth db:setup
pnpm --filter @app/auth db:seed
```

Never drop, reset, truncate or delete rows in an existing database to get past an error. Report what failed and let the user choose.

If the user has no database, ask before starting a disposable one with `docker run -d --name pg-dev -e POSTGRES_PASSWORD=postgres -p 55322:5432 postgres:17`. The `env` block of the `e2e` job in `.github/workflows/ci.yml` has matching connection URLs.

## API

```sh
pnpm --filter @app/trpc start
```

Run it in the background. It serves tRPC and `/api/auth/*` on `API_PORT` (3000) and does not watch files, so restart it after server changes. Once the port accepts connections it is up; any HTTP response from `curl -i http://localhost:3000/listUsers`, even a 401, confirms that.

## Web

```sh
pnpm --filter @app/web start
```

Vite with hot reload on `WEB_PORT` (8080). It proxies `/trpc` and `/api/auth` to the API, so start the API first. The port is strict: if 8080 is taken, set `WEB_PORT` to another port and add that origin to `WEB_ORIGIN`, rather than stopping the process that holds it. Open http://localhost:8080 and sign in as the seeded e2e user, or sign up.

For a production build, run `pnpm --filter @app/web build` then `pnpm --filter @app/web preview`.

To check a change in a real browser, run one Playwright spec: `pnpm --filter @app/web exec playwright test e2e/auth.spec.ts`. Playwright starts its own API on 3100 and web on 8180, and reuses servers already running on those ports.

## Docker

Copy `.env-docker.example` to `.env-docker` and fill it in, then run `pnpm docker:up`. The API runs on 3000 and web on 8080. The containers do not run migrations, so prepare the database first with the steps above. `pnpm docker:down` stops the stack.

## iOS

This needs macOS with Xcode and cannot run on Linux or WSL; if that is where you are, say so instead of trying.

1. Set `EXPO_PUBLIC_API_URL` in `mobile-presentation/.env` to an API origin the device can reach (`http://localhost:3000` for the simulator), and set the server's `BETTER_AUTH_URL` to the same origin.
2. Start the API.
3. The app uses `expo-dev-client`, so build and install it once with `pnpm --filter @app/mobile-presentation exec expo run:ios`.
4. After that, `pnpm --filter @app/mobile-presentation start` runs Metro for the installed build.

The Maestro end-to-end journey is in the README under "Mobile end-to-end test".

## Stopping

Stop only the servers you started, by their task or process id.
