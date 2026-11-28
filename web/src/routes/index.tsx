import { createFileRoute } from "@tanstack/react-router";
import type { JSX } from "react";

import { prefetchSquires, SquiresSection, useAuthSession } from "../domainViews/identity/index.ts";
import { HeroSection } from "./-home/heroSection.tsx";
import { ImmortalWordsSection } from "./-home/immortalWordsSection.tsx";
import { TenOrdersSection } from "./-home/tenOrdersSection.tsx";
import { orders } from "./-root/orders.ts";

const Home = (): JSX.Element => {
  const { email } = useAuthSession();

  return (
    <main>
      <HeroSection sigilPoints={orders} />
      <ImmortalWordsSection />
      <TenOrdersSection orders={orders} />
      {email === undefined ? undefined : <SquiresSection accents={orders} />}
    </main>
  );
};

export const Route = createFileRoute("/")({
  loader: async ({ context }) => {
    if (await context.auth.isSignedIn()) {
      await prefetchSquires(context.queryClient);
    }
  },
  component: Home,
});
