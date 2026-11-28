# trpc

- Every procedure picks `publicProcedure`, `protectedProcedure` or `permissionProcedure(...)` on purpose. Default to protected.
- Input schemas never contain `userId` / `user_id`. Use `ctx.viewer`.
- `ctx.viewer` comes from the Better Auth session cookie via `viewerFromHeaders` in `@wizard/auth`. Permissions have no source yet, so `viewer.permissions` is always `[]`.
