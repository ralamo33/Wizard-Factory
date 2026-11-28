import { QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { isSignedInQuery } from "./api/auth.ts";
import { queryClient } from "./api/trpc.ts";
import { ThemeProvider } from "./contextsGlobal/themeContext.tsx";
import { routeTree } from "./routeTree.gen.ts";

const auth = { isSignedIn: async (): Promise<boolean> => queryClient.query(isSignedInQuery) };

const router = createRouter({ routeTree, context: { queryClient, auth } });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const rootElement = document.querySelector("#root");

if (rootElement !== null) {
  createRoot(rootElement).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <MotionConfig reducedMotion="user">
            <RouterProvider router={router} />
          </MotionConfig>
        </ThemeProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}
