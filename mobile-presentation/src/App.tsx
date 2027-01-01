import "./global.css";

import { credentialsSchema } from "@app/domain";
import { authenticate, clearLegacyQueue, ensureProfile, forgetSession, restoreSession, type Session } from "@app/mobile-device";
import { type ReactElement, useEffect, useState } from "react";
import { Text, View } from "react-native";

import { Factory } from "./Factory.tsx";
import { Button } from "./genericComponents/button.tsx";
import { SectionHeading } from "./genericComponents/sectionHeading.tsx";
import { TextField } from "./genericComponents/textField.tsx";

declare const process: { env: Partial<Record<"EXPO_PUBLIC_AUTH_ENABLED", string>> };

function Credentials({ onSession, onCancel }: Readonly<{ onSession: (session: Session) => void; onCancel: () => void }>): ReactElement {
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isBusy, setBusy] = useState(false);
  const title = mode === "sign-in" ? "Sign in" : "Sign up";

  async function submit(): Promise<void> {
    const parsed = credentialsSchema.safeParse({ email: email.trim(), password });

    if (!parsed.success) {
      setMessage(parsed.error.issues[0]?.message ?? "Check your credentials.");

      return;
    }

    setBusy(true);
    await authenticate(mode, parsed.data)
      .then(onSession)
      .catch((error: unknown) => {
        setMessage(error instanceof Error ? error.message : "Could not connect.");
        setBusy(false);
      });
  }

  return (
    <View className="gap-4">
      <SectionHeading eyebrow="Account" title={title} />
      <TextField
        label="Email"
        accessibilityLabel="Email address"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextField label="Password" accessibilityLabel="Account password" secureTextEntry value={password} onChangeText={setPassword} />
      {message !== "" && (
        <Text accessibilityRole="alert" className="text-danger">
          {message}
        </Text>
      )}
      <Button label={title} accessibilityLabel={title + " with email"} disabled={isBusy} onPress={() => void submit()} />
      <Button
        variant="ghost"
        disabled={isBusy}
        label={mode === "sign-in" ? "Create an account" : "Use an existing account"}
        onPress={() => {
          setMode(mode === "sign-in" ? "sign-up" : "sign-in");
          setMessage("");
        }}
      />
      <Button variant="secondary" disabled={isBusy} label="Cancel" onPress={onCancel} />
    </View>
  );
}

function Account(): ReactElement {
  const [session, setSession] = useState<Session>();
  const [isReady, setReady] = useState(false);
  const [error, setError] = useState("");
  const [isOpen, setOpen] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    void restoreSession()
      .then(setSession)
      .catch(() => {
        setError("Could not restore your session.");
      })
      .finally(() => {
        setReady(true);
      });
  }, []);

  useEffect(() => {
    const request = new AbortController();

    if (session !== undefined) {
      void ensureProfile(session).then((status) => {
        if (request.signal.aborted) {
          return;
        }

        if (status === "expired") {
          setSession(undefined);
          setOpen(true);
          setError("Sign in again to continue.");
        } else {
          setError(status === "unavailable" ? "Profile setup unavailable." : "");
        }
      });
    }

    return (): void => {
      request.abort();
    };
  }, [session, retry]);

  if (!isReady) {
    return <Text className="text-muted-foreground">Checking account…</Text>;
  }

  function close(): void {
    setError("");
    setOpen(false);
    setSession(undefined);
  }

  return (
    <View className="gap-3">
      {error !== "" && (
        <Text accessibilityRole="alert" className="text-danger">
          {error}
        </Text>
      )}
      {session === undefined && !isOpen && (
        <Button
          label="Sign in"
          variant="secondary"
          onPress={() => {
            setOpen(true);
          }}
        />
      )}
      {session === undefined && isOpen && <Credentials onSession={setSession} onCancel={close} />}
      {session !== undefined && (
        <>
          <Text className="text-foreground">{session.email ?? "Signed in"}</Text>
          {error === "Profile setup unavailable." && (
            <Button
              label="Retry profile setup"
              onPress={() => {
                setRetry((n) => n + 1);
              }}
            />
          )}
          <Button
            label="Sign out"
            variant="secondary"
            onPress={() => {
              void forgetSession(session)
                .then(close)
                .catch(() => {
                  setError("Could not sign out. Try again.");
                });
            }}
          />
        </>
      )}
    </View>
  );
}

export function App(): ReactElement {
  useEffect(() => {
    void clearLegacyQueue();
  }, []);

  return <Factory>{process.env.EXPO_PUBLIC_AUTH_ENABLED === "true" ? <Account /> : undefined}</Factory>;
}
