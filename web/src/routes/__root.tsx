import { createRootRoute, Outlet, redirect } from "@tanstack/react-router";
import type { JSX } from "react";

import { useTheme } from "../contextsGlobal/themeContext.tsx";
import { AccountSection } from "../domainViews/identity/index.ts";
import { SegmentedControl } from "../genericComponents/segmentedControl.tsx";
import { FactoryHeader } from "./-root/factoryHeader.tsx";

const themeOptions = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
] as const;

const isAuthEnabled = import.meta.env["VITE_AUTH_ENABLED"] === "true";

const FactoryLayout = (): JSX.Element => {
  const { theme, setTheme } = useTheme();

  return (
    <div className="factory mx-auto max-w-6xl px-6 sm:px-12">
      <FactoryHeader>
        <>
          <SegmentedControl name="theme" label="Theme" options={themeOptions} value={theme} onChange={setTheme} />
          {isAuthEnabled && <AccountSection />}
        </>
      </FactoryHeader>
      <Outlet />
    </div>
  );
};

export const Route = createRootRoute({
  beforeLoad: ({ location }) => {
    if (!isAuthEnabled && location.pathname !== "/") {
      redirect({ to: "/", throw: true });
    }
  },
  component: FactoryLayout,
});
