import { setStringAsync } from "expo-clipboard";
import { type ReactElement, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { withUniwind } from "uniwind";

const Screen = withUniwind(SafeAreaView);
const command = "pnpm new-app";

function Architecture(): ReactElement {
  return (
    <View
      accessible
      accessibilityLabel="React web and Expo iOS connect to one tRPC API backed by PostgreSQL"
      className="items-center rounded-xl bg-primary/10 p-6"
    >
      <View className="w-full flex-row items-end justify-evenly gap-4">
        <View className="flex-1 rounded-md border border-primary bg-background">
          <View className="h-3 border-b border-primary" />
          <Text className="p-4 text-center font-semibold text-foreground">React web</Text>
        </View>
        <View className="w-1/3 rounded-xl border border-primary bg-background py-6">
          <Text className="text-center font-semibold text-foreground">Expo iOS</Text>
        </View>
      </View>
      <View className="w-1/2 border-x border-b border-primary py-2" />
      <View className="h-4 border-l border-primary" />
      <Text className="w-full rounded-lg bg-primary p-4 text-center font-semibold text-primary-foreground">Shared tRPC API</Text>
      <View className="h-5 border-l border-primary" />
      <Text className="rounded-lg border border-primary bg-background px-8 py-3 font-semibold text-foreground">PostgreSQL</Text>
    </View>
  );
}

export function Factory({ children }: Readonly<{ children: Readonly<ReactElement> | undefined }>): ReactElement {
  const [label, setLabel] = useState("Copy");

  function copy(): void {
    void setStringAsync(command)
      .then((ok) => {
        setLabel(ok ? "Copied" : "Try again");
      })
      .catch(() => {
        setLabel("Try again");
      });
  }

  return (
    <SafeAreaProvider>
      <Screen className="flex-1 bg-background">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="w-full max-w-xl self-center gap-5 px-6 py-8">
          <Text className="border-b border-border pb-5 text-xl font-bold text-foreground">Wizard Factory</Text>
          {children}
          <Text accessibilityRole="header" className="text-4xl font-semibold tracking-tight text-foreground">
            Start a web or iOS app from one codebase.
          </Text>
          <Text className="text-lg leading-7 text-muted-foreground">
            Wizard Factory generates a TypeScript project with a shared API, PostgreSQL and deployment workflows. Choose web, iOS or both.
          </Text>
          <Architecture />
          <Text accessibilityRole="header" className="text-2xl font-semibold text-foreground">
            Generate a project
          </Text>
          <Text className="text-base leading-6 text-muted-foreground">
            On your computer, install Node.js and pnpm. Run pnpm install in the factory checkout, then use this command:
          </Text>
          <View className="flex-row flex-wrap items-center justify-between rounded-lg bg-foreground px-4 py-2">
            <Text selectable className="font-mono text-base text-background">
              {command}
            </Text>
            <Pressable accessibilityRole="button" onPress={copy} className="p-3">
              <Text className="font-semibold text-background">{label}</Text>
            </Pressable>
          </View>
          <Text className="text-base leading-6 text-muted-foreground">
            Sign in to the GitHub and Railway CLIs and configure a Cloudflare token with DNS edit access. For iOS, have your Expo project ID and Apple
            Developer account ready.
          </Text>
          <Text className="text-base leading-6 text-muted-foreground">
            Choose a name and platforms. The CLI copies the starter, removes unused platforms and checks the project before connecting deployment.
          </Text>
          <Text className="text-base leading-6 text-muted-foreground">
            Add --dry-run to stop before provisioning remote projects. The local copy includes an environment file with credentials.
          </Text>
        </ScrollView>
      </Screen>
    </SafeAreaProvider>
  );
}
