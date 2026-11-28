import { QueryClient } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { AppRouter } from "@wizard/trpc";

export const queryClient = new QueryClient();

const apiUrl: unknown = import.meta.env["VITE_API_URL"];

export const trpc = createTRPCOptionsProxy<AppRouter>({
  client: createTRPCClient<AppRouter>({
    links: [
      httpBatchLink({
        url: typeof apiUrl === "string" && apiUrl !== "" ? apiUrl : "/trpc",
        fetch: async (url, { signal, ...options } = {}) =>
          fetch(url, { ...options, ...(signal === undefined ? {} : { signal }), credentials: "include" }),
      }),
    ],
  }),
  queryClient,
});
