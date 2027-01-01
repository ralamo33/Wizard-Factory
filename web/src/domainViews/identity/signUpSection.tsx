import type { Credentials } from "@app/domain";
import { Link } from "@tanstack/react-router";
import { type JSX, useState } from "react";

import { SectionHeading } from "../../genericComponents/sectionHeading.tsx";
import { CredentialsForm } from "./credentialsForm.tsx";
import { useSignUp } from "./queries.ts";

type SignUpSectionProps = Readonly<{ onSignedUp: () => void }>;

export const SignUpSection = ({ onSignedUp }: SignUpSectionProps): JSX.Element => {
  const [error, setError] = useState<string | undefined>();
  const signUp = useSignUp();

  const handleSubmit = (credentials: Credentials): void => {
    void signUp(credentials).then((outcome) => {
      setError(outcome.error);

      if (outcome.error === undefined) {
        onSignedUp();
      }
    });
  };

  return (
    <section className="relative w-full max-w-md">
      <SectionHeading eyebrow="Wizard Factory" title="Create an account" />
      <CredentialsForm submitLabel="Create account" passwordAutoComplete="new-password" error={error} onSubmit={handleSubmit} />
      <p className="mt-6 text-center text-muted-foreground">
        Already have an account?{" "}
        <Link to="/sign-in" className="text-primary underline">
          Sign in instead
        </Link>
      </p>
    </section>
  );
};
