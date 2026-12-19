import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { parseArgs } from "node:util";

import { ensureRecords, type Outcome, recordsFromRailway, resolveZone, type Zone } from "./cloudflareDns.ts";
import { copyApp, type Platform } from "./copyApp.ts";

type Secret = Readonly<{ value: string; origin: "generated" | "pasted" }>;

type Step = Readonly<{ command: string; args: readonly string[]; input?: Secret }>;

type DomainTarget = Readonly<{ host: string; service: string; port: string }>;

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
    "dry-run": { type: "boolean", default: false },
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

const deploySteps = (name: string, owner: string, isPublic: boolean, targetDir: string): readonly Step[] => [
  { command: "gh", args: ["repo", "create", `${owner}/${name}`, isPublic ? "--public" : "--private", "--source", targetDir, "--push"] },
  { command: "railway", args: ["init", "--name", name] },
  { command: "railway", args: ["config", "apply", "--yes"] },
  ...secretNames.map((key): Step => ({
    command: "railway",
    args: ["variable", "set", key, "--stdin", "--service", "api"],
    input: { value: randomBytes(32).toString("hex"), origin: "generated" },
  })),
];

const railwayTokenSteps = (repo: string, token: string): readonly Step[] => [
  { command: "gh", args: ["api", "-X", "PUT", `repos/${repo}/environments/prod`] },
  { command: "gh", args: ["secret", "set", "RAILWAY_TOKEN", "--env", "prod", "--repo", repo], input: { value: token, origin: "pasted" } },
];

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

const main = async (): Promise<number> => {
  if (!preflight()) {
    return 1;
  }

  const name = await ask(flags.name, "App name (lowercase letters, digits, hyphens)", "", isSlug);
  const targetDir = join(homedir(), "Workspace", name);

  if (existsSync(targetDir)) {
    report(`${targetDir} already exists.`);

    return 1;
  }

  const platform = platformChoices.get(await ask(flags.platform, "Platform: 1) web 2) mobile 3) both", "", isPlatform)) ?? "both";
  const parent = await ask(flags.domain, "Parent domain, e.g. ralamo.app", "", isDomain);
  const webHost = platform === "mobile" ? undefined : `${await ask(flags.web, "Web subdomain", "", isSlug)}.${parent}`;
  const api = await ask(flags.api, "API subdomain", "api", isSlug);
  const owner = await ask(flags.owner, "GitHub owner", output("gh", ["api", "user", "--jq", ".login"]), isOwner);
  const isPublic = (await ask(flags.visibility, "Visibility, private or public", "private", isVisibility)) === "public";
  const apiHost = `${api}.${parent}`;
  const zone = await resolveZone(cloudflareToken, parent);

  if (!zone.isOk) {
    report(zone.error);

    return 1;
  }

  report(`Cloudflare zone: ${zone.value.name}`);

  const missing = copyApp({ name, owner, platform, webHost, apiHost }, sourceRepo, targetDir);

  if (missing.length > 0) {
    report(`The template drifted; ${targetDir} is half-renamed. Expected strings not found:`);
    missing.forEach((line) => {
      report(`  ${line}`);
    });

    return 1;
  }

  writeFileSync(join(targetDir, ".env"), `CLOUDFLARE_API_TOKEN=${cloudflareToken}\n`, { mode: 0o600 });

  if (!verifySteps.every((step) => run(targetDir, step))) {
    report(`Checks failed in ${targetDir}.`);

    return 1;
  }

  const repo = `${owner}/${name}`;
  const steps = deploySteps(name, owner, isPublic, targetDir);
  const domains: readonly DomainTarget[] = [
    ...(webHost === undefined ? [] : [{ host: webHost, service: "web", port: "8080" }]),
    { host: apiHost, service: "api", port: "3000" },
  ];

  if (flags["dry-run"]) {
    report(`Dry run: ${targetDir} is ready. These commands would run in it:`);
    [...steps, ...railwayTokenSteps(repo, ""), ...domains.map(domainStep)].forEach((step) => {
      report(`  ${formatStep(step)}`);
    });
    report(
      `Then it would create the DNS records Railway returns for ${domains.map(({ host }) => host).join(" and ")} in Cloudflare zone ${zone.value.name}.`,
    );

    return 0;
  }

  if (!steps.every((step) => run(targetDir, step))) {
    report("Stopped at the failed command above.");

    return 1;
  }

  report(
    `Create a Railway project token for the production environment in Railway project ${name} → Settings → Tokens (run railway open in ${targetDir}).`,
  );
  const token = await askHidden("Railway project token");

  if (!railwayTokenSteps(repo, token).every((step) => run(targetDir, step))) {
    report("Stopped at the failed command above.");

    return 1;
  }

  const dns = await addDomains(targetDir, zone.value, domains);

  if (!dns.isOk) {
    report(dns.error);
    report("Stopped before all DNS records were created.");
    reportStatusHints(targetDir, domains);

    return 1;
  }

  report(`DNS records in Cloudflare zone ${zone.value.name}:`);
  dns.value.forEach((line) => {
    report(`  ${line}`);
  });
  reportStatusHints(targetDir, domains);
  report(`If deploys don't start, give the Railway GitHub app access to ${repo} (Railway dashboard or GitHub app settings).`);
  report(`App: ${targetDir}`);
  report(`Repo: https://github.com/${repo}`);
  report(`Railway project: ${name} (run railway open in ${targetDir})`);

  return 0;
};

process.exitCode = await main();
rl.close();
