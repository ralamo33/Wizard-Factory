import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import { performance } from "node:perf_hooks";

import { createHTTPServer } from "@trpc/server/adapters/standalone";
import cors from "cors";

import { appRouter } from "./appRouter.ts";
import { createContext } from "./context.ts";
import type { LogLevel, WriteLog } from "./logger.ts";

const isAuthPath = (url: string | undefined): boolean => url?.startsWith("/api/auth/") ?? false;

const statusLevel = (status: number): LogLevel => {
  if (status >= 500) {
    return "error";
  }

  return status >= 400 ? "warn" : "info";
};

const authLine = (log: WriteLog, method: string | undefined, url: string | undefined): ((status: number) => void) => {
  const startedAt = performance.now();
  const requestId = randomUUID();
  const path = new URL(url ?? "/", "http://localhost").pathname;

  return (status) => {
    log(statusLevel(status), { requestId, method, path, status, durationMs: Math.round(performance.now() - startedAt) });
  };
};

export const createApiServer = (allowedOrigins: readonly string[], log: WriteLog, authEnabled = process.env["AUTH_ENABLED"] === "true"): Server => {
  const allowCors = cors({ origin: [...allowedOrigins], credentials: true });

  return createHTTPServer({
    router: appRouter,
    createContext: createContext(log, authEnabled),
    middleware: (req, res, next) => {
      if (!authEnabled && isAuthPath(req.url)) {
        res.writeHead(404).end();

        return;
      }

      allowCors(req, res, () => {
        if (isAuthPath(req.url)) {
          const finish = authLine(log, req.method, req.url);

          res.once("finish", () => {
            finish(res.statusCode);
          });
          void import("@app/auth")
            .then(async ({ authHandler }) => authHandler(req, res))
            .catch(() => {
              res.writeHead(500).end();
            });
        } else {
          next();
        }
      });
    },
  });
};
