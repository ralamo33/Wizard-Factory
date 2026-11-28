import type { Server } from "node:http";

import { createHTTPServer } from "@trpc/server/adapters/standalone";
import { authHandler } from "@wizard/auth";
import cors from "cors";

import { appRouter } from "./appRouter.ts";
import { createContext } from "./context.ts";

const isAuthPath = (url: string | undefined): boolean => url?.startsWith("/api/auth/") ?? false;

export const createApiServer = (allowedOrigins: readonly string[]): Server => {
  const allowCors = cors({ origin: [...allowedOrigins], credentials: true });

  return createHTTPServer({
    router: appRouter,
    createContext,
    middleware: (req, res, next) => {
      allowCors(req, res, () => {
        if (isAuthPath(req.url)) {
          void authHandler(req, res);
        } else {
          next();
        }
      });
    },
  });
};
