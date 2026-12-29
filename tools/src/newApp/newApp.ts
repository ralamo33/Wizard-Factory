import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { parseArgs } from "node:util";

import { ensureRecords, listZones, type Outcome, recordsFromRailway, resolveZone, type Zone } from "./cloudflareDns.ts";
import { copyApp, type Platform } from "./copyApp.ts";

type Secret = Readonly<{ value: string; origin: "generated" | "pasted" | "copied" }>;

type Step = Readonly<{ command: string; args: readonly string[]; input?: Secret }>;

type DomainTarget = Readonly<{ host: string; service: string; port: string }>;

type Parent = Readonly<{ domain: string; zone: Zone }>;

type Deploy = Readonly<{
  name: string;
  targetDir: string;
  repo: string;
  zone: Zone;
  domains: readonly DomainTarget[];
  steps: readonly Step[];
  shouldSetToken: boolean;
}>;

const sourceRepo = join(import.meta.dirname, "..", "..", "..");
const secretNames = ["DATABASE_PASSWORD", "AUTH_DATABASE_PASSWORD", "JOBS_DATABASE_PASSWORD", "BETTER_AUTH_SECRET"];
const cloudflareToken = process.env["CLOUDFLARE_API_TOKEN"] ?? "";

const { values: flags } = parseArgs({
  options: {
    name: { type: "string" },
    platform: { type: "string" },
    domain: { type: "string" },
    web: { type: "string" },
    api: { type: "string" },
    owner: { type: "string" },
    visibility: { type: "string" },
    "expo-project-id": { type: "string" },
    "asc-app-id": { type: "string" },
    "dry-run": { type: "boolean", default: false },
    resume: { type: "boolean", default: false },
  },
});

const echo = { isMuted: false };

const terminal = new Writable({
  decodeStrings: false,
  write: (chunk: string, _encoding: BufferEncoding, callback: () => void): void => {
    if (!echo.isMuted) {
      process.stdout.write(chunk);
    }

    callback();
  },
});

const rl = createInterface({ input: process.stdin, output: terminal, terminal: process.stdout.isTTY });

const report = (message: string): void => {
  process.stdout.write(`${message}\n`);
};

const isSlug = (value: string): boolean => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);
const isDomain = (value: string): boolean => /^[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+(-[a-z0-9]+)*)+$/.test(value);
const isOwner = (value: string): boolean => /^[A-Za-z0-9-]+$/.test(value);
const isVisibility = (value: string): boolean => value === "private" || value === "public";
const isUuid = (value: string): boolean => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
const isAscAppId = (value: string): boolean => /^\d+$/.test(value);

const platformChoices: ReadonlyMap<string, Platform> = new Map([
  ["1", "web"],
  ["2", "mobile"],
  ["3", "both"],
  ["web", "web"],
  ["mobile", "mobile"],
  ["both", "both"],
]);
const isPlatform = (value: string): boolean => platformChoices.has(value);

const run = (cwd: string, { command, args, input }: Step): boolean =>
  spawnSync(command, args, { cwd, input: input?.value, stdio: [input === undefined ? "inherit" : "pipe", "inherit", "inherit"] }).status === 0;

const output = (command: string, args: readonly string[]): string => spawnSync(command, args, { cwd: sourceRepo, encoding: "utf8" }).stdout.trim();

const ask = async (flag: string | undefined, prompt: string, fallback: string, isValid: (value: string) => boolean): Promise<string> => {
  const typed = flag ?? (await rl.question(fallback === "" ? `${prompt}: ` : `${prompt} (${fallback}): `)).trim();
  const answer = typed === "" ? fallback : typed;

  if (isValid(answer)) {
    return answer;
  }

  report(`"${answer}" is not a valid answer.`);

  return ask(undefined, prompt, fallback, isValid);
};

const askHidden = async (prompt: string): Promise<string> => {
  process.stdout.write(`${prompt}: `);
  echo.isMuted = true;
  const typed = (await rl.question("")).trim();

  echo.isMuted = false;
  report("");

  if (typed !== "") {
    return typed;
  }

  report("An empty answer is not valid.");

  return askHidden(prompt);
};

const chooseParent = async (): Promise<Outcome<Parent>> => {
  const zones = flags.domain === undefined ? await listZones(cloudflareToken) : { isOk: true as const, value: [] };

  if (!zones.isOk) {
    return zones;
  }

  const [only, ...others] = zones.value;

  if (only !== undefined && others.length === 0) {
    return { isOk: true, value: { domain: only.name, zone: only } };
  }

  const choices = zones.value.map(({ name }) => name).join(", ");
  const domain = await ask(flags.domain, choices === "" ? "Parent domain" : `Parent domain, one of ${choices}`, "", isDomain);
  const zone = await resolveZone(cloudflareToken, domain);

  return zone.isOk ? { isOk: true, value: { domain, zone: zone.value } } : zone;
};

const preflight = (): boolean => {
  const failed = [
    { step: { command: "gh", args: ["auth", "status"] }, login: "gh auth login" },
    { step: { command: "railway", args: ["whoami"] }, login: "railway login" },
  ].filter(({ step }) => !run(sourceRepo, step));

  failed.forEach(({ login }) => {
    report(`Not logged in. Run: ${login}`);
  });

  if (cloudflareToken === "") {
    report(
      "CLOUDFLARE_API_TOKEN is not set. Add export CLOUDFLARE_API_TOKEN=... to ~/.bashrc, using a Cloudflare API token with Zone → DNS → Edit on your zone.",
    );
  }

  if (output("git", ["status", "--porcelain"]) !== "") {
    report("Warning: this repo has uncommitted changes; only HEAD is copied.");
  }

  return failed.length === 0 && cloudflareToken !== "";
};

const verifySteps: readonly Step[] = [
  ...["install", "lint", "typecheck"].map((script) => ({ command: "pnpm", args: [script] })),
  { command: "git", args: ["init", "--quiet", "--initial-branch", "main"] },
  { command: "git", args: ["add", "--all"] },
  { command: "git", args: ["commit", "--quiet", "--message", "Initial commit"] },
];

const createSteps = (name: string, owner: string, isPublic: boolean, targetDir: string): readonly Step[] => [
  { command: "gh", args: ["repo", "create", `${owner}/${name}`, isPublic ? "--public" : "--private", "--source", targetDir, "--push"] },
  { command: "railway", args: ["init", "--name", name] },
];

const configStep: Step = { command: "railway", args: ["config", "apply", "--yes"] };

const secretStep = (key: string): Step => ({
  command: "railway",
  args: ["variable", "set", key, "--stdin", "--service", "api"],
  input: { value: randomBytes(32).toString("hex"), origin: "generated" },
});

const railwayTokenSteps = (repo: string, token: string): readonly Step[] => [
  { command: "gh", args: ["api", "-X", "PUT", `repos/${repo}/environments/prod`] },
  { command: "gh", args: ["secret", "set", "RAILWAY_TOKEN", "--env", "prod", "--repo", repo], input: { value: token, origin: "pasted" } },
];

const grafanaCiSecrets = ["GRAFANA_URL", "GRAFANA_SA_TOKEN"];
const env = (key: string): string => process.env[key] ?? "";

const otlpHeaders = (): string =>
  `Authorization=Basic ${Buffer.from(`${env("GRAFANA_CLOUD_INSTANCE_ID")}:${env("GRAFANA_TOKEN")}`).toString("base64")}`;

const hasGrafana = (): boolean => [...grafanaCiSecrets, "GRAFANA_CLOUD_INSTANCE_ID", "GRAFANA_TOKEN"].every((key) => env(key) !== "");

const copiedSecretStep =
  (repo: string) =>
  (key: string): Step => ({
    command: "gh",
    args: ["secret", "set", key, "--env", "prod", "--repo", repo],
    input: { value: env(key), origin: "copied" },
  });

const grafanaSteps = (repo: string): readonly Step[] => [
  {
    command: "railway",
    args: ["variable", "set", "OTEL_EXPORTER_OTLP_HEADERS", "--stdin", "--service", "api"],
    input: { value: otlpHeaders(), origin: "copied" },
  },
  ...grafanaCiSecrets.map(copiedSecretStep(repo)),
];

const isMobileApp = (targetDir: string): boolean => existsSync(join(targetDir, ".github/workflows/mobile-build.yml"));

const expoSteps = (targetDir: string, repo: string): readonly Step[] =>
  isMobileApp(targetDir) && env("EXPO_TOKEN") !== "" ? [copiedSecretStep(repo)("EXPO_TOKEN")] : [];

const easStep = (...args: readonly string[]): Step => ({
  command: "pnpm",
  args: ["--config.strict-peer-dependencies=false", "dlx", "eas-cli@latest", ...args],
});

const isExpoTokenUsable = (): boolean => {
  if (env("EXPO_TOKEN") === "" || run(sourceRepo, easStep("whoami"))) {
    return true;
  }

  report(`Expo did not accept EXPO_TOKEN from ${sourceRepo}/.env. Create one at https://expo.dev/settings/access-tokens and retry.`);

  return false;
};

const firstBuildStep = easStep("build", "--platform", "ios", "--profile", "production", "--auto-submit", "--no-wait");
const mobileDir = "mobile-presentation";
const emptySubmitProfile = '"production": {}';

const needsFirstBuild = (targetDir: string): boolean =>
  isMobileApp(targetDir) && readFileSync(join(targetDir, mobileDir, "eas.json"), "utf8").includes(emptySubmitProfile);

const runInteractive = (cwd: string, step: Step): boolean => {
  if (!process.stdin.isTTY) {
    return run(cwd, step);
  }

  rl.pause();
  process.stdin.setRawMode(false);
  const isOk = run(cwd, step);

  process.stdin.setRawMode(true);
  rl.resume();

  return isOk;
};

const setUpTestFlight = async (targetDir: string): Promise<boolean> => {
  report(
    "Starting the first TestFlight build. Sign in to Apple and accept the credentials and App Store Connect API key EAS offers; CI reuses them.",
  );

  if (!runInteractive(join(targetDir, mobileDir), firstBuildStep)) {
    return false;
  }

  const ascAppId = await ask(flags["asc-app-id"], "App Store Connect app ID (the ASC App ID printed above)", "", isAscAppId);
  const easJson = join(targetDir, mobileDir, "eas.json");

  writeFileSync(easJson, readFileSync(easJson, "utf8").replace(emptySubmitProfile, `"production": { "ios": { "ascAppId": "${ascAppId}" } }`));

  return [
    { command: "git", args: ["commit", "--quiet", "--message", "Submit builds to the App Store Connect app", "--", easJson] },
    { command: "git", args: ["push", "--quiet", "origin", "HEAD"] },
  ].every((step) => run(targetDir, step));
};

const domainStep = ({ host, service, port }: DomainTarget): Step => ({
  command: "railway",
  args: ["domain", host, "--service", service, "--port", port, "--json"],
});

const formatStep = ({ command, args, input }: Step): string =>
  `${command} ${args.join(" ")}${input === undefined ? "" : `  <- ${input.origin} secret on stdin`}`;

const addDomain = async (targetDir: string, zone: Zone, target: DomainTarget): Promise<Outcome<readonly string[]>> => {
  const { command, args } = domainStep(target);
  const created = spawnSync(command, args, { cwd: targetDir, encoding: "utf8", stdio: ["inherit", "pipe", "inherit"] });

  if (created.status !== 0) {
    return { isOk: false, error: `${formatStep(domainStep(target))} failed.` };
  }

  const records = await recordsFromRailway(created.stdout, zone);

  return records.isOk
    ? ensureRecords(cloudflareToken, zone, records.value, report)
    : { isOk: false, error: `${records.error}\nRailway output:\n${created.stdout}` };
};

const addDomains = async (targetDir: string, zone: Zone, targets: readonly DomainTarget[]): Promise<Outcome<readonly string[]>> => {
  const [first, ...rest] = targets;

  if (first === undefined) {
    return { isOk: true, value: [] };
  }

  const added = await addDomain(targetDir, zone, first);

  if (!added.isOk) {
    return added;
  }

  const others = await addDomains(targetDir, zone, rest);

  return others.isOk ? { isOk: true, value: [...added.value, ...others.value] } : others;
};

const reportStatusHints = (targetDir: string, targets: readonly DomainTarget[]): void => {
  report(`Check verification and certificates in ${targetDir} with:`);
  targets.forEach(({ host, service }) => {
    report(`  railway domain status ${host} --service ${service}`);
  });
};

const domainTargets = (webHost: string | undefined, apiHost: string): readonly DomainTarget[] => [
  ...(webHost === undefined ? [] : [{ host: webHost, service: "web", port: "8080" }]),
  { host: apiHost, service: "api", port: "3000" },
];

const deploy = async ({ name, targetDir, repo, zone, domains, steps, shouldSetToken }: Deploy): Promise<number> => {
  const shouldRegister = env("SRE_URL") !== "" || env("SRE_REGISTRATION_TOKEN") !== "";
  const registration = {
    command: process.execPath,
    args: ["--experimental-strip-types", join(sourceRepo, "tools/src/registerSre.ts"), targetDir, repo],
  };

  if (flags["dry-run"]) {
    report(`Dry run: ${targetDir} is ready. These commands would run in it:`);
    [
      ...steps,
      ...(shouldSetToken ? railwayTokenSteps(repo, "") : []),
      ...(hasGrafana() ? grafanaSteps(repo) : []),
      ...expoSteps(targetDir, repo),
      ...domains.map(domainStep),
      ...(needsFirstBuild(targetDir) ? [firstBuildStep] : []),
      ...(shouldRegister ? [registration] : []),
    ].forEach((step) => {
      report(`  ${formatStep(step)}`);
    });
    report(
      `Then it would create the DNS records Railway returns for ${domains.map(({ host }) => host).join(" and ")} in Cloudflare zone ${zone.name}.`,
    );

    return 0;
  }

  if (!steps.every((step) => run(targetDir, step))) {
    report("Stopped at the failed command above.");

    return 1;
  }

  if (shouldSetToken) {
    report(
      `Create a Railway project token for the production environment in Railway project ${name} → Settings → Tokens (run railway open in ${targetDir}).`,
    );
    const token = await askHidden("Railway project token");

    if (!railwayTokenSteps(repo, token).every((step) => run(targetDir, step))) {
      report("Stopped at the failed command above.");

      return 1;
    }
  }

  if (!hasGrafana()) {
    report(`Grafana is not configured in ${sourceRepo}/.env; logs stay in Railway and no alerts are set up.`);
  } else if (!grafanaSteps(repo).every((step) => run(targetDir, step))) {
    report("Stopped at the failed command above.");

    return 1;
  }

  if (isMobileApp(targetDir) && env("EXPO_TOKEN") === "") {
    report(`EXPO_TOKEN is not set in ${sourceRepo}/.env; TestFlight builds will fail until ${repo} has that secret.`);
  } else if (!expoSteps(targetDir, repo).every((step) => run(targetDir, step))) {
    report("Stopped at the failed command above.");

    return 1;
  }

  const dns = await addDomains(targetDir, zone, domains);

  if (!dns.isOk) {
    report(dns.error);
    report("Stopped before all DNS records were created.");
    reportStatusHints(targetDir, domains);

    return 1;
  }

  report(`DNS records in Cloudflare zone ${zone.name}:`);
  dns.value.forEach((line) => {
    report(`  ${line}`);
  });
  reportStatusHints(targetDir, domains);
  report(`If deploys don't start, give the Railway GitHub app access to ${repo} (Railway dashboard or GitHub app settings).`);

  if (needsFirstBuild(targetDir) && !(await setUpTestFlight(targetDir))) {
    report(`TestFlight is not set up. Fix the failed command above, then run pnpm new-app --resume --name ${name}`);

    return 1;
  }

  if (!shouldRegister) {
    report("Wizard SRE is unconfigured. See sre/README.md to register later.");
  } else if (!run(targetDir, registration)) {
    report(`Retry SRE registration from the factory with pnpm sre:register ${targetDir} ${repo}`);

    return 1;
  }

  report(`App: ${targetDir}`);
  report(`Repo: https://github.com/${repo}`);
  report(`Railway project: ${name} (run railway open in ${targetDir})`);

  return 0;
};

const railwayVariableNames = async (targetDir: string): Promise<Outcome<readonly string[]>> => {
  const listed = spawnSync("railway", ["variable", "list", "--service", "api", "--json"], {
    cwd: targetDir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
  const parsed: unknown = listed.status === 0 ? await new Response(listed.stdout).json().catch(() => undefined) : undefined;

  return typeof parsed === "object" && parsed !== null
    ? { isOk: true, value: Object.keys(parsed) }
    : { isOk: false, error: `Could not list the api service's variables; run railway config apply --yes in ${targetDir}, then retry.` };
};

const hasRailwayToken = (repo: string): boolean =>
  output("gh", ["secret", "list", "--env", "prod", "--repo", repo, "--json", "name", "--jq", ".[].name"]).split("\n").includes("RAILWAY_TOKEN");

const resume = async (name: string, targetDir: string): Promise<number> => {
  const railwayConfig = readFileSync(join(targetDir, ".railway", "railway.ts"), "utf8");
  const repo = /github\("([^"]+)",/.exec(railwayConfig)?.[1];
  const webHost = /const webHost = "([^"]+)";/.exec(railwayConfig)?.[1];
  const apiHost = /const apiHost = "([^"]+)";/.exec(railwayConfig)?.[1];

  if (repo === undefined || apiHost === undefined) {
    report(`Could not read the GitHub repo and API host from ${targetDir}/.railway/railway.ts.`);

    return 1;
  }

  if (isMobileApp(targetDir) && !isExpoTokenUsable()) {
    return 1;
  }

  const zone = await resolveZone(cloudflareToken, apiHost.slice(apiHost.indexOf(".") + 1));

  if (!zone.isOk) {
    report(zone.error);

    return 1;
  }

  const variables = await railwayVariableNames(targetDir);

  if (!variables.isOk) {
    report(variables.error);

    return 1;
  }

  const missingSecrets = secretNames.filter((key) => !variables.value.includes(key));
  const shouldSetToken = !hasRailwayToken(repo);

  report(
    `Resuming ${name}. Missing api secrets: ${missingSecrets.length === 0 ? "none" : missingSecrets.join(", ")}. RAILWAY_TOKEN: ${shouldSetToken ? "missing" : "set"}.`,
  );

  return deploy({
    name,
    targetDir,
    repo,
    zone: zone.value,
    domains: domainTargets(webHost, apiHost),
    steps: [configStep, ...missingSecrets.map(secretStep)],
    shouldSetToken,
  });
};

const main = async (): Promise<number> => {
  if (!preflight()) {
    return 1;
  }

  const name = await ask(flags.name, "App name (lowercase letters, digits, hyphens)", "", isSlug);
  const targetDir = join(homedir(), "Workspace", name);

  if (flags.resume) {
    if (existsSync(targetDir)) {
      return resume(name, targetDir);
    }

    report(`${targetDir} does not exist; run without --resume.`);

    return 1;
  }

  if (existsSync(targetDir)) {
    report(`${targetDir} already exists.`);

    return 1;
  }

  const platform = platformChoices.get(await ask(flags.platform, "Platform: 1) web 2) mobile 3) both", "", isPlatform)) ?? "both";
  const isMobile = platform !== "web";

  if (isMobile && !isExpoTokenUsable()) {
    return 1;
  }

  const expoProjectId = isMobile
    ? await ask(
        flags["expo-project-id"],
        `Expo project ID (create a project with the slug ${name} in ralamo33s-team on https://expo.dev)`,
        "",
        isUuid,
      )
    : undefined;
  const parent = await chooseParent();

  if (!parent.isOk) {
    report(parent.error);

    return 1;
  }

  const { domain, zone } = parent.value;
  const webHost = platform === "mobile" ? undefined : `${await ask(flags.web ?? name, "Web subdomain", name, isSlug)}.${domain}`;
  const apiHost = `${await ask(flags.api ?? `${name}api`, "API subdomain", `${name}api`, isSlug)}.${domain}`;
  const gitHubLogin = output("gh", ["api", "user", "--jq", ".login"]);
  const owner = await ask(flags.owner ?? gitHubLogin, "GitHub owner", gitHubLogin, isOwner);
  const visibility = await ask(flags.visibility ?? "private", "Visibility, private or public", "private", isVisibility);
  const isPublic = visibility === "public";

  report(`Cloudflare zone: ${zone.name}`);
  report(`Hosts: ${[webHost, apiHost].filter((host) => host !== undefined).join(", ")}`);
  report(`GitHub repo: ${owner}/${name} (${visibility})`);

  const missing = copyApp({ name, owner, platform, webHost, apiHost, expoProjectId }, sourceRepo, targetDir);

  if (missing.length > 0) {
    report(`The template drifted; ${targetDir} is half-renamed. Expected strings not found:`);
    missing.forEach((line) => {
      report(`  ${line}`);
    });

    return 1;
  }

  const copiedEnv = [...grafanaCiSecrets, "GRAFANA_CLOUD_INSTANCE_ID", "GRAFANA_TOKEN", "ALERT_EMAIL"].filter((key) => env(key) !== "");

  writeFileSync(
    join(targetDir, ".env"),
    [`CLOUDFLARE_API_TOKEN=${cloudflareToken}`, ...copiedEnv.map((key) => `${key}=${env(key)}`), ""].join("\n"),
    {
      mode: 0o600,
    },
  );

  if (!verifySteps.every((step) => run(targetDir, step))) {
    report(`Checks failed in ${targetDir}.`);

    return 1;
  }

  return deploy({
    name,
    targetDir,
    repo: `${owner}/${name}`,
    zone,
    domains: domainTargets(webHost, apiHost),
    steps: [...createSteps(name, owner, isPublic, targetDir), configStep, ...secretNames.map(secretStep)],
    shouldSetToken: true,
  });
};

process.exitCode = await main();
rl.close();
