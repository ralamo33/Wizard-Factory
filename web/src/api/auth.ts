import { createAuthClient } from "better-auth/react";

const apiUrl: unknown = import.meta.env["VITE_API_URL"];

export const authClient = createAuthClient({
  baseURL: typeof apiUrl === "string" && apiUrl !== "" ? apiUrl : globalThis.location.origin,
  fetchOptions: { credentials: "include" },
});
