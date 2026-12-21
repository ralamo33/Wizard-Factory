export type Outcome<T> = Readonly<{ isOk: true; value: T }> | Readonly<{ isOk: false; error: string }>;

export type Api = (method: string, path: string, body?: unknown) => Promise<Outcome<unknown>>;

export const report = (message: string): void => {
  process.stdout.write(`${message}\n`);
};

export const requiredEnv = (names: readonly string[]): Outcome<readonly string[]> => {
  const values = names.map((name) => process.env[name] ?? "");
  const missing = names.filter((_, index) => values[index] === "");

  return missing.length === 0 ? { isOk: true, value: values } : { isOk: false, error: `Missing ${missing.join(", ")} in the environment.` };
};

export const apiFor =
  (baseUrl: string, token: string): Api =>
  async (method, path, body) =>
    fetch(`${baseUrl.replace(/\/+$/, "")}${path}`, {
      method,
      redirect: "error",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "X-Disable-Provenance": "true" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }).then(
      async (res) =>
        res.ok
          ? { isOk: true, value: await res.json().catch(() => undefined) }
          : { isOk: false, error: `${method} ${path} failed with ${String(res.status)}: ${await res.text()}` },
      (error: unknown) => ({ isOk: false, error: `${method} ${path} failed: ${String(error)}` }),
    );

export const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

export const fieldOf = (value: unknown, key: string): unknown => {
  const found: unknown = typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;

  return found;
};
