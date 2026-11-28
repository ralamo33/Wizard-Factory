import { createFileRoute } from "@tanstack/react-router";
import type { JSX } from "react";

import { SignInSection } from "../domainViews/identity/index.ts";

const isLocalPath = (path: unknown): path is string => typeof path === "string" && path.startsWith("/") && !path.startsWith("//");

const SignInPage = (): JSX.Element => {
  const { redirect } = Route.useSearch();
  const navigate = Route.useNavigate();

  const handleSignedIn = (): void => {
    void navigate({ href: redirect ?? "/" });
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-24">
      <SignInSection onSignedIn={handleSignedIn} />
    </main>
  );
};

export const Route = createFileRoute("/sign-in")({
  validateSearch: (search): Readonly<{ redirect?: string }> => (isLocalPath(search["redirect"]) ? { redirect: search["redirect"] } : {}),
  component: SignInPage,
});
