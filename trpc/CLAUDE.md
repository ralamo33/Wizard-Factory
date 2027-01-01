# trpc

- Every procedure picks `publicProcedure`, `protectedProcedure` or `permissionProcedure(...)` on purpose. Default to protected.
- Input schemas never contain `userId` / `user_id`. Use `ctx.viewer`.
- Each procedure call writes exactly one log line, from the middleware in `trpc.ts`; don't add log calls inside procedures, and never log input, output, headers or emails. Service failures reach that line as the `TRPCError` cause via `orInternalError`.
- With `AUTH_ENABLED` off, auth routes return 404 and `ctx.viewer` is undefined. When enabled, `ctx.viewer` comes from the Better Auth session cookie via `viewerFromHeaders` in `@app/auth`. Permissions have no source yet, so `viewer.permissions` is always `[]`.
