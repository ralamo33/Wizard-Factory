import type { Server } from "node:http";

import { createHTTPServer } from "@trpc/server/adapters/standalone";
import cors from "cors";

import { appRouter } from "./appRouter.ts";
import { createContext } from "./context.ts";

export const createApiServer = (allowedOrigins: readonly string[]): Server =>
  createHTTPServer({
    router: appRouter,
    createContext,
    middleware: cors({ origin: [...allowedOrigins] }),
  });
