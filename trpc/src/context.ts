import { viewerFromHeaders } from "@app/auth";
import type { Viewer } from "@app/domain";

export type Context = Readonly<{ viewer: Viewer | undefined }>;

type SessionHeaders = Readonly<{ cookie?: string | undefined; authorization?: string | undefined }>;

type ViewerFromHeaders = (headers: SessionHeaders) => Promise<Viewer | undefined>;

type ContextRequest = Readonly<{ req: Readonly<{ headers: SessionHeaders }> }>;

const createContextWith =
  (viewerFrom: ViewerFromHeaders) =>
  async ({ req }: ContextRequest): Promise<Context> => ({ viewer: await viewerFrom(req.headers) });

export const createContext = createContextWith(viewerFromHeaders);
