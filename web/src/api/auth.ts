import { createAuthClient } from "better-auth/react";

const apiUrl: unknown = import.meta.env["VITE_API_URL"];

export const authClient = createAuthClient({
  baseURL: typeof apiUrl === "string" && apiUrl !== "" ? apiUrl : globalThis.location.origin,
  fetchOptions: { credentials: "include" },
});

export const isSignedInQuery = {
  queryKey: ["auth", "isSignedIn"],
  queryFn: async (): Promise<boolean> => authClient.getSession().then(({ data }) => data !== null),
  staleTime: 30_000,
} as const;
