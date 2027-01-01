import type { Credentials } from "@app/domain";
import type { AppRouter } from "@app/trpc";
import { createTRPCClient, httpLink, type TRPCClient, TRPCClientError } from "@trpc/client";
import * as SecureStore from "expo-secure-store";

declare const process: { env: Partial<Record<"EXPO_PUBLIC_API_URL", string>> };

const origin = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/u, "") ?? "";
const sessionKey = "wizard-factory.session";

export type Session = Readonly<{ owner: string; token: string; email?: string }>;

export async function restoreSession(): Promise<Session | undefined> {
  if (origin === "") {
    return undefined;
  }

  const saved = await SecureStore.getItemAsync(sessionKey);

  const data: unknown = saved === null ? undefined : JSON.parse(saved);

  return typeof data === "object" &&
    data !== null &&
    "owner" in data &&
    typeof data.owner === "string" &&
    "token" in data &&
    typeof data.token === "string"
    ? { owner: data.owner, token: data.token, ...("email" in data && typeof data.email === "string" ? { email: data.email } : {}) }
    : undefined;
}

export async function authenticate(mode: "sign-in" | "sign-up", credentials: Credentials): Promise<Session> {
  if (!/^https?:\/\//u.test(origin)) {
    return Promise.reject(new Error("Set EXPO_PUBLIC_API_URL to the API address."));
  }

  const response = await fetch(origin + "/api/auth/" + mode + "/email", {
    method: "POST",
    credentials: "omit",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify(credentials),
  });
  const data: unknown = await response.json();
  const token = response.headers.get("set-auth-token");

  if (
    !response.ok ||
    token === null ||
    typeof data !== "object" ||
    data === null ||
    !("user" in data) ||
    typeof data.user !== "object" ||
    data.user === null ||
    !("id" in data.user) ||
    typeof data.user.id !== "string"
  ) {
    const message =
      typeof data === "object" && data !== null && "message" in data && typeof data.message === "string"
        ? data.message
        : "Could not start a session.";

    return Promise.reject(new Error(message));
  }

  const session = { owner: data.user.id, token, email: credentials.email };

  await SecureStore.setItemAsync(sessionKey, JSON.stringify(session), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });

  return session;
}

export async function forgetSession(session: Session): Promise<void> {
  await SecureStore.deleteItemAsync(sessionKey);
  void fetch(origin + "/api/auth/sign-out", {
    method: "POST",
    credentials: "omit",
    headers: { Origin: origin, Authorization: "Bearer " + session.token, "Content-Type": "application/json" },
    body: "{}",
  }).catch(() => undefined);
}

export async function ensureProfile(session: Session): Promise<"ready" | "expired" | "unavailable"> {
  return clientFor(session)
    .ensureProfile.mutate()
    .then(() => "ready" as const)
    .catch((error: unknown) =>
      error instanceof TRPCClientError && typeof error.data === "object" && error.data !== null && Reflect.get(error.data, "code") === "UNAUTHORIZED"
        ? ("expired" as const)
        : ("unavailable" as const),
    );
}

function clientFor(session: Session): TRPCClient<AppRouter> {
  return createTRPCClient<AppRouter>({
    links: [
      httpLink({
        url: origin,
        headers: { Authorization: "Bearer " + session.token },
        fetch: async (url, { signal, ...options } = {}) =>
          fetch(url, { ...options, ...(signal !== undefined && signal !== null ? { signal } : {}), credentials: "omit" }),
      }),
    ],
  });
}
