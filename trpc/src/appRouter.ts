import { listUsersPageSchema, listUsersQuerySchema, oathSubmissionSchema } from "@app/domain";
import { findUser, listUsers, saveUser } from "@app/service";
import { z } from "zod";

import { orInternalError } from "./orInternalError.ts";
import { protectedProcedure, publicProcedure, router } from "./trpc.ts";

export const appRouter = router({
  health: publicProcedure.query(() => "offline"),
  userById: protectedProcedure.input(z.string()).query(async ({ ctx, input }) => orInternalError(await findUser(ctx.viewer, input))),
  createUser: protectedProcedure
    .input(oathSubmissionSchema)
    .mutation(async ({ ctx, input }) => orInternalError(await saveUser(ctx.viewer, input, input.submissionId))),
  listUsers: protectedProcedure
    .input(listUsersQuerySchema)
    .output(listUsersPageSchema)
    .query(async ({ ctx, input }) => orInternalError(await listUsers(ctx.viewer, input))),
});

export type AppRouter = typeof appRouter;
