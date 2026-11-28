import postgres from "postgres";

const bootstrap = `
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN NOINHERIT NOBYPASSRLS;
  END IF;
END
$$;

CREATE SCHEMA IF NOT EXISTS auth;

-- Leaves an existing auth.jwt() alone, e.g. Supabase's, which postgres does not own.
DO $$
BEGIN
  IF to_regprocedure('auth.jwt()') IS NULL THEN
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE
      AS $fn$ SELECT coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $fn$;
    GRANT USAGE ON SCHEMA auth TO authenticated;
  END IF;
END
$$;
`;

const admin = postgres(process.env["ADMIN_DATABASE_URL"] ?? "", { prepare: false, max: 1, onnotice: () => undefined });

await admin.unsafe(bootstrap);
await admin.end();
process.stderr.write("authenticated role and auth.jwt() are in place.\n");
