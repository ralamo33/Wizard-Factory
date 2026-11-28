import { type Viewer, viewerSchema } from "@wizard/domain";
import { toNodeHandler } from "better-auth/node";

import { auth } from "./auth.ts";

export const authHandler = toNodeHandler(auth);

type SessionHeaders = Readonly<{ cookie?: string | undefined }>;

const viewerOf = (userId: string | undefined): Viewer | undefined => {
  const parsed = viewerSchema.safeParse({ userId, permissions: [] });

  return parsed.success ? parsed.data : undefined;
};

export const viewerFromHeaders = async ({ cookie }: SessionHeaders): Promise<Viewer | undefined> =>
  auth.api.getSession({ headers: new Headers(cookie === undefined ? {} : { cookie }) }).then(
    (found) => viewerOf(found?.user.id),
    () => undefined,
  );
