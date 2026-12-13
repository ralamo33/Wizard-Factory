import { credentialsSchema } from "@app/domain";
import { authenticate, restoreSession, type Session } from "@app/mobile-device";
import { type ReactElement, useEffect, useState } from "react";
import { Button, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { Squires } from "./Squires.tsx";

function Credentials({ onSession }: Readonly<{ onSession: (session: Session) => void }>): ReactElement {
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
      })
      .finally(() => {
        setBusy(false);
      });
  }

  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <Text>Email</Text>
      <TextInput
        accessibilityLabel="Email address"
        style={styles.input}
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <Text>Password</Text>
      <TextInput accessibilityLabel="Account password" style={styles.input} secureTextEntry value={password} onChangeText={setPassword} />
      <Text accessibilityRole="alert">{message}</Text>
      <Button title={title} accessibilityLabel={title + " with email"} disabled={isBusy} onPress={() => void submit()} />
      <Button
        disabled={isBusy}
        title={mode === "sign-in" ? "Create an account" : "Use an existing account"}
        onPress={() => {
          setMode(mode === "sign-in" ? "sign-up" : "sign-in");
          setMessage("");
        }}
      />
    </View>
  );
}

export function App(): ReactElement {
  const [session, setSession] = useState<Session>();
  const [isReady, setReady] = useState(false);
  const [error, setError] = useState("");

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

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.screen}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.container}>
          <Text style={styles.brand}>Wizard Factory</Text>
          {!isReady && <Text>Opening…</Text>}
          {isReady && session !== undefined && (
            <Squires
              key={session.owner}
              session={session}
              onSignOut={() => {
                setSession(undefined);
              }}
            />
          )}
          {isReady && session === undefined && (
            <>
              <Text>{error}</Text>
              <Credentials onSession={setSession} />
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#faf8f2" },
  container: { width: "100%", maxWidth: 720, alignSelf: "center", padding: 24, gap: 20 },
  brand: { fontSize: 18, color: "#465d55", fontWeight: "600" },
  title: { fontSize: 32, fontWeight: "700" },
  group: { gap: 10 },
  input: { borderWidth: 1, borderColor: "#69796e", borderRadius: 8, padding: 12 },
});
