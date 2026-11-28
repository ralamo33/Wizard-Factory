import postgres from "postgres";

const password = process.env["AUTH_DATABASE_PASSWORD"] ?? "";
const authUrl = process.env["AUTH_DATABASE_URL"] ?? "";

const passwordInUrl = (url: string): string => (URL.canParse(url) ? decodeURIComponent(new URL(url).password) : "");

const report = (message: string): void => {
  process.stderr.write(`${message}\n`);
};

const setAuthUserPassword = async (): Promise<void> => {
  const admin = postgres(process.env["ADMIN_DATABASE_URL"] ?? "", { prepare: false, max: 1 });
  const [row] = await admin<{ statement: string }[]>`select format('alter role auth_user with password %L', ${password}::text) as statement`;

  await admin.unsafe(row?.statement ?? "select 1");
  await admin.end();
  report("auth_user password set from AUTH_DATABASE_PASSWORD.");
};

if (password === "") {
  report("Set AUTH_DATABASE_PASSWORD first.");
  process.exitCode = 1;
} else if (passwordInUrl(authUrl) === password) {
  await setAuthUserPassword();
} else {
  report("The password in AUTH_DATABASE_URL does not match AUTH_DATABASE_PASSWORD; auth_user was left unchanged.");
  process.exitCode = 1;
}
