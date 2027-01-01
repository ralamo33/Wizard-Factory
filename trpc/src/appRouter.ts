import { userProfileSchema } from "@app/domain";
import { ensureProfile } from "@app/service";

import { orInternalError } from "./orInternalError.ts";
import { protectedProcedure, publicProcedure, router } from "./trpc.ts";

export const appRouter = router({
  health: publicProcedure.query(() => "ok"),
  ensureProfile: protectedProcedure.output(userProfileSchema).mutation(async ({ ctx }) => orInternalError(await ensureProfile(ctx.viewer))),
});

export type AppRouter = typeof appRouter;
