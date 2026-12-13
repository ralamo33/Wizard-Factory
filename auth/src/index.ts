import { type Viewer, viewerSchema } from "@app/domain";
import { toNodeHandler } from "better-auth/node";

import { auth } from "./auth.ts";

export const authHandler = toNodeHandler(auth);

type SessionHeaders = Readonly<{ cookie?: string | undefined; authorization?: string | undefined }>;

const viewerOf = (userId: string | undefined): Viewer | undefined => {
  const parsed = viewerSchema.safeParse({ userId, permissions: [] });

  return parsed.success ? parsed.data : undefined;
};

export const viewerFromHeaders = async ({ cookie, authorization }: SessionHeaders): Promise<Viewer | undefined> =>
  auth.api
    .getSession({ headers: new Headers({ ...(cookie === undefined ? {} : { cookie }), ...(authorization === undefined ? {} : { authorization }) }) })
    .then(
      (found) => viewerOf(found?.user.id),
      () => undefined,
    );
