import { randomUUID } from "node:crypto";

import { viewerFromHeaders } from "@app/auth";
import type { Viewer } from "@app/domain";

import type { WriteLog } from "./logger.ts";

export type Context = Readonly<{ viewer: Viewer | undefined; requestId: string; log: WriteLog }>;

type SessionHeaders = Readonly<{ cookie?: string | undefined; authorization?: string | undefined }>;

type ViewerFromHeaders = (headers: SessionHeaders) => Promise<Viewer | undefined>;

type ContextRequest = Readonly<{ req: Readonly<{ headers: SessionHeaders }> }>;

const createContextWith =
  (viewerFrom: ViewerFromHeaders) =>
  (log: WriteLog) =>
  async ({ req }: ContextRequest): Promise<Context> => ({ viewer: await viewerFrom(req.headers), requestId: randomUUID(), log });

export const createContext = createContextWith(viewerFromHeaders);
