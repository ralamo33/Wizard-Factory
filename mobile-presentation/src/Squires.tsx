import { type ListUsersPage, type Order, orderSchema, userSchema } from "@app/domain";
import { clientFor, forgetSession, type Session, startOathSync } from "@app/mobile-device";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { Button, Text, TextInput, View } from "react-native";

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
    <View style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={{ fontSize: 28 }}>
        Squire roll
      </Text>
      {message !== "" && <Text>{message}</Text>}
      {result?.items.map((row) => (
        <Text key={row.id}>
          {row.name} · {row.age}
          {row.order !== undefined ? " · " + row.order : ""}
        </Text>
      ))}
      <Button
        title="Refresh roll"
        onPress={() => {
          setRetry((n) => n + 1);
        }}
      />
      <Text>Page {page}</Text>
      <Button
        title="Previous page"
        disabled={page === 1}
        onPress={() => {
          setResult(undefined);
          setMessage("Loading roll…");
          setPage((n) => n - 1);
        }}
      />
      <Button
        title="Next page"
        disabled={result?.hasNextPage !== true}
        onPress={() => {
          setResult(undefined);
          setMessage("Loading roll…");
          setPage((n) => n + 1);
        }}
      />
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
    <View style={{ gap: 14 }}>
      <Button
        title={screen === "roll" ? "Swear an oath" : "View squire roll"}
        onPress={() => {
          setScreen(screen === "roll" ? "oath" : "roll");
        }}
      />
      {screen === "roll" ? (
        <Roll session={session} revision={revision} />
      ) : (
        <View style={{ gap: 10 }}>
          <Text accessibilityRole="header" style={{ fontSize: 28 }}>
            Swear an oath
          </Text>
          <Text>Name</Text>
          <TextInput accessibilityLabel="Squire name" style={{ borderWidth: 1, padding: 10 }} value={name} onChangeText={setName} />
          <Text>Age</Text>
          <TextInput
            accessibilityLabel="Squire age"
            style={{ borderWidth: 1, padding: 10 }}
            keyboardType="number-pad"
            value={age}
            onChangeText={setAge}
          />
          <Text>Order (optional)</Text>
          {orderSchema.options.map((option) => (
            <Button
              key={option}
              title={order === option ? "✓ " + option : option}
              onPress={() => {
                setOrder(order === option ? undefined : option);
              }}
            />
          ))}
          <Button title="Submit oath" disabled={isBusy} onPress={() => void submit()} />
        </View>
      )}
      <Text accessibilityRole="alert">{message}</Text>
      {count > 0 && <Text>Pending oaths on this device: {count}</Text>}
      <Button title="Sign out" disabled={isBusy} onPress={() => void signOut()} />
    </View>
  );
}
