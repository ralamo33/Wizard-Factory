import { performance } from "node:perf_hooks";

import type { Permission } from "@app/domain";
import { initTRPC, TRPCError } from "@trpc/server";
import { getHTTPStatusCodeFromError } from "@trpc/server/http";

import type { Context } from "./context.ts";
import type { LogLevel } from "./logger.ts";

const t = initTRPC.context<Context>().create();

const failureLevel = (status: number): LogLevel => (status >= 500 ? "error" : "warn");

const canonicalLine = t.middleware(async ({ ctx, path, type, next }) => {
  const startedAt = performance.now();
  const result = await next();
  const request = {
    requestId: ctx.requestId,
    procedure: path,
    type,
    userId: ctx.viewer?.userId,
    durationMs: Math.round(performance.now() - startedAt),
  };

  if (result.ok) {
    ctx.log(path === "health" ? "debug" : "info", { ...request, outcome: "ok" });
  } else {
    ctx.log(failureLevel(getHTTPStatusCodeFromError(result.error)), {
      ...request,
      outcome: "error",
      code: result.error.code,
      err: result.error.cause ?? result.error,
    });
  }

  return result;
});

export const router = t.router;
export const publicProcedure = t.procedure.use(canonicalLine);

export const protectedProcedure = publicProcedure.use(async ({ ctx, next }) =>
  ctx.viewer === undefined ? Promise.reject(new TRPCError({ code: "UNAUTHORIZED" })) : next({ ctx: { viewer: ctx.viewer } }),
);

/** @public */
export const permissionProcedure = (permission: Permission): typeof protectedProcedure =>
  protectedProcedure.use(async ({ ctx, next }) =>
    ctx.viewer.permissions.includes(permission) ? next() : Promise.reject(new TRPCError({ code: "FORBIDDEN" })),
  );
