import { type JSX, useState } from "react";

const command = "pnpm new-app";

const Blueprint = (): JSX.Element => (
  <svg
    id="architecture"
    role="img"
    aria-label="React web and Expo iOS clients connect to a shared tRPC API backed by PostgreSQL"
    viewBox="0 0 360 312"
    className="w-full rounded-xl bg-primary/5 text-primary"
  >
    <defs>
      <pattern id="grid" width="14" height="14" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="0.8" fill="currentColor" opacity="0.28" />
      </pattern>
    </defs>
    <rect width="360" height="312" fill="url(#grid)" />
    <g fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M114 122V150H260V123M183 150V238" />
      <circle cx="183" cy="150" r="3" fill="currentColor" />
      <rect x="44" y="36" width="141" height="88" rx="6" className="fill-background" />
      <path d="M44 53H185M57 44h4m5 0h4m5 0h4" />
      <rect x="229" y="16" width="62" height="109" rx="10" className="fill-background" />
      <path d="M249 24h22M250 117h20" />
      <rect x="76" y="170" width="214" height="45" rx="6" fill="currentColor" />
      <rect x="93" y="237" width="180" height="44" rx="6" className="fill-background" />
    </g>
    <g textAnchor="middle" fontSize="15" fontWeight="600" className="fill-foreground">
      <text x="114" y="93">
        React web
      </text>
      <text x="260" y="65">
        Expo
      </text>
      <text x="260" y="84">
        iOS
      </text>
      <text x="183" y="198" className="fill-primary-foreground">
        Shared tRPC API
      </text>
      <text x="183" y="264">
        PostgreSQL
      </text>
    </g>
  </svg>
);

export const FactorySection = (): JSX.Element => {
  const [copyLabel, setCopyLabel] = useState("Copy");

  const handleCopy = (): void => {
    void Promise.resolve()
      .then(async () => navigator.clipboard.writeText(command))
      .then(() => {
        setCopyLabel("Copied");
      })
      .catch(() => {
        setCopyLabel("Select to copy");
      });
  };

  return (
    <main>
      <section className="grid items-center gap-10 py-12 lg:grid-cols-2 lg:gap-16 lg:py-20">
        <div>
          <h1 className="text-5xl leading-[1.04] font-semibold tracking-tighter sm:text-6xl">Start a web or iOS app from one codebase.</h1>
          <p className="my-6 leading-relaxed text-muted-foreground">
            Wizard Factory generates a TypeScript project with a shared API, PostgreSQL and deployment workflows. Choose web, iOS or both.
          </p>
          <div className="flex items-center justify-between rounded-lg bg-foreground px-5 py-3 font-mono text-base text-background">
            <code>
              <span aria-hidden="true" className="select-none">
                ${" "}
              </span>
              {command}
            </code>
            <button
              className="cursor-pointer rounded border border-current/40 px-3 py-1 text-sm hover:bg-background/15"
              type="button"
              onClick={handleCopy}
              aria-live="polite"
            >
              {copyLabel}
            </button>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            Run from the factory checkout.{" "}
            <a className="underline underline-offset-4" href="#setup">
              See prerequisites
            </a>
          </p>
        </div>
        <Blueprint />
      </section>
      <section id="workflow" className="pb-12">
        <h2 className="mb-6 text-3xl font-semibold tracking-tight">How it works</h2>
        <dl className="workflow">
          <dt>Choose your platforms</dt>
          <dd>Name your app and select web, iOS or both. For iOS, supply an Expo project ID.</dd>
          <dt>Generate the project</dt>
          <dd>The CLI copies the committed starter, removes unused platforms and checks the result.</dd>
          <dt>Connect deployment</dt>
          <dd>Configure GitHub, Railway and Cloudflare. For iOS, complete Apple setup for TestFlight.</dd>
        </dl>
      </section>
      <section id="setup" className="mb-16 max-w-3xl">
        <h2 className="mb-4 text-3xl font-semibold tracking-tight">Before you start</h2>
        <p>
          Install Node.js and pnpm, then run <code>pnpm install</code>. Sign in to the GitHub and Railway CLIs and configure a Cloudflare token with
          DNS edit access. For iOS, you’ll also need Expo and Apple Developer accounts.
        </p>
        <p className="mt-4 text-muted-foreground">
          Use <code>pnpm new-app --dry-run</code> to create and check a local copy without provisioning remote projects. The copy includes a local
          environment file with credentials.
        </p>
      </section>
    </main>
  );
};
