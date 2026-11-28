import { keepPreviousData, type QueryClient, useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import type { Credentials, ListUsersPage, ListUsersQuery, StoredUser, User } from "@wizard/domain";

import { authClient, isSignedInQuery } from "../../api/auth.ts";
import { trpc } from "../../api/trpc.ts";

type AuthSession = Readonly<{ isPending: boolean; email: string | undefined }>;

type AuthOutcome = Readonly<{ error: string | undefined }>;

const outcomeOf = ({ error }: Readonly<{ error: Readonly<{ message?: string | undefined }> | null }>): AuthOutcome => ({
  error: error === null ? undefined : (error.message ?? "Something went wrong. Try again."),
});

export const useAuthSession = (): AuthSession => {
  const { data, isPending } = authClient.useSession();

  return { isPending, email: data?.user.email };
};

type Authenticate = (credentials: Credentials) => Promise<AuthOutcome>;

export const useSignIn = (): Authenticate => {
  const queryClient = useQueryClient();

  return async (credentials) => {
    const outcome = outcomeOf(await authClient.signIn.email(credentials));

    queryClient.removeQueries({ queryKey: isSignedInQuery.queryKey });

    return outcome;
  };
};

export const useSignUp = (): Authenticate => {
  const queryClient = useQueryClient();

  return async (credentials) => {
    // signUp.email demands a name, which the server derives from the email, so call the endpoint directly.
    const outcome = outcomeOf(await authClient.$fetch("/sign-up/email", { method: "POST", body: credentials }));

    queryClient.removeQueries({ queryKey: isSignedInQuery.queryKey });

    if (outcome.error === undefined) {
      authClient.$store.notify("$sessionSignal");
    }

    return outcome;
  };
};

export const useSignOut = (): (() => Promise<void>) => {
  const queryClient = useQueryClient();

  return async () => {
    await authClient.signOut();
    queryClient.clear();
  };
};

type SwearOath = (user: User, onSworn: () => void) => void;

type SquiresPage = Readonly<{ page: ListUsersPage | undefined; isLoading: boolean }>;

const newestSquires = { sortBy: "swornOn", sortDirection: "descending" } as const;
const swearOathKey = trpc.createUser.mutationKey();

export const prefetchSquires = async (queryClient: Readonly<QueryClient>): Promise<void> => {
  await queryClient.query({ ...trpc.listUsers.queryOptions(newestSquires), staleTime: "static" });
};

export const useSquires = (): readonly StoredUser[] => useSuspenseQuery(trpc.listUsers.queryOptions(newestSquires)).data.items;

export const useSquiresPage = (query: ListUsersQuery): SquiresPage => {
  const { data, isPending } = useQuery({ ...trpc.listUsers.queryOptions(query), placeholderData: keepPreviousData });

  return { page: data, isLoading: isPending };
};

export const useSwearOath = (): SwearOath => {
  const queryClient = useQueryClient();
  const mutation = useMutation(
    trpc.createUser.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries(trpc.listUsers.pathFilter());
      },
    }),
  );

  return (user, onSworn): void => {
    if (queryClient.isMutating({ mutationKey: swearOathKey }) === 0) {
      mutation.mutate(user, { onSuccess: onSworn });
    }
  };
};
