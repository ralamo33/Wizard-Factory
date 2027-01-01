import "./global.css";

import { credentialsSchema } from "@app/domain";
import { authenticate, restoreSession, type Session } from "@app/mobile-device";
import { Cinzel_600SemiBold } from "@expo-google-fonts/cinzel/600SemiBold";
import { CinzelDecorative_700Bold } from "@expo-google-fonts/cinzel-decorative/700Bold";
import { CormorantGaramond_500Medium } from "@expo-google-fonts/cormorant-garamond/500Medium";
import { useFonts } from "expo-font";
import { type ReactElement, useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { withUniwind } from "uniwind";

import { Factory } from "./Factory.tsx";
import { Button } from "./genericComponents/button.tsx";
import { SectionHeading } from "./genericComponents/sectionHeading.tsx";
import { TextField } from "./genericComponents/textField.tsx";
import { Squires } from "./Squires.tsx";

const Screen = withUniwind(SafeAreaView);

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
      <Text accessibilityRole="alert" className="px-5 font-body text-base text-danger">
        {message}
      </Text>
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
    </View>
  );
}

declare const process: { env: Partial<Record<"EXPO_PUBLIC_AUTH_ENABLED", string>> };

export function App(): ReactElement {
  return process.env.EXPO_PUBLIC_AUTH_ENABLED === "true" ? <AuthDemo /> : <Factory />;
}

function AuthDemo(): ReactElement {
  const [session, setSession] = useState<Session>();
  const [isReady, setReady] = useState(false);
  const [error, setError] = useState("");
  const [hasFonts, fontError] = useFonts({
    Cinzel_600SemiBold,
    CinzelDecorative_700Bold,
    CormorantGaramond_500Medium,
  });
  const isOpen = isReady && (hasFonts || fontError !== null);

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
      <Screen className="flex-1 bg-background">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="w-full max-w-xl self-center gap-8 px-5 py-8">
          <Text className="text-center font-display text-sm tracking-[0.3em] text-primary uppercase">Wizard Factory</Text>
          {!isOpen && <Text className="text-center font-body text-lg text-muted-foreground">Opening…</Text>}
          {isOpen && session !== undefined && (
            <Squires
              key={session.owner}
              session={session}
              onSignOut={() => {
                setSession(undefined);
              }}
            />
          )}
          {isOpen && session === undefined && (
            <>
              {error !== "" && <Text className="text-center font-body text-base text-danger">{error}</Text>}
              <Credentials onSession={setSession} />
            </>
          )}
        </ScrollView>
      </Screen>
    </SafeAreaProvider>
  );
}
