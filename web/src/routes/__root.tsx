import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Outlet, redirect, useRouter } from "@tanstack/react-router";
import type { JSX } from "react";

import { useTheme } from "../contextsGlobal/themeContext.tsx";
import { useAuthSession, useSignOut } from "../domainViews/identity/index.ts";
import { SegmentedControl } from "../genericComponents/segmentedControl.tsx";
import { FactoryHeader } from "./-root/factoryHeader.tsx";
import { SiteFooter } from "./-root/siteFooter.tsx";
import { SiteHeader } from "./-root/siteHeader.tsx";
import { StormSky } from "./-root/stormSky.tsx";

const themeOptions = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
] as const;

type RouterContext = Readonly<{ queryClient: QueryClient; auth: Readonly<{ isSignedIn: () => Promise<boolean> }> }>;

const FactoryLayout = (): JSX.Element => {
  const { theme, setTheme } = useTheme();

  return (
    <div className="factory mx-auto max-w-6xl px-6 sm:px-12">
      <FactoryHeader>
        <SegmentedControl name="theme" label="Theme" options={themeOptions} value={theme} onChange={setTheme} />
      </FactoryHeader>
      <Outlet />
    </div>
  );
};

const RootLayout = (): JSX.Element => {
  const { theme, setTheme } = useTheme();
  const session = useAuthSession();
  const signOut = useSignOut();
  const router = useRouter();

  const handleSignOut = (): void => {
    void signOut().then(async () => router.navigate({ to: "/" }));
  };

  return (
    <>
      <StormSky />
      <SiteHeader isSessionPending={session.isPending} signedInEmail={session.email} onSignOut={handleSignOut}>
        <SegmentedControl name="theme" label="Theme" options={themeOptions} value={theme} onChange={setTheme} />
      </SiteHeader>
      <Outlet />
      <SiteFooter />
    </>
  );
};

export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: ({ location }) => {
    if (import.meta.env["VITE_AUTH_ENABLED"] !== "true" && location.pathname !== "/") {
      redirect({ to: "/", throw: true });
    }
  },
  component: import.meta.env["VITE_AUTH_ENABLED"] === "true" ? RootLayout : FactoryLayout,
});
