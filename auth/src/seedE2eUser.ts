import { auth, authDbClient, nameFromEmail } from "./auth.ts";

const email = (process.env["E2E_USER_EMAIL"] ?? "").toLowerCase();
const password = process.env["E2E_USER_PASSWORD"] ?? "";

const report = (message: string): void => {
  process.stderr.write(`${message}\n`);
};

const seed = async (): Promise<void> => {
  const { internalAdapter } = await auth.$context;
  const existing = await internalAdapter.findUserByEmail(email);

  if (existing === null) {
    await auth.api.signUpEmail({ body: { email, password, name: nameFromEmail(email) } });
    report(`e2e user ${email} created.`);
  } else {
    report(`e2e user ${email} already exists.`);
  }
};

if (email === "" || password === "") {
  report("Set E2E_USER_EMAIL and E2E_USER_PASSWORD first.");
  process.exitCode = 1;
} else {
  await seed();
}

await authDbClient.end();
