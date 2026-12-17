# store

- Request code reaches the DB only through `transactionSealed(viewer, fn)`. `Tx` stays opaque, and there is never a second way to build one.
- Repositories are `<table>(tx)` factory functions in their context.
- `asSystem` is for work with no user only. It runs as `jobs_user` (`BYPASSRLS`, no DDL), and only `service/src/<context>/*SystemService.ts` may import it (`@app/store/system`).
- A table a job needs is granted to `jobs_user` in its migration; a table without that grant is invisible to jobs.
- No runtime code connects as admin. `ADMIN_DATABASE_URL` is used only by bootstrap, migrations, `setupDb.ts` and the test runner.
- `pnpm test` runs on a throwaway database (`src/shared/testRun.ts`) as the real logins, with no rollback, so tests use their own random ids.
- Every table enables RLS. Owned tables use the standard `user_id` column + policies. Guard tests fail otherwise.
- Migrations come only from drizzle-kit `generate`. Never edit the SQL by hand.
- The database is plain Postgres. `src/shared/bootstrapDb.ts` creates the `authenticated` and `jobs_user` roles, the `auth` schema and `auth.jwt()` that RLS relies on, and runs before `drizzle-kit migrate` in both `store` and `auth`.
- `store` manages only the `public` schema (`schemaFilter`). The Better Auth tables in the `auth` schema belong to the `auth` package and its migrations.
- `user_id` holds the Better Auth user id, which `transactionSealed` puts in `request.jwt.claims.sub`.
