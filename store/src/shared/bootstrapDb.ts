import postgres from "postgres";

const bootstrap = `
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN NOINHERIT NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'jobs_user') THEN
    CREATE ROLE jobs_user WITH LOGIN NOINHERIT BYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END
$$;

CREATE SCHEMA IF NOT EXISTS auth;

CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE
  AS $fn$ SELECT coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $fn$;

GRANT USAGE ON SCHEMA auth TO authenticated, jobs_user;
`;

const admin = postgres(process.env["ADMIN_DATABASE_URL"] ?? "", { prepare: false, max: 1, onnotice: () => undefined });

await admin.unsafe(bootstrap);
await admin.end();
process.stderr.write("authenticated and jobs_user roles and auth.jwt() are in place.\n");
