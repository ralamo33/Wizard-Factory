import { type ListUsersPage, type Order, orderSchema, userSchema } from "@app/domain";
import { clientFor, forgetSession, type Session, startOathSync } from "@app/mobile-device";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";

import { Button } from "./genericComponents/button.tsx";
import { ChoiceChip } from "./genericComponents/choiceChip.tsx";
import { SectionHeading } from "./genericComponents/sectionHeading.tsx";
import { TextField } from "./genericComponents/textField.tsx";

function Roll({ session, revision }: Readonly<{ session: Session; revision: number }>): ReactElement {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<ListUsersPage>();
  const [message, setMessage] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const request = new AbortController();

    void clientFor(session)
      .listUsers.query({ page, pageLimit: 25, sortBy: "swornOn", sortDirection: "descending" }, { signal: request.signal })
      .then((data) => {
        if (!request.signal.aborted) {
          setResult(data);
          setMessage(data.items.length > 0 ? "" : "No sworn squires yet.");
        }
      })
      .catch(() => {
        if (!request.signal.aborted) {
          setResult(undefined);
          setMessage("Connect to load the roll.");
        }
      });

    return (): void => {
      request.abort();
    };
  }, [session, page, revision, retry]);

  return (
    <View className="gap-4">
      <SectionHeading eyebrow="The sworn" title="Squire roll" />
      {message !== "" && <Text className="text-center font-body text-lg text-muted-foreground">{message}</Text>}
      {result?.items.map((row) => (
        <View key={row.id} className="flex-row items-center gap-4 rounded-xl border border-border bg-card px-4 py-3">
          <View className="size-10 items-center justify-center rounded-full border border-primary bg-primary/20">
            <Text className="font-display text-lg text-card-foreground">{row.name.slice(0, 1)}</Text>
          </View>
          <View className="min-w-0 flex-1">
            <Text numberOfLines={1} className="font-display text-lg text-card-foreground">
              {row.name} · {row.age}
            </Text>
            {row.order !== undefined && <Text className="font-body text-sm tracking-widest text-muted-foreground uppercase">{row.order}</Text>}
          </View>
        </View>
      ))}
      <Button
        variant="ghost"
        label="Refresh roll"
        onPress={() => {
          setRetry((n) => n + 1);
        }}
      />
      <View className="flex-row items-center gap-3">
        <View className="flex-1">
          <Button
            variant="secondary"
            label="Previous"
            accessibilityLabel="Previous page"
            disabled={page === 1}
            onPress={() => {
              setResult(undefined);
              setMessage("Loading roll…");
              setPage((n) => n - 1);
            }}
          />
        </View>
        <Text className="font-display text-sm text-muted-foreground">Page {page}</Text>
        <View className="flex-1">
          <Button
            variant="secondary"
            label="Next"
            accessibilityLabel="Next page"
            disabled={result?.hasNextPage !== true}
            onPress={() => {
              setResult(undefined);
              setMessage("Loading roll…");
              setPage((n) => n + 1);
            }}
          />
        </View>
      </View>
    </View>
  );
}

export function Squires({ session, onSignOut }: Readonly<{ session: Session; onSignOut: () => void }>): ReactElement {
  const [screen, setScreen] = useState<"roll" | "oath">("roll");
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [order, setOrder] = useState<Order>();
  const [count, setCount] = useState(0);
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  const [isBusy, setBusy] = useState(false);
  const submitting = useRef(false);
  const worker = useRef<ReturnType<typeof startOathSync> | undefined>(undefined);
  const exit = useRef(onSignOut);

  useEffect(() => {
    const sync = startOathSync(
      session,
      setCount,
      () => {
        setRevision((n) => n + 1);
        setMessage("Submitted");
      },
      () => {
        void forgetSession(session)
          .then(() => {
            exit.current();
          })
          .catch(() => {
            setMessage("Sign out and sign in to resume sync.");
          });
      },
      setMessage,
    );

    worker.current = sync;

    return (): void => {
      sync.stop();
      worker.current = undefined;
    };
  }, [session]);

  async function submit(): Promise<void> {
    if (submitting.current || worker.current === undefined) {
      return;
    }

    const data = userSchema.safeParse({ name, age: age.trim() !== "" ? Number(age) : undefined, order });

    if (!data.success) {
      setMessage(data.error.issues[0]?.message ?? "Check your oath.");

      return;
    }

    submitting.current = true;
    setBusy(true);

    await worker.current
      .submit(data.data)
      .then(() => {
        setName("");
        setAge("");
        setOrder(undefined);
        setMessage("Queued on this device");
      })
      .catch(() => {
        setMessage("Could not save this oath on the device. Try again.");
      })
      .finally(() => {
        submitting.current = false;
        setBusy(false);
      });
  }

  async function signOut(): Promise<void> {
    setBusy(true);

    await forgetSession(session)
      .then(() => {
        worker.current?.stop();
        onSignOut();
      })
      .catch(() => {
        setMessage("Could not sign out. Try again.");
        setBusy(false);
      });
  }

  return (
    <View className="gap-8">
      <Button
        variant="secondary"
        label={screen === "roll" ? "Swear an oath" : "View squire roll"}
        onPress={() => {
          setScreen(screen === "roll" ? "oath" : "roll");
        }}
      />
      {screen === "roll" ? (
        <Roll session={session} revision={revision} />
      ) : (
        <View className="gap-4">
          <SectionHeading eyebrow="Join an order" title="Swear an oath" />
          <TextField label="Name" accessibilityLabel="Squire name" value={name} onChangeText={setName} />
          <TextField label="Age" accessibilityLabel="Squire age" keyboardType="number-pad" value={age} onChangeText={setAge} />
          <Text className="px-5 font-display text-xs tracking-widest text-muted-foreground uppercase">Order (optional)</Text>
          <View className="flex-row flex-wrap gap-2">
            {orderSchema.options.map((option) => (
              <ChoiceChip
                key={option}
                label={option}
                isSelected={order === option}
                onPress={() => {
                  setOrder(order === option ? undefined : option);
                }}
              />
            ))}
          </View>
          <Button label="Submit oath" disabled={isBusy} onPress={() => void submit()} />
        </View>
      )}
      <View className="gap-2">
        <Text accessibilityRole="alert" className="text-center font-body text-base text-foreground">
          {message}
        </Text>
        {count > 0 && <Text className="text-center font-body text-base text-warning">Pending oaths on this device: {count}</Text>}
      </View>
      <Button variant="ghost" label="Sign out" disabled={isBusy} onPress={() => void signOut()} />
    </View>
  );
}
