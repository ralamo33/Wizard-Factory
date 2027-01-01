import type { Credentials } from "@app/domain";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { authClient } from "../../api/auth.ts";
import { trpc } from "../../api/trpc.ts";

type AuthSession = Readonly<{ isPending: boolean; email: string | undefined; profileFailed: boolean; retry: () => void }>;

type AuthOutcome = Readonly<{ error: string | undefined }>;

const outcomeOf = ({ error }: Readonly<{ error: Readonly<{ message?: string | undefined }> | null }>): AuthOutcome => ({
  error: error === null ? undefined : (error.message ?? "Something went wrong. Try again."),
});

export const useAuthSession = (): AuthSession => {
  const { data, isPending } = authClient.useSession();
  const { mutate, isError } = useMutation(trpc.ensureProfile.mutationOptions());
  const sessionId = data?.session.id;

  useEffect(() => {
    if (sessionId !== undefined) {
      mutate();
    }
  }, [mutate, sessionId]);

  return {
    isPending,
    email: data?.user.email,
    profileFailed: isError,
    retry: (): void => {
      mutate();
    },
  };
};

type Authenticate = (credentials: Credentials) => Promise<AuthOutcome>;

export const useSignIn = (): Authenticate => async (credentials) => outcomeOf(await authClient.signIn.email(credentials));

export const useSignUp = (): Authenticate => async (credentials) => {
  // The server derives the name from email, so use the endpoint without the SDK's required name.
  const outcome = outcomeOf(await authClient.$fetch("/sign-up/email", { method: "POST", body: credentials }));

  if (outcome.error === undefined) {
    authClient.$store.notify("$sessionSignal");
  }

  return outcome;
};

export const useSignOut = (): (() => Promise<void>) => {
  const queryClient = useQueryClient();

  return async () => {
    await authClient.signOut();
    queryClient.clear();
  };
};
