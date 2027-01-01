import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type Platform = "web" | "mobile" | "both";

type AppInputs = Readonly<{
  name: string;
  owner: string;
  platform: Platform;
  webHost: string | undefined;
  apiHost: string;
  expoProjectId: string | undefined;
}>;

type Edit = Readonly<{ file: string; from: string; to: string }>;

const removedPaths = ["tools/src/newApp", ".github/workflows/mobile-recording.yml"];
const mobilePaths = ["mobile-presentation", "mobile-device", ".github/workflows/mobile-build.yml"];
const webPaths = ["web", "Dockerfile.web", "docker"];

const mobileE2eFiles = ["credentials.yaml", "queueOffline.yaml", "signUp.yaml", "syncAfterSignIn.yaml", "run.sh"].map(
  (file) => `mobile-presentation/e2e/${file}`,
);

const bundleIdPart = (value: string): string => value.toLowerCase().replace(/[^a-z0-9-]/g, "");

const platformLabel = { both: "web and iOS", mobile: "iOS", web: "web" } as const;

const commonEdits = ({ name, owner, apiHost, webHost, platform }: AppInputs): readonly Edit[] => [
  {
    file: "README.md",
    from: "Wizard Factory generates TypeScript apps for web, iOS or both. Choose the clients you need and share one tRPC API, PostgreSQL database and deployment workflow.",
    to: `${name} is a TypeScript project for ${platformLabel[platform]} with a tRPC API and PostgreSQL.`,
  },
  { file: "sre/project.json", from: '"id": "wizard-factory"', to: `"id": "${name}"` },
  { file: "sre/project.json", from: '"ralamo33/Wizard-Factory"', to: `"${owner}/${name}"` },
  { file: "sre/project.json", from: '"https://wizardapi.ralamo.app"', to: `"https://${apiHost}"` },
  {
    file: "sre/project.json",
    from: '  "webUrl": "https://wizard.ralamo.app",\n',
    to: webHost === undefined ? "" : `  "webUrl": "https://${webHost}",\n`,
  },
  { file: "package.json", from: '"name": "wizard",', to: `"name": "${name}",` },
  { file: "package.json", from: '\n    "new-app": "pnpm --filter @app/tools new-app",', to: "" },
  {
    file: "tools/package.json",
    from: '\n    "new-app": "node --experimental-strip-types --env-file-if-exists=../.env src/newApp/newApp.ts",',
    to: "",
  },
  { file: "compose.yaml", from: "name: wizard-factory\n", to: `name: ${name}\n` },
  { file: ".railway/railway.ts", from: 'github("ralamo33/Wizard-Factory",', to: `github("${owner}/${name}",` },
  { file: ".railway/railway.ts", from: 'export const appName = "wizard-factory";', to: `export const appName = "${name}";` },
  { file: ".railway/railway.ts", from: 'const apiHost = "wizardapi.ralamo.app";', to: `const apiHost = "${apiHost}";` },
  { file: "README.md", from: "# Wizard-Factory\n", to: `# ${name}\n` },
  { file: "README.md", from: "(tsconfig checks, `new-app`)", to: "(tsconfig checks)" },
  {
    file: "README.md",
    from: [
      "## Create a new app",
      "",
      "```sh",
      "pnpm new-app            # add --dry-run to stop before creating the GitHub repo and Railway project",
      "pnpm new-app --resume --name <name>   # finish a run that stopped after the Railway project was created",
      "```",
      "",
      "It asks for the app name and platform, and for mobile apps the ID of an Expo project whose slug is the app name (`--expo-project-id`). The parent domain is the Cloudflare token's only zone (it asks when there are several), the hosts are `<name>.<parent>` and `<name>api.<parent>`, and the repo is private under your GitHub login; override any of these with `--domain`, `--web`, `--api`, `--owner` and `--visibility`. It copies the committed tree to `~/Workspace/<name>`, renames it, runs install, lint and typecheck, then creates the GitHub repo and the Railway project with its secrets, asks for a Railway project token and stores it as `RAILWAY_TOKEN` in the repo's `prod` GitHub environment, copies `EXPO_TOKEN` from the factory's `.env` there for mobile apps, then adds the custom domains and creates their DNS records in Cloudflare. Last, for mobile apps, it runs the first TestFlight build with you signed in to Apple, so EAS creates the credentials and the App Store Connect app, then asks for that app's ID (`--asc-app-id`) and pushes it; after that every green `main` goes to TestFlight.",
      "",
      "It requires `CLOUDFLARE_API_TOKEN`, a Cloudflare API token with Zone → DNS → Edit on the parent domain's zone; add `export CLOUDFLARE_API_TOKEN=...` to `~/.bashrc`.",
      "",
      "",
    ].join("\n"),
    to: "",
  },
  { file: "CLAUDE.md", from: "# Wizard-Factory\n", to: `# ${name}\n` },
];

const webEdits = ({ webHost }: AppInputs): readonly Edit[] => [
  { file: ".railway/railway.ts", from: 'const webHost = "wizard.ralamo.app";', to: `const webHost = "${webHost ?? ""}";` },
];

const mobileEdits = ({ name, owner, apiHost, expoProjectId }: AppInputs): readonly Edit[] => {
  const bundleId = `com.${bundleIdPart(owner)}.${bundleIdPart(name)}`;
  const easApiUrl: Edit = { file: "mobile-presentation/eas.json", from: '"https://wizardapi.ralamo.app"', to: `"https://${apiHost}"` };

  return [
    easApiUrl,
    easApiUrl,
    easApiUrl,
    { file: "mobile-presentation/eas.json", from: '"production": { "ios": { "ascAppId": "6846942468" } }', to: '"production": {}' },
    { file: "mobile-presentation/app.json", from: '"name": "Wizard Factory"', to: `"name": "${name}"` },
    { file: "mobile-presentation/app.json", from: '"slug": "wizard-factory"', to: `"slug": "${name}"` },
    { file: "mobile-presentation/app.json", from: "f96a8d17-7a4b-4357-9cd3-8d460b07d82f", to: expoProjectId ?? "" },
    { file: "mobile-presentation/app.json", from: '"bundleIdentifier": "com.wizardfactory.mobile"', to: `"bundleIdentifier": "${bundleId}"` },
    ...mobileE2eFiles.map((file) => ({ file, from: "com.wizardfactory.mobile", to: bundleId })),
  ];
};

const withoutMobileEdits: readonly Edit[] = [
  {
    file: "README.md",
    from: "- `mobile-presentation`: Expo screens for iPhone and iPad. Public page: `mobile-presentation/src/Factory.tsx`.\n- `mobile-device`: session storage, API client and offline SQLite queue.\n",
    to: "",
  },
  {
    file: "README.md",
    from: "  mobile-presentation --> mobile-device\n  mobile-device -. router types .-> trpc\n  mobile-presentation --> domain\n  mobile-device --> domain\n",
    to: "",
  },
  {
    file: "README.md",
    from: "- iOS: set `EXPO_PUBLIC_AUTH_ENABLED=true` in `mobile-presentation/.env` to switch to the signed-in starter. See iPhone and iPad below.\n",
    to: "",
  },
  { file: "pnpm-workspace.yaml", from: "  - mobile-device\n  - mobile-presentation\n", to: "" },
  { file: "knip.json", from: ', "mobile-presentation/src/genericComponents/**"', to: "" },
  { file: "package.json", from: " mobile-device/src mobile-presentation/src", to: "" },
  { file: ".gitignore", from: "\n.expo/\n.env.e2e\nmobile-presentation/ios/\n", to: "" },
  { file: "tools/src/checkTsconfigs.ts", from: 'new Set(["web", "mobile-device", "mobile-presentation"])', to: 'new Set(["web"])' },
  {
    file: ".dependency-cruiser.json",
    from: [
      '    { "from": { "path": "^mobile-device/src/" }, "to": { "path": "^(mobile-device/src/|domain/src/)" } },',
      '    { "from": { "path": "^mobile-presentation/src/" }, "to": { "path": "^(mobile-presentation/src/|mobile-device/src/index\\\\.ts$|domain/src/)" } },',
      '    { "from": { "path": "^mobile-(device|presentation)/src/" }, "to": { "path": "^trpc/src/appRouter\\\\.ts$", "dependencyTypes": ["type-only"] } },',
      "",
    ].join("\n"),
    to: "",
  },
  {
    file: "README.md",
    from: [
      "",
      "## iPhone and iPad",
      "",
      "Run the public Expo app without a session or API. For the optional auth demo, merge `mobile-presentation/.env.example` into `mobile-presentation/.env` and enable the client flag. Set `EXPO_PUBLIC_API_URL` in `mobile-presentation/.env` to the device-reachable origin of the API (for example, `https://api.example.com`). Use the same origin for the server’s `BETTER_AUTH_URL`. Apply the store migrations before starting the updated API. Run `pnpm --filter @app/mobile-presentation start` to launch Metro.",
      "",
      "A submitted oath is saved in SQLite before the app confirms it is queued. Delivery runs on submit, reconnect, foreground, and periodic retry while the app is active. Signing out retains pending oaths for the original account. Each delivery uses that account’s session and the original submission ID.",
      "",
    ].join("\n"),
    to: "",
  },
];

const withoutWebEdits: readonly Edit[] = [
  { file: "pnpm-workspace.yaml", from: "  - web\n", to: "" },
  { file: "package.json", from: " web/src", to: "" },
  { file: "package.json", from: '\n    "test:e2e": "pnpm --filter @app/web test:e2e",', to: "" },
  {
    file: "tools/src/checkTsconfigs.ts",
    from: 'new Set(["web", "mobile-device", "mobile-presentation"])',
    to: 'new Set(["mobile-device", "mobile-presentation"])',
  },
  { file: "knip.json", from: '"web/src/genericComponents/**", ', to: "" },
  { file: "Dockerfile.api", from: "COPY web/package.json web/\n", to: "" },
  { file: ".env-docker.example", from: "WEB_PORT=8080\nWEB_ORIGIN=http://localhost:8080\nVITE_API_URL=http://localhost:3000\n", to: "" },
  { file: ".env-docker.example", from: "VITE_AUTH_ENABLED=false\n", to: "" },
  { file: ".env.example", from: "WEB_PORT=8080\nWEB_ORIGIN=http://localhost:8080\n", to: "" },
  { file: ".env.example", from: "VITE_AUTH_ENABLED=false\n", to: "" },
  {
    file: "README.md",
    from: "- Web: set `VITE_AUTH_ENABLED=true` in the root `.env` (or `.env-docker` for Compose) to switch to the signed-in starter. With the flag off, demo routes redirect home.\n",
    to: "",
  },
  { file: ".railway/railway.ts", from: 'export const webHost = "wizard.ralamo.app";\n', to: "" },
  { file: ".grafana/grafana.ts", from: "import { apiHost, appName, webHost } from", to: "import { apiHost, appName } from" },
  {
    file: ".grafana/grafana.ts",
    from: [
      "const checks: readonly Check[] = [",
      "  { job: `${appName}-web`, target: `https://${webHost}` },",
      "  { job: `${appName}-api`, target: `https://${apiHost}/health` },",
      "];",
    ].join("\n"),
    to: "const checks: readonly Check[] = [{ job: `${appName}-api`, target: `https://${apiHost}/health` }];",
  },
  { file: ".grafana/grafana.ts", from: "-(web|api)", to: "-api" },
  { file: ".railway/railway.ts", from: "      WEB_ORIGIN: `https://${webHost}`,\n", to: "" },
  {
    file: ".railway/railway.ts",
    from: [
      "",
      '  const web = service("web", {',
      "    source: repo,",
      "    build: {",
      '      builder: "DOCKERFILE",',
      '      dockerfilePath: "Dockerfile.web",',
      '      watchPatterns: ["/Dockerfile.web", "/docker/nginx.conf", ...workspaceManifests, "/tsconfig.base.json", "/domain/**", "/web/**"],',
      "    },",
      "    deploy: restartOnFailure,",
      "    env: {",
      '      PORT: "8080",',
      "      VITE_API_URL: `https://${apiHost}`,",
      "    },",
      "  });",
      "",
    ].join("\n"),
    to: "",
  },
  { file: ".railway/railway.ts", from: "resources: [db, api, web]", to: "resources: [db, api]" },
  { file: "compose.yaml", from: "      WEB_ORIGIN: ${WEB_ORIGIN:-http://localhost:${WEB_PORT:-8080}}\n", to: "" },
  {
    file: "compose.yaml",
    from: [
      "",
      "  web:",
      "    build:",
      "      context: .",
      "      dockerfile: Dockerfile.web",
      "      args:",
      "        VITE_AUTH_ENABLED: ${VITE_AUTH_ENABLED:-false}",
      "        VITE_API_URL: ${VITE_API_URL:-http://localhost:${API_PORT:-3000}}",
      "    ports:",
      '      - "${WEB_PORT:-8080}:8080"',
      "    depends_on:",
      "      api:",
      "        condition: service_healthy",
      "    restart: unless-stopped",
      "",
    ].join("\n"),
    to: "",
  },
  {
    file: ".github/workflows/ci.yml",
    from: [
      "  e2e:",
      "    runs-on: ubuntu-latest",
      "    environment: docker-env",
      "    services:",
      "      postgres:",
      "        image: postgres:17",
      "        env:",
      "          POSTGRES_PASSWORD: postgres",
      "        ports:",
      "          - 55322:5432",
      "        options: >-",
      "          --health-cmd pg_isready",
      "          --health-interval 5s",
      "          --health-timeout 5s",
      "          --health-retries 10",
      "    env:",
      "      ADMIN_DATABASE_URL: postgresql://postgres:postgres@127.0.0.1:55322/postgres",
      "      DATABASE_PASSWORD: ci-app-user",
      "      DATABASE_URL: postgresql://app_user:ci-app-user@127.0.0.1:55322/postgres",
      "      AUTH_DATABASE_PASSWORD: ci-auth-user",
      "      AUTH_DATABASE_URL: postgresql://auth_user:ci-auth-user@127.0.0.1:55322/postgres",
      "      JOBS_DATABASE_PASSWORD: ci-jobs-user",
      "      JOBS_DATABASE_URL: postgresql://jobs_user:ci-jobs-user@127.0.0.1:55322/postgres",
      "      BETTER_AUTH_SECRET: ci-only-better-auth-secret-for-the-throwaway-db",
      "      BETTER_AUTH_URL: http://localhost:3100",
      "      E2E_USER_EMAIL: e2e@example.com",
      "      E2E_USER_PASSWORD: ci-e2e-user-password",
      "    steps:",
      "      - uses: actions/checkout@v4",
      "      - uses: pnpm/action-setup@v4",
      "      - uses: actions/setup-node@v4",
      "        with:",
      "          node-version: 22",
      "          cache: pnpm",
      "      - run: pnpm install --frozen-lockfile",
      "      - run: pnpm --filter @app/store exec node --experimental-strip-types src/shared/bootstrapDb.ts",
      "      - run: pnpm --filter @app/store exec drizzle-kit migrate",
      "      - run: pnpm --filter @app/store exec node --experimental-strip-types src/shared/setupDb.ts",
      "      - run: pnpm --filter @app/auth exec drizzle-kit migrate",
      "      - run: pnpm --filter @app/auth exec node --experimental-strip-types src/setupDb.ts",
      "      - run: pnpm --filter @app/auth db:seed",
      "      - run: pnpm --filter @app/web exec playwright install --with-deps chromium",
      "      - run: pnpm test:e2e",
      "      - uses: actions/upload-artifact@v4",
      "        if: ${{ !cancelled() }}",
      "        with:",
      "          name: playwright-report",
      "          path: web/playwright-report/",
      "          retention-days: 14",
      "",
      "",
    ].join("\n"),
    to: "",
  },
  { file: ".github/workflows/ci.yml", from: "needs: [check, gitleaks, e2e, migrations]", to: "needs: [check, gitleaks, migrations]" },
  { file: "README.md", from: "- `web`: React, Vite, TanStack Router and Query. Public page: `web/src/routes/-home/factorySection.tsx`.\n", to: "" },
  {
    file: "README.md",
    from: "  web --> trpc --> service --> store\n  trpc --> auth\n  web --> domain\n",
    to: "  trpc --> service --> store\n  trpc --> auth\n",
  },
  { file: "README.md", from: "`web → trpc → service → store`", to: "`trpc → service → store`" },
  {
    file: "README.md",
    from: "pnpm --filter @app/web start    # Web on :8080 (WEB_PORT), proxies /trpc to the API unless VITE_API_URL is set\n",
    to: "",
  },
  {
    file: "README.md",
    from: "Open http://localhost:8080. The browser calls the API directly at `VITE_API_URL` (default http://localhost:3000); `WEB_ORIGIN` (comma-separated) must list the origin in the browser, for CORS and Better Auth's trusted origins. ",
    to: "",
  },
  {
    file: "README.md",
    from: "\nFor e2e, `pnpm --filter @app/auth db:seed` creates the test user from `E2E_USER_EMAIL` and `E2E_USER_PASSWORD`; it is safe to re-run.\n",
    to: "",
  },
  { file: "README.md", from: "pnpm test:e2e   # Playwright end-to-end tests\n", to: "" },
];

const platformEdits: Readonly<Record<Platform, (inputs: AppInputs) => readonly Edit[]>> = {
  both: (inputs) => [...webEdits(inputs), ...mobileEdits(inputs)],
  web: (inputs) => [...webEdits(inputs), ...withoutMobileEdits],
  mobile: (inputs) => [...mobileEdits(inputs), ...withoutWebEdits],
};

const platformRemovedPaths: Readonly<Record<Platform, readonly string[]>> = { both: [], web: mobilePaths, mobile: webPaths };

const applyEdits = (targetDir: string, list: readonly Edit[]): readonly string[] => {
  const results = [...new Set(list.map(({ file }) => file))].map((file) => {
    const fileEdits = list.filter((edit) => edit.file === file);
    const original = readFileSync(join(targetDir, file), "utf8");

    return {
      file,
      text: fileEdits.reduce((text, { from, to }) => text.replace(from, () => to), original),
      missing: fileEdits.filter(({ from }) => !original.includes(from)).map(({ from }) => `${file}: ${from.trim()}`),
    };
  });
  const missing = results.flatMap((result) => result.missing);

  if (missing.length === 0) {
    results.forEach(({ file, text }) => {
      writeFileSync(join(targetDir, file), text);
    });
  }

  return missing;
};

export const copyApp = (inputs: AppInputs, sourceRepo: string, targetDir: string): readonly string[] => {
  mkdirSync(targetDir, { recursive: true });
  execFileSync("tar", ["-x", "-C", targetDir], { input: execFileSync("git", ["-C", sourceRepo, "archive", "HEAD"], { maxBuffer: 2 ** 30 }) });
  [...removedPaths, ...platformRemovedPaths[inputs.platform]].forEach((path) => {
    rmSync(join(targetDir, path), { recursive: true });
  });

  const missing = applyEdits(targetDir, [...commonEdits(inputs), ...platformEdits[inputs.platform](inputs)]);

  if (missing.length === 0 && inputs.platform !== "web") {
    writeFileSync(join(targetDir, "mobile-presentation/.env"), `EXPO_PUBLIC_API_URL=https://${inputs.apiHost}\n`);
  }

  return missing;
};
