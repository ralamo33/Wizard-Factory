import { createFileRoute } from "@tanstack/react-router";

import { FactorySection } from "./-home/factorySection.tsx";

export const Route = createFileRoute("/")({ component: FactorySection });
