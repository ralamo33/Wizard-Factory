import { randomUUID } from "node:crypto";

import type { Viewer } from "@app/domain";

import type { WriteLog } from "./logger.ts";

export type Context = Readonly<{ viewer: Viewer | undefined; requestId: string; log: WriteLog }>;

type SessionHeaders = Readonly<{ cookie?: string | undefined; authorization?: string | undefined }>;
type ContextRequest = Readonly<{ req: Readonly<{ headers: SessionHeaders }> }>;

export const createContext =
  (log: WriteLog, authEnabled: boolean) =>
  async ({ req }: ContextRequest): Promise<Context> => ({
    viewer: authEnabled ? await (await import("@app/auth")).viewerFromHeaders(req.headers) : undefined,
    requestId: randomUUID(),
    log,
  });
