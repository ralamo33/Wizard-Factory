import { Link } from "@tanstack/react-router";
import type { JSX } from "react";

import { useAuthSession, useSignOut } from "./queries.ts";

export const AccountSection = (): JSX.Element | undefined => {
  const session = useAuthSession();
  const signOut = useSignOut();
  const handleRetry = session.retry;

  if (session.isPending) {
    return undefined;
  }

  return session.email === undefined ? (
    <Link to="/sign-in" className="text-sm font-semibold text-primary">
      Sign in
    </Link>
  ) : (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <span className="break-all">{session.email}</span>
      {session.profileFailed && (
        <button className="text-danger underline" type="button" onClick={handleRetry}>
          Retry profile setup
        </button>
      )}
      <button type="button" className="cursor-pointer font-semibold text-primary" onClick={() => void signOut()}>
        Sign out
      </button>
    </div>
  );
};
