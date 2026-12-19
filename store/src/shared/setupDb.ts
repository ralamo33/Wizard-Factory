import postgres from "postgres";

type Login = Readonly<{ role: string; passwordKey: string; urlKey: string }>;

const logins: readonly Login[] = [
  { role: "app_user", passwordKey: "DATABASE_PASSWORD", urlKey: "DATABASE_URL" },
  { role: "jobs_user", passwordKey: "JOBS_DATABASE_PASSWORD", urlKey: "JOBS_DATABASE_URL" },
];

const envOf = (key: string): string => process.env[key] ?? "";

const passwordInUrl = (url: string): string => (URL.canParse(url) ? decodeURIComponent(new URL(url).password) : "");

const report = (message: string): void => {
  process.stderr.write(`${message}\n`);
};

const problemWith = ({ role, passwordKey, urlKey }: Login): readonly string[] => {
  if (envOf(passwordKey) === "") {
    return [`Set ${passwordKey} in .env first.`];
  }

  return passwordInUrl(envOf(urlKey)) === envOf(passwordKey)
    ? []
    : [`The password in ${urlKey} does not match ${passwordKey}; ${role} was left unchanged.`];
};

const setPassword = async (admin: postgres.Sql, { role, passwordKey }: Login): Promise<void> => {
  const [row] = await admin<
    { statement: string }[]
  >`select format('alter role %I with password %L', ${role}::text, ${envOf(passwordKey)}::text) as statement`;

  await admin.unsafe(row?.statement ?? "select 1");
  report(`${role} password set from ${passwordKey}.`);
};

const problems = logins.flatMap(problemWith);

if (problems.length > 0) {
  problems.forEach(report);
  process.exitCode = 1;
} else {
  const admin = postgres(envOf("ADMIN_DATABASE_URL"), { prepare: false, max: 1 });

  await Promise.all(logins.map(async (login) => setPassword(admin, login)));
  await admin.end();
}
