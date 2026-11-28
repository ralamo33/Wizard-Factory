import { Link } from "@tanstack/react-router";
import type { Credentials } from "@wizard/domain";
import { type JSX, useState } from "react";

import { SectionHeading } from "../../genericComponents/sectionHeading.tsx";
import { CredentialsForm } from "./credentialsForm.tsx";
import { useSignIn } from "./queries.ts";

type SignInSectionProps = Readonly<{ onSignedIn: () => void }>;

export const SignInSection = ({ onSignedIn }: SignInSectionProps): JSX.Element => {
  const [error, setError] = useState<string | undefined>();
  const signIn = useSignIn();

  const handleSubmit = (credentials: Credentials): void => {
    void signIn(credentials).then((outcome) => {
      setError(outcome.error);

      if (outcome.error === undefined) {
        onSignedIn();
      }
    });
  };

  return (
    <section className="relative w-full max-w-md">
      <SectionHeading eyebrow="Return to Urithiru" title="Sign in" />
      <CredentialsForm submitLabel="Sign in" passwordAutoComplete="current-password" error={error} onSubmit={handleSubmit} />
      <p className="mt-6 text-center text-muted-foreground">
        New to the tower?{" "}
        <Link to="/sign-up" className="text-primary underline">
          Create an account
        </Link>
      </p>
    </section>
  );
};
