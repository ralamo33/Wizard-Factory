import { createFileRoute } from "@tanstack/react-router";
import type { JSX } from "react";

import { SignUpSection } from "../domainViews/identity/index.ts";

const SignUpPage = (): JSX.Element => {
  const navigate = Route.useNavigate();

  const handleSignedUp = (): void => {
    void navigate({ to: "/" });
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-24">
      <SignUpSection onSignedUp={handleSignedUp} />
    </main>
  );
};

export const Route = createFileRoute("/sign-up")({
  component: SignUpPage,
});
